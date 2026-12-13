import test from 'node:test';
import assert from 'node:assert/strict';
const base='https://lernsafari-api-test-v34.ergohd02.workers.dev';
async function call(path,body){const r=await fetch(base+path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});return {status:r.status,body:await r.json()};}
test('isolated worker health',async()=>{const r=await call('/health');assert.equal(r.status,200);assert.equal(r.body.ok,true);});
for(const path of ['/safari-party','/safari-party-sync'])test('unauthenticated GET '+path,async()=>assert.equal((await call(path)).status,403));
for(const [path,action] of [['/safari-party','create'],['/safari-party','start'],['/safari-party','join'],['/safari-party-sync','publish'],['/safari-party-sync','request']])test('unauthenticated '+action,async()=>assert.equal((await call(path,{action,id:'regression-invalid',title:'Unauthenticated regression'})).status,403));
