/* Ankunfts-Areal – authenticated personal planning, free learning and weekly journal. */
'use strict';
(function(){
 const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n};
 const button=(txt,fn,cls='ar-secondary')=>{const b=el('button',txt,cls);b.type='button';b.onclick=fn;return b};
 const box=(title,txt)=>{const b=el('section',undefined,'ar-card');b.append(el('h2',title));if(txt)b.append(el('p',txt,'ar-muted'));return b};
 const input=(placeholder,value='',type='text')=>{const n=el('input');n.type=type;n.placeholder=placeholder;n.value=value;n.maxLength=500;return n};
 const option=(label,value)=>{const o=el('option',label);o.value=value;return o};
 const select=(pairs,value)=>{const s=el('select');pairs.forEach(([label,id])=>s.append(option(label,id)));s.value=value??'';return s};
 const field=(label,control)=>{const l=el('label',label,'ar-field');control.setAttribute('aria-label',label);l.append(control);return l};
 const form=(...children)=>{const f=el('form',undefined,'ar-form');f.append(...children);return f};
 const submit=txt=>{const b=el('button',txt,'ar-primary');b.type='submit';return b};
 const current=()=>window.LernSafariCloud?.getIdentity();
 const api=async(path,body,admin=false)=>{
  const token=admin?sessionStorage.getItem('lernsafari-admin-token-v2'):localStorage.getItem('lernsafari-token-v1');
  if(!token)throw Error('Bitte melde dich mit deinem Konto an.');
  const r=await fetch(String(window.LERNSAFARI_BACKEND_URL).replace(/\/+$/,'')+path,{method:body?'POST':'GET',headers:{[admin?'X-Safari-Admin':'Authorization']:admin?token:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store'});
  const d=await r.json();if(!r.ok)throw Error(d.error||'Speichern fehlgeschlagen.');return d;
 };
 const catalog=()=>{
  const result=new Map();
  for(const [subject,topics] of Object.entries(window.LernSafariTopicCatalog||{}))for(const topic of topics)for(const [name,file] of topic.games||[])if(/^[a-z0-9-]+\.html$/.test(file))result.set('game:'+file.slice(0,-5),subject+' · '+name);
  if(typeof ORIGINAL_GAMES!=='undefined')for(const [subject,items] of Object.entries(ORIGINAL_GAMES))for(const item of items)if(/^[a-z0-9-]+\.html$/.test(item.file))result.set('game:'+item.file.slice(0,-5),subject+' · '+item.title);
  return result;
 };
 function linkControls(value=''){
  const options=[['Keine Verlinkung – auch ausserhalb der LernSafari möglich',''],...Array.from(catalog(),([id,name])=>[name,id]).sort((a,b)=>a[0].localeCompare(b[0],'de-CH'))];
  const internal=select(options,value.startsWith('game:')?value:'');
  const external=input('Externer HTTPS-Link (freiwillig)',value.startsWith('https:')?value:'','url');
  internal.setAttribute('aria-label','Lernspiel auswählen');
  internal.onchange=()=>{if(internal.value)external.value=''};
  external.oninput=()=>{if(external.value)internal.value=''};
  return {internal,external,value:()=>internal.value||external.value.trim()};
 }
 function openGame(value,title){
  if(!/^game:[a-z0-9-]+$/.test(value))return;
  const file=value.slice(5)+'.html';
  if(!catalog().has(value)){toast('Dieses Lernspiel ist nicht mehr verfügbar.');return;}
  originalFrame('original/spiele/'+encodeURIComponent(file),title,{areaId:'valley',contextLabel:'Ankunfts-Areal'});document.getElementById('returnFromOriginal').textContent='← Zur Ankunftszeit';document.getElementById('returnFromOriginal').onclick=()=>travelTo('valley');
 }
 function linkNode(t){
  if(!t.link)return null;
  if(t.link.startsWith('game:'))return button('Übung öffnen',()=>openGame(t.link,t.title));
  if(t.link.startsWith('https://')){const a=el('a','Externen Link öffnen','ar-link');a.href=t.link;a.target='_blank';a.rel='noopener noreferrer';return a;}
  return null;
 }
 function taskForm(b,goals,task,save,admin=false,children=[],date=''){
  const title=input('z. B. 10 Seiten lesen, etwas zeichnen, Einmaleins üben',task?.title||'');title.required=true;title.maxLength=180;
  const links=linkControls(task?.link||'');
  const f=form(field('Aufgabe',title),field('LernSafari-Übung (freiwillig)',links.internal),field('Externe Website (freiwillig)',links.external));
  let audience,start,end,goal;
  if(admin){
   audience=select([['Alle Kinder',''],...children.map(c=>[c.username,String(c.id)])],task?.user_id==null?'':String(task.user_id));
   start=input('Beginn',task?.start_date||date,'date');start.required=true;end=input('Ende (freiwillig)',task?.end_date||'','date');
   f.append(field('Für wen?',audience),field('Sichtbar ab',start),field('Sichtbar bis (leer = ohne Ende)',end));
  }else{
   goal=select([['Keinem Ziel zuordnen',''],...goals.map(g=>[g.title,g.id])],task?.goal_id||'');f.append(field('Passendes Ziel (freiwillig)',goal));
  }
  f.append(submit(task?'Änderungen speichern':admin?'Flamingo-Aufgabe hinzufügen':'Aufgabe hinzufügen'));
  f.onsubmit=e=>{e.preventDefault();const p={action:admin?'teacher-task-save':'own-task-save',id:task?.id,title:title.value,link:links.value()};if(admin)Object.assign(p,{user_id:audience.value?Number(audience.value):null,start_date:start.value,end_date:end.value});else p.goal_id=goal.value;save(p);};
  b.append(f);return f;
 }
 function renderChild(host){
  const identity=current();
  if(!window.LernSafariCloud?.hasPersonalChild()){host.replaceChildren(box('Ankunftszeit','Melde dich mit deinem persönlichen Tierkonto an.'));return;}
  let ticket=0,busy=false;
  const refresh=async()=>{
   const mine=++ticket;const loading=el('p','Deine Ankunftszeit wird geladen …','ar-muted');host.replaceChildren(loading);
   try{const d=await api('/arrival');if(mine!==ticket||!loading.isConnected||!host.isConnected||identity!==current()||state.destination!=='valley')return;render(d)}
   catch(e){if(mine!==ticket||!host.isConnected||identity!==current())return;host.replaceChildren(el('p',e.message,'ar-error'),button('Nochmals versuchen',refresh))}
  };
  const render=d=>{
   host.replaceChildren();const shell=el('div',undefined,'arrival-shell');host.append(shell);
   const banner=el('header',undefined,'ar-banner');banner.append(el('h2','🌞 Meine Ankunftszeit'),el('p','Wähle, was du heute lernen, üben oder entdecken möchtest.'),el('small',new Intl.DateTimeFormat('de-CH',{timeZone:'Europe/Zurich',weekday:'long',day:'numeric',month:'long'}).format(new Date(d.date+'T12:00:00Z'))));shell.append(banner);
   const status=el('p','','ar-status');status.setAttribute('role','status');shell.append(status);
   const save=async p=>{if(busy)return;busy=true;status.textContent='Wird gespeichert …';try{await api('/arrival',p);if(status.isConnected)await refresh()}catch(e){status.textContent=e.message;status.className='ar-error'}finally{busy=false}};
   const gbox=box('🎯 Meine Ziele',d.goals.length+' von 3 aktiven Zielen · Du kannst auch während der Woche neue Ziele setzen.');
   const pending=d.goals.some(g=>g.week!==d.week);if(pending)gbox.append(el('p','Neue Woche! Entscheide bei deinen bisherigen Zielen: Beibehalten oder beenden.','ar-note'));
   for(const g of d.goals){
    const item=el('article',undefined,'ar-goal');item.append(el('h3',g.title));
    if(g.target>0){const progress=el('progress');progress.max=g.target;progress.value=g.progress;progress.setAttribute('aria-label','Zielfortschritt');item.append(el('p',g.progress+' / '+g.target+' '+g.unit),progress);
     const row=el('div',undefined,'ar-actions');row.append(button('−',()=>save({action:'goal-progress',id:g.id,progress:Math.max(0,g.progress-1)})),button('+',()=>save({action:'goal-progress',id:g.id,progress:Math.min(g.target,g.progress+1)})));item.append(row)}
    const row=el('div',undefined,'ar-actions');
    if(g.week!==d.week)row.append(button('Beibehalten',()=>save({action:'goal-keep',id:g.id}),'ar-primary'));
    row.append(button('Ziel erreicht',()=>save({action:'goal-end',id:g.id,achieved:true})),button('Ziel beenden',()=>{if(confirm('Dieses Ziel beenden? Es bleibt in deinem Logbuch.'))save({action:'goal-end',id:g.id,achieved:false})}));
    item.append(row);gbox.append(item);
   }
   if(d.goals.length<3){
    const name=input('z. B. Ein Buch lesen oder ein Rätsel lösen');name.required=true;name.maxLength=180;
    const target=input('Anzahl (freiwillig)','','number');target.min='1';target.max='999';target.step='1';
    const unit=input('z. B. Seiten, Übungen oder Minuten');unit.maxLength=40;
    const f=form(field('Mein neues Ziel',name),field('Messbares Ziel (freiwillig)',target),field('Einheit (freiwillig)',unit),submit('Ziel hinzufügen'));
    f.onsubmit=e=>{e.preventDefault();save({action:'goal-create',title:name.value,target:target.value?Number(target.value):0,unit:unit.value})};gbox.append(f);
   }
   shell.append(gbox);
   const taskList=(source,title,desc)=>{
    const b=box(title,desc),tasks=d.tasks.filter(t=>t.source===source);const list=el('div',undefined,'ar-tasks');
    const renderTask=t=>{
     const row=el('article',undefined,'ar-task'+(t.done?' ar-done':'')),label=el('label',undefined,'ar-check'),check=el('input');check.type='checkbox';check.checked=Boolean(t.done);check.onchange=()=>save({action:'task-done',id:t.id,done:check.checked});label.append(check,el('span',t.title));row.append(label);if(t.goal_id){const goal=d.goals.find(g=>g.id===t.goal_id);if(goal)row.append(el('small','Ziel: '+goal.title))}
     const actions=el('div',undefined,'ar-actions'),link=linkNode(t);if(link)actions.append(link);
     if(source==='child'){actions.append(button('Bearbeiten',()=>{row.replaceChildren();taskForm(row,d.goals,t,save);row.append(button('Abbrechen',()=>render(d)))}),button('Entfernen',()=>{if(confirm('Aufgabe entfernen?'))save({action:'own-task-archive',id:t.id})}));}
     row.append(actions);list.append(row);
    };
    const open=tasks.filter(t=>!t.done),done=tasks.filter(t=>t.done);if(!open.length)b.append(el('p',source==='teacher'?'Keine offenen Flamingo-Aufgaben.':'Du hast keine offenen eigenen Aufgaben.','ar-muted'));open.forEach(renderTask);b.append(list);
    if(done.length){const details=el('details');details.append(el('summary','Erledigt ('+done.length+')'));const completed=el('div');details.append(completed);done.forEach(t=>{renderTask(t);completed.append(list.lastElementChild)});b.append(details);}
    if(source==='child')taskForm(b,d.goals,null,save);
    return b;
   };
   shell.append(taskList('teacher','🦩 Aufgaben vom Flamingo','Diese Aufgaben hat die Lehrperson ausgewählt.'),taskList('child','📝 Meine eigenen Aufgaben','Eigene Ideen, auch ausserhalb der LernSafari. Offene Aufgaben bleiben erhalten.'));
   const day=new Date(d.date+'T12:00:00Z').getUTCDay();
   if(day===5||day===6||day===0){const r=box('📖 Mein Wochenrückblick','Freiwillig: Was ist dir gelungen? Was möchtest du weiter üben?');const t=el('textarea');t.rows=3;t.maxLength=1000;t.placeholder='Diese Woche …';t.value=d.reflections.find(x=>x.week===d.week)?.body||'';const f=form(field('Mein Rückblick',t),submit('Rückblick speichern'));f.onsubmit=e=>{e.preventDefault();save({action:'reflection',body:t.value})};r.append(f);shell.append(r)}
   const shortcuts=box('Weitere Ideen');const row=el('div',undefined,'ar-actions');row.append(button('🌊 Lern-Lagune',()=>travelTo('lagoon')),button('🏝️ Oase · Rätsel & Spiele',()=>travelTo('oasis')),button('📖 Mein Logbuch',()=>showModal('logbook')));shortcuts.append(row);shell.append(shortcuts);
  };
  refresh();
 }
 function adminMount(host){
  let saving=false,seq=0;
  const refresh=async()=>{const mine=++seq;host.replaceChildren(el('p','Ankunfts-Areal wird geladen …'));try{const d=await api('/admin-arrival',null,true);if(mine===seq&&host.isConnected)render(d)}catch(e){if(mine===seq&&host.isConnected)host.replaceChildren(el('p',e.message,'ar-error'),button('Erneut laden',refresh))}};
  function render(d){
   host.replaceChildren();const shell=el('div',undefined,'arrival-shell');host.append(shell);const status=el('p','','ar-status');shell.append(status);
   const save=async p=>{if(saving)return;saving=true;status.textContent='Speichert …';try{await api('/admin-arrival',p,true);await refresh()}catch(e){status.textContent=e.message;status.className='ar-error'}finally{saving=false}};
   const goals=box('🎯 Aktuelle Ziele aller Kinder',d.goals.length+' aktive Ziele · '+d.children.length+' Tierkonten');
   const grid=el('div',undefined,'ar-admin-grid');
   for(const c of d.children){const tile=el('article',undefined,'ar-goal');const list=d.goals.filter(g=>g.user_id===c.id);tile.append(el('h3',c.username+' · '+list.length+'/3'));if(!list.length)tile.append(el('p','Noch kein aktives Ziel','ar-muted'));for(const g of list){tile.append(el('p',g.title+(g.target?' — '+g.progress+'/'+g.target+' '+g.unit:'')+(g.week!==d.week?' · Wochenentscheidung offen':'')))}grid.append(tile)}
   goals.append(grid,button('Übersicht aktualisieren',refresh));shell.append(goals);
   const tasks=box('🦩 Aufgaben planen','Für alle oder einzelne Kinder · freier Text, LernSafari-Spiele oder externe Links.');
   taskForm(tasks,[],null,save,true,d.children,d.date);
   for(const t of d.tasks){const card=el('article',undefined,'ar-task'),c=d.children.find(c=>c.id===t.user_id),uids=new Set(d.done.filter(x=>x.task_id===t.id).map(x=>x.user_id));card.append(el('h3',t.title),el('p',(c?c.username:'Alle Kinder')+' · '+t.start_date+(t.end_date?' bis '+t.end_date:' · ohne Ende')),el('p','Erledigt: '+(c?(uids.has(c.id)?c.username:'noch nicht'):d.children.filter(c=>uids.has(c.id)).map(c=>c.username).join(', ')||'noch niemand')));
    const row=el('div',undefined,'ar-actions');row.append(button('Bearbeiten',()=>{card.replaceChildren();taskForm(card,[],t,save,true,d.children,d.date);card.append(button('Abbrechen',()=>render(d)))}),button('Archivieren',()=>{if(confirm('Aufgabe archivieren?'))save({action:'teacher-task-archive',id:t.id})}));card.append(row);tasks.append(card);}
   shell.append(tasks);
  }
  refresh();return {refresh};
 }
 async function journal(host){
  const identity=current();const section=box('📖 Mein Lernjournal','Deine Ziele und Rückblicke bleiben hier erhalten.');host.prepend(section);section.append(el('p','Lade dein Journal …','ar-muted'));
  try{const d=await api('/arrival');if(!section.isConnected||identity!==current()||state.modal!=='logbook')return;
   section.replaceChildren(el('h2','📖 Mein Lernjournal'),button('Zur Ankunftszeit',()=>travelTo('valley'),'ar-primary'));
   const active=el('div',undefined,'ar-goal');active.append(el('h3','Meine aktuellen Ziele'));for(const g of d.goals)active.append(el('p',g.title+(g.target?' · '+g.progress+'/'+g.target+' '+g.unit:'')));if(!d.goals.length)active.append(el('p','Noch keine Ziele gesetzt.'));section.append(active);
   const history=el('details');history.append(el('summary','Vergangene Ziele und Rückblicke'));
   for(const r of d.history)history.append(el('p',r.title+' · '+(r.status==='achieved'?'Erreicht':'Beendet')+' · Woche '+r.week));
   for(const r of d.reviews.filter(r=>r.decision==='continued'))history.append(el('p',r.title+' · Beibehalten · Woche '+r.week));
   for(const r of d.reflections){history.append(el('h4','Woche '+r.week),el('p',r.body))}
   if(!d.history.length&&!d.reviews.length&&!d.reflections.length)history.append(el('p','Dein Journal ist noch leer.'));section.append(history);
  }catch(e){if(section.isConnected&&identity===current())section.replaceChildren(el('h3','Lernjournal'),el('p',e.message,'ar-error'))}
 }
 function morning(){
  if(!window.LernSafariCloud?.hasPersonalChild()||state.screen!=='camp')return;
  const now=new Date(),parts=Object.fromEntries(new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich',weekday:'short',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(now).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));
  const date=parts.year+'-'+parts.month+'-'+parts.day;const weekday=new Date(date+'T12:00:00Z').getUTCDay(),hour=Number(parts.hour);
  if(weekday===0||weekday===6||hour<6||hour>=11)return;
  const key='ls-arrival-visited:'+current()+':'+date;
  try{if(sessionStorage.getItem(key))return;sessionStorage.setItem(key,'1')}catch(_){}
  travelTo('valley');
 }
 window.LernSafariArrival={mount:renderChild,adminMount,journal,morning};
 renderValley=function(){renderChild(document.getElementById('destinationContent'))};
 for(const btn of document.querySelectorAll('[data-arrival-open]'))btn.onclick=()=>travelTo('valley');
})();
