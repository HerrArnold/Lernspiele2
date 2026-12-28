// Ankunfts-Areal: authenticated, isolated learning journal and assignments.
function arrivalCalendar(now=new Date()){
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
 return {date,week:d.toISOString().slice(0,10)};
}
function arrivalLink(v){
 if(!v)return '';
 if(typeof v!=='string'||v.length>500)throw Error('Ungültiger Link.');
 if(/^game:[a-z0-9-]+$/.test(v))return v;
 let u;try{u=new URL(v)}catch(_){throw Error('Bitte einen HTTPS-Link oder ein Lernspiel auswählen.')}
 if(u.protocol!=='https:'||u.username||u.password)throw Error('Nur HTTPS-Links ohne Anmeldedaten sind erlaubt.');
 return u.href;
}
async function arrivalRoute(req,env,path,origin){
 if(path!=='/arrival'&&path!=='/admin-arrival')return null;
 const reply=(b,s=200)=>respond(b,s,origin),db=env.DB,admin=path==='/admin-arrival',user=admin?null:await currentUser(req,env);
 if(admin?!await currentAdmin(req,env):!user||user.role!=='child')return reply({error:'Bitte mit einem berechtigten Konto anmelden.'},403);
 const {date,week}=arrivalCalendar(),stamp=new Date().toISOString(),uid=user?.id;
 const rows=async(sql,...p)=>(await db.prepare(sql).bind(...p).all()).results||[];
 const run=(sql,...p)=>db.prepare(sql).bind(...p).run();
 const fail=(error,status=400)=>reply({error},status);
 const txt=(v,max=180)=>typeof v==='string'?v.trim().slice(0,max):'';
 const changes=r=>Number(r?.meta?.changes||0);
 if(req.method==='GET'){
  if(admin){const [children,goals,tasks,done]=await Promise.all([
   rows("SELECT id,username FROM users WHERE role='child' ORDER BY username"),
   rows("SELECT id,user_id,title,week,progress,target,unit FROM arrival_goals WHERE status='active' ORDER BY user_id,created_at"),
   rows("SELECT id,user_id,title,link,start_date,end_date,archived FROM arrival_tasks WHERE source='teacher' AND archived=0 ORDER BY created_at DESC"),
   rows("SELECT d.task_id,d.user_id,d.done_at FROM arrival_task_done d JOIN arrival_tasks t ON t.id=d.task_id WHERE t.source='teacher' AND t.archived=0")
  ]);return reply({date,week,children,goals,tasks,done});}
  const [goals,tasks,history,reviews,reflections]=await Promise.all([
   rows("SELECT id,title,week,progress,target,unit,status FROM arrival_goals WHERE user_id=? AND status='active' ORDER BY created_at",uid),
   rows("SELECT t.id,t.source,t.title,t.link,t.goal_id,t.start_date,t.end_date,CASE WHEN d.task_id IS NULL THEN 0 ELSE 1 END AS done FROM arrival_tasks t LEFT JOIN arrival_task_done d ON d.task_id=t.id AND d.user_id=? WHERE t.archived=0 AND ((t.source='child' AND t.user_id=?) OR (t.source='teacher' AND (t.user_id IS NULL OR t.user_id=?) AND t.start_date<=? AND (t.end_date='' OR t.end_date>=?))) ORDER BY t.source DESC,t.created_at DESC",uid,uid,uid,date,date),
   rows("SELECT id,title,week,progress,target,unit,status,updated_at FROM arrival_goals WHERE user_id=? AND status!='active' ORDER BY updated_at DESC LIMIT 100",uid),
   rows("SELECT goal_id,title,week,progress,target,unit,decision,updated_at FROM arrival_goal_reviews WHERE user_id=? ORDER BY week DESC LIMIT 100",uid),
   rows("SELECT week,body,updated_at FROM arrival_reflections WHERE user_id=? ORDER BY week DESC LIMIT 100",uid)
  ]);return reply({date,week,goals,tasks,history,reviews,reflections});
 }
 if(req.method!=='POST')return fail('Methode nicht erlaubt',405);
 let p;try{const raw=await req.text();if(raw.length>6000)return fail('Anfrage zu gross',413);p=JSON.parse(raw);if(!p||typeof p!=='object'||Array.isArray(p))throw Error();}catch(_){return fail('Ungültige Anfrage');}
 const action=p.action,id=txt(p.id,80);
 if(admin){
  if(action==='teacher-task-save'){
   const title=txt(p.title),start=txt(p.start_date,10),end=txt(p.end_date,10);let link;
   try{link=arrivalLink(p.link)}catch(e){return fail(e.message)}
   if(!title||!validISO(start)||(end&&(!validISO(end)||end<start)))return fail('Titel und gültiger Zeitraum erforderlich.');
   const target=p.user_id===null?null:Number(p.user_id);
   if(target!==null&&(!Number.isInteger(target)||!(await db.prepare("SELECT id FROM users WHERE id=? AND role='child'").bind(target).first())))return fail('Ungültiges Tierkonto.');
   const r=id?await run("UPDATE arrival_tasks SET title=?,link=?,start_date=?,end_date=?,user_id=?,updated_at=? WHERE id=? AND source='teacher' AND archived=0",title,link,start,end,target,stamp,id):await run("INSERT INTO arrival_tasks(id,source,user_id,title,link,start_date,end_date,created_at,updated_at) VALUES(?,'teacher',?,?,?,?,?,?,?)",crypto.randomUUID(),target,title,link,start,end,stamp,stamp);
   return changes(r)?reply({ok:true}):fail('Aufgabe nicht gefunden.',404);
  }
  if(action==='teacher-task-archive'){const r=await run("UPDATE arrival_tasks SET archived=1,updated_at=? WHERE id=? AND source='teacher'",stamp,id);return changes(r)?reply({ok:true}):fail('Aufgabe nicht gefunden.',404);}
  return fail('Unbekannte Aktion');
 }
 if(action==='goal-create'){
  const title=txt(p.title),unit=txt(p.unit,40),target=Number(p.target||0);
  if(!title||!Number.isInteger(target)||target<0||target>999||target>0&&!unit)return fail('Bitte Ziel und gegebenenfalls eine Einheit angeben.');
  const r=await run("INSERT INTO arrival_goals(id,user_id,title,week,target,unit,created_at,updated_at) SELECT ?,?,?,?,?,?,?,? WHERE (SELECT count(*) FROM arrival_goals WHERE user_id=? AND status='active')<3",crypto.randomUUID(),uid,title,week,target,unit,stamp,stamp,uid);
  return changes(r)?reply({ok:true}):fail('Du kannst höchstens drei aktive Ziele haben.',409);
 }
 if(action==='goal-keep'||action==='goal-end'){
  const goal=await db.prepare("SELECT * FROM arrival_goals WHERE id=? AND user_id=? AND status='active'").bind(id,uid).first();
  if(!goal)return fail('Ziel nicht gefunden.',404);
  if(action==='goal-keep'&&goal.week===week)return reply({ok:true});
  const decision=action==='goal-keep'?'continued':p.achieved===true?'achieved':'ended';
  const a=db.prepare("INSERT OR IGNORE INTO arrival_goal_reviews(goal_id,user_id,week,title,progress,target,unit,decision,updated_at) SELECT id,user_id,week,title,progress,target,unit,?,? FROM arrival_goals WHERE id=? AND user_id=? AND status='active' AND week=?").bind(decision,stamp,id,uid,goal.week);
  const b=action==='goal-keep'?db.prepare("UPDATE arrival_goals SET week=?,updated_at=? WHERE id=? AND user_id=? AND status='active' AND week=?").bind(week,stamp,id,uid,goal.week):db.prepare("UPDATE arrival_goals SET status=?,updated_at=? WHERE id=? AND user_id=? AND status='active' AND week=?").bind(decision,stamp,id,uid,goal.week);
  const results=await db.batch([a,b]);return changes(results[1])?reply({ok:true}):fail('Bitte Ladezustand aktualisieren.',409);
 }
 if(action==='goal-progress'){
  const n=Number(p.progress);
  if(!Number.isInteger(n)||n<0||n>999)return fail('Ungültiger Fortschritt');
  const r=await run("UPDATE arrival_goals SET progress=?,updated_at=? WHERE id=? AND user_id=? AND status='active' AND target>0 AND target>=?",n,stamp,id,uid,n);
  return changes(r)?reply({ok:true}):fail('Ziel oder Fortschritt ungültig.',404);
 }
 if(action==='own-task-save'){
  const title=txt(p.title),goal=txt(p.goal_id,80)||null;let link;
  try{link=arrivalLink(p.link)}catch(e){return fail(e.message)}
  if(!title)return fail('Bitte beschreibe deine Aufgabe.');
  if(goal&&!(await db.prepare("SELECT id FROM arrival_goals WHERE id=? AND user_id=? AND status='active'").bind(goal,uid).first()))return fail('Dieses Ziel gehört nicht zu dir.');
  const r=id?await run("UPDATE arrival_tasks SET title=?,link=?,goal_id=?,updated_at=? WHERE id=? AND source='child' AND user_id=? AND archived=0",title,link,goal,stamp,id,uid):await run("INSERT INTO arrival_tasks(id,source,user_id,title,link,goal_id,created_at,updated_at) VALUES(?,'child',?,?,?,?,?,?)",crypto.randomUUID(),uid,title,link,goal,stamp,stamp);
  return changes(r)?reply({ok:true}):fail('Aufgabe nicht gefunden.',404);
 }
 if(action==='own-task-archive'){const r=await run("UPDATE arrival_tasks SET archived=1,updated_at=? WHERE id=? AND source='child' AND user_id=?",stamp,id,uid);return changes(r)?reply({ok:true}):fail('Aufgabe nicht gefunden.',404);}
 if(action==='task-done'){
  if(typeof p.done!=='boolean')return fail('Ungültiger Status.');
  const t=await db.prepare("SELECT id FROM arrival_tasks WHERE id=? AND archived=0 AND ((source='child' AND user_id=?) OR (source='teacher' AND (user_id IS NULL OR user_id=?) AND start_date<=? AND (end_date='' OR end_date>=?)))").bind(id,uid,uid,date,date).first();
  if(!t)return fail('Aufgabe nicht gefunden.',404);
  if(p.done)await run("INSERT OR IGNORE INTO arrival_task_done(task_id,user_id,done_at) VALUES(?,?,?)",id,uid,stamp);
  else await run("DELETE FROM arrival_task_done WHERE task_id=? AND user_id=?",id,uid);
  return reply({ok:true});
 }
 if(action==='reflection'){
  const body=txt(p.body,1000);if(!body)return fail('Schreibe zuerst einen kurzen Rückblick.');
  await run("INSERT INTO arrival_reflections(user_id,week,body,updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id,week) DO UPDATE SET body=excluded.body,updated_at=excluded.updated_at",uid,week,body,stamp);return reply({ok:true});
 }
 return fail('Unbekannte Aktion');
}
