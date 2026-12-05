import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import {onRequest} from '../functions/api/[[path]].js';
import {dayAt} from '../shared/calendar.mjs';
function makeDb(){
 const sql=new DatabaseSync(':memory:');
 for(const file of fs.readdirSync('migrations').filter(p=>p.endsWith('.sql')).sort())sql.exec(fs.readFileSync('migrations/'+file,'utf8'));
 const db={prepare(query){return {bind(...args){const s=sql.prepare(query);return {first:async()=>s.get(...args)??null,all:async()=>({results:s.all(...args)}),run:async()=>({meta:{changes:Number(s.run(...args).changes)}}),rawRun:()=>s.run(...args)}}}},async batch(stmts){sql.exec('BEGIN');try{const result=stmts.map(s=>s.rawRun());sql.exec('COMMIT');return result}catch(e){sql.exec('ROLLBACK');throw e}}};
 return {db,sql};
}
test('calendar creation, private notes, date locks, session recovery and deletion',async()=>{
 const {db,sql}=makeDb();const env={DB:db,ALLOW_UNPROTECTED_DEV:'true'};
 const origin='https://calendar.test';
 async function call(path,{cookie='',body,query='',crossOrigin=false}={}){
  const request=new Request(origin+'/api/'+path+query,{method:body===undefined?'GET':'POST',headers:{...(cookie?{Cookie:cookie}:{}),...(body===undefined?{}:{'Content-Type':'application/json',Origin:crossOrigin?'https://bad.test':origin}),'CF-Connecting-IP':'192.0.2.1'},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const response=await onRequest({request,env,params:{path:path.split('/')}});
  const json=await response.json();return {status:response.status,...json,cookie:response.headers.get('set-cookie')?.split(';')[0]||''};
 }
 const create={name:'Jamie',timezone:'UTC',mode:'custom',start:dayAt('UTC'),days:2,theme:'classic',relationship:'friends',multi:false,turnstileToken:'dev'};
 assert.equal((await call('create',{body:create,crossOrigin:true})).status,403);
 const owner=await call('create',{body:create});assert.equal(owner.status,201);assert.ok(owner.cookie&&owner.recovery);
 const path='calendar/'+owner.id;
 const friend=await call(path+'/message',{body:{door:0,body:'private secret',sender:'A friend',turnstileToken:'dev'}});assert.equal(friend.status,201);assert.ok(friend.cookie);
 assert.equal((await call(path+'/message',{cookie:friend.cookie,body:{door:0,body:'duplicate',turnstileToken:'dev'}})).status,409);
 const publicData=await call(path);assert.equal(publicData.owner,false);assert.ok(!JSON.stringify(publicData).includes('private secret'));
 assert.equal((await call(path+'/open',{query:'?door=0',cookie:friend.cookie})).status,403);
 assert.equal((await call(path+'/open',{query:'?door=1',cookie:owner.cookie})).status,403);
 assert.equal((await call(path+'/open',{query:'?door=0',cookie:owner.cookie})).messages[0].body,'private secret');
 assert.equal((await call(path+'/archive',{cookie:friend.cookie})).status,403);
 assert.equal((await call(path+'/archive',{cookie:owner.cookie})).messages.length,1);
 assert.equal((await call('checkout',{cookie:owner.cookie,body:{calendar:owner.id,sku:'GIFT01'}})).status,503);
 assert.equal((await call(path+'/message',{cookie:owner.cookie,body:{door:1,body:'self note',turnstileToken:'dev'}})).status,403);
 assert.equal((await call(path+'/bonus',{cookie:friend.cookie})).status,403);
 assert.deepEqual((await call(path+'/bonus',{cookie:owner.cookie})).messages,[]);
 const restored=await call('recover',{body:{code:owner.recovery,turnstileToken:'dev'}});assert.equal(restored.status,200);assert.equal((await call(path,{cookie:restored.cookie})).owner,true);assert.equal((await call(path,{cookie:owner.cookie})).owner,false);
 assert.equal((await call(path+'/delete',{cookie:restored.cookie,body:{}})).status,200);
 assert.equal((await call(path)).status,404);
 assert.equal(sql.prepare('SELECT body FROM messages WHERE id=?').get(friend.id).body,'[deleted]');
});
test('production defaults fail closed if challenge not configured',async()=>{
 const {db}=makeDb();const response=await onRequest({request:new Request('https://example.com/api/create',{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json'},body:'{}'}),env:{DB:db},params:{path:['create']}});
 assert.equal(response.status,503);assert.equal((await response.json()).code,'TURNSTILE_NOT_CONFIGURED')
});
