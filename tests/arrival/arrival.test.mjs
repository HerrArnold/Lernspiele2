import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
const W=read('cloudflare/arrival-route.js'),sql=read('cloudflare/arrival-migration.sql');
const route=new Function('currentUser','currentAdmin','respond','validISO',W+';return {arrivalRoute,arrivalCalendar,arrivalLink};')(
 async r=>r.headers.get('x-test-child')?{id:Number(r.headers.get('x-test-child')),role:'child'}:null,
 async r=>r.headers.get('x-test-admin')==='yes',
 (v,status)=>new Response(JSON.stringify(v),{status}),
 v=>/^\d{4}-\d\d-\d\d$/.test(v)&&!isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v
);
function setup(){
 const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE users(id INTEGER PRIMARY KEY, username TEXT, role TEXT); INSERT INTO users VALUES (1,"One","child"),(2,"Two","child");'.replaceAll('"',"'"));db.exec(sql);
 const wrap={prepare(sql){const s=db.prepare(sql);return {bind(...p){return {first:async()=>s.get(...p)||null,all:async()=>({results:s.all(...p)}),run:async()=>({meta:{changes:s.run(...p).changes}}),execute:()=>({meta:{changes:s.run(...p).changes}})}}}},async batch(ops){db.exec('BEGIN');try{const rs=ops.map(x=>x.execute());db.exec('COMMIT');return rs}catch(e){db.exec('ROLLBACK');throw e}}};
 const call=async(user,p,admin=false,status=200)=>{
  const path=admin?'/admin-arrival':'/arrival';const headers=user==='admin'?{'x-test-admin':'yes'}:user?{'x-test-child':String(user)}:{};
  const r=await route.arrivalRoute(new Request('https://test.invalid'+path,{method:p?'POST':'GET',headers,body:p?JSON.stringify(p):undefined}),{DB:wrap},path,'test');
  const result=await r.json();assert.equal(r.status,status,JSON.stringify(result));return result;
 };
 return {db,call};
}
test('Swiss week boundary changes on Monday in Europe/Zurich',()=>{assert.deepEqual(route.arrivalCalendar(new Date('2026-12-27T23:01:00Z')),{date:'2026-12-28',week:'2026-12-28'});assert.equal(route.arrivalCalendar(new Date('2026-12-27T22:59:00Z')).week,'2026-12-21')});
test('goal limit, account isolation, weekly keep/end, new goals and history',async()=>{const {db,call}=setup();await call(null,null,false,403);await call(1,null,true,403);for(let i=0;i<3;i++)await call(1,{action:'goal-create',title:'Goal '+i,target:10,unit:'pages'});await call(1,{action:'goal-create',title:'4'},false,409);const d=await call(1),g=d.goals[0];await call(2,{action:'goal-progress',id:g.id,progress:1},false,404);await call(1,{action:'goal-progress',id:g.id,progress:3});db.prepare("UPDATE arrival_goals SET week='2026-12-14' WHERE id=?").run(g.id);await call(1,{action:'goal-keep',id:g.id});const after=await call(1);assert.equal(after.goals[0].week,d.week);assert.equal(after.goals[0].progress,3);assert.equal(after.reviews[0].decision,'continued');await call(1,{action:'goal-end',id:g.id,achieved:true});await call(1,{action:'goal-create',title:'New goal'});assert.equal((await call(1)).history[0].status,'achieved');assert.equal((await call(2)).goals.length,0);assert.equal((await call('admin',null,true)).goals.length,3)});
test('teacher and personal tasks, attribution, dates, links and archiving',async()=>{const {call}=setup(),d=await call(1);await call(1,{action:'own-task-save',title:'Read',link:'https://example.org/'});const t=(await call(1)).tasks[0];await call(2,{action:'task-done',id:t.id,done:true},false,404);await call(1,{action:'task-done',id:t.id,done:true});assert.equal((await call(1)).tasks[0].done,1);await call(1,{action:'own-task-save',title:'bad',link:'javascript:alert(1)'},false,400);await call('admin',{action:'teacher-task-save',title:'Math',user_id:1,start_date:d.date,end_date:d.date,link:'game:zahlen-zauber'},true);const teacher=(await call(1)).tasks.find(t=>t.source==='teacher');assert.equal((await call(2)).tasks.length,0);await call(1,{action:'own-task-archive',id:teacher.id},false,404);await call(1,{action:'task-done',id:teacher.id,done:true});assert.equal((await call('admin',null,true)).done.length,1);await call('admin',{action:'teacher-task-archive',id:teacher.id},true);assert.equal((await call(1)).tasks.length,1);await call(1,{action:'reflection',body:'A good week'});assert.equal((await call(1)).reflections[0].body,'A good week')});
test('new number exercise preserves six formats; archive is read-only; no code references the main worker',()=>{const n=read('original/assets/zahlen-zauber.js');for(const s of ['word','parity','place','decomp','art','line'])assert.match(n,new RegExp("section\\('"+s+"'"));assert.match(n,/newNumber/);assert(!n.includes('/number-day?'));assert.match(read('topic-navigation.js'),/zahlen-zauber\.html/);assert.match(read('advent-calendar.js'),/isArchived\(\).*ls-advent-answer/);assert.match(read('index.html'),/arrival\.js\?v=/);assert.match(read('app.js'),/Ankunfts-Areal/);assert.match(read('original/assets/login-config.js'),/lernsafari-api-test-v34/);});

test('morning arrival opens once per personal account and Swiss school day',()=>{
 const store=new Map(),nav=[];let now;
 class Clock extends Date{constructor(...args){super(...(args.length?args:[now]))}}
 const state={screen:'camp'};
 const cloud={hasPersonalChild:()=>true,getIdentity:()=> 'Test'};
 const window={LernSafariCloud:cloud};
 const document={querySelectorAll:()=>[]};
 const sessionStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
 new Function('window','document','state','sessionStorage','travelTo','Date','renderValley',read('arrival.js'))(window,document,state,sessionStorage,id=>nav.push(id),Clock,()=>{});
 const tick=(date)=>{now=date;window.LernSafariArrival.morning()};
 tick('2026-12-28T04:59:00Z');assert.equal(nav.length,0);
 tick('2026-12-28T05:00:00Z');assert.deepEqual(nav,['valley']);
 tick('2026-12-28T07:00:00Z');assert.equal(nav.length,1);
 tick('2026-12-29T10:00:00Z');assert.equal(nav.length,1);
 tick('2027-01-02T07:00:00Z');assert.equal(nav.length,1);
 tick('2027-01-04T07:00:00Z');assert.equal(nav.length,2);
 cloud.hasPersonalChild=()=>false;tick('2027-01-05T07:00:00Z');assert.equal(nav.length,2);
});
