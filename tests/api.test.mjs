import test from 'node:test';
import assert from 'node:assert/strict';
import {makeDb} from './db-fixture.mjs';
import {onRequest} from '../functions/api/[[path]].js';
import {dayAt} from '../shared/calendar.mjs';

test('calendar creation, private notes, date locks, session recovery and deletion',async()=>{
 const {db,sql}=makeDb();const env={DB:db};
 const origin='https://calendar.test';
 async function call(path,{cookie='',body,query='',crossOrigin=false}={}){
  const request=new Request(origin+'/api/'+path+query,{method:body===undefined?'GET':'POST',headers:{...(cookie?{Cookie:cookie}:{}),...(body===undefined?{}:{'Content-Type':'application/json',Origin:crossOrigin?'https://bad.test':origin}),'CF-Connecting-IP':'192.0.2.1'},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const response=await onRequest({request,env,params:{path:path.split('/')}});
  const json=await response.json();return {status:response.status,...json,cookie:response.headers.get('set-cookie')?.split(';')[0]||''};
 }
 const create={name:'Jamie',timezone:'UTC',mode:'custom',start:dayAt('UTC'),days:2,theme:'classic',relationship:'friends',multi:false};
 assert.equal((await call('create',{body:create,crossOrigin:true})).status,403);
 const owner=await call('create',{body:create});assert.equal(owner.status,201);assert.ok(owner.cookie&&owner.recovery);
 const path='calendar/'+owner.id;
 const friend=await call(path+'/message',{body:{door:0,body:'private secret',sender:'A friend'}});assert.equal(friend.status,201);assert.ok(friend.cookie);
 assert.equal((await call(path+'/message',{cookie:friend.cookie,body:{door:0,body:'duplicate'}})).status,409);
 const publicData=await call(path);assert.equal(publicData.owner,false);assert.ok(!JSON.stringify(publicData).includes('private secret'));
 assert.equal((await call(path+'/open',{query:'?door=0',cookie:friend.cookie})).status,403);
 assert.equal((await call(path+'/open',{query:'?door=1',cookie:owner.cookie})).status,403);
 assert.equal((await call(path+'/open',{query:'?door=0',cookie:owner.cookie})).messages[0].body,'private secret');
 assert.equal((await call(path+'/archive',{cookie:friend.cookie})).status,403);
 assert.equal((await call(path+'/archive',{cookie:owner.cookie})).messages.length,1);
 assert.equal((await call('checkout',{cookie:owner.cookie,body:{calendar:owner.id,sku:'GIFT01'}})).status,503);
 assert.equal((await call(path+'/message',{cookie:owner.cookie,body:{door:1,body:'self note'}})).status,403);
 assert.equal((await call(path+'/bonus',{cookie:friend.cookie})).status,403);
 const paidId='f'.repeat(48);sql.prepare("INSERT INTO messages(id,calendar_id,sender_id,door,sender_name,body,wrapping,created_at) VALUES(?,?,?,?,?,?,'GIFT01',?)").run(paidId,owner.id,sql.prepare('SELECT sender_id FROM messages WHERE id=?').get(friend.id).sender_id,1,'Friend','Paid future gift',Date.now());
 assert.equal((await call(path+'/edit',{cookie:friend.cookie,body:{message:paidId,remove:true}})).status,403);
 assert.equal((await call('order',{cookie:friend.cookie,query:'?id='+'f'.repeat(48)})).status,404);
 assert.equal((await call('ops/status')).status,404);
 assert.deepEqual((await call(path+'/bonus',{cookie:owner.cookie})).messages,[]);
 const restored=await call('recover',{body:{code:owner.recovery}});assert.equal(restored.status,200);assert.equal((await call(path,{cookie:restored.cookie})).owner,true);assert.equal((await call(path,{cookie:owner.cookie})).owner,false);
 assert.equal((await call(path+'/delete',{cookie:restored.cookie,body:{}})).status,200);
 assert.equal((await call(path)).status,404);
 assert.equal(sql.prepare('SELECT body FROM messages WHERE id=?').get(friend.id).body,'[deleted]');
});
test('production invalid requests rejected without CAPTCHA dependency',async()=>{
 const {db}=makeDb();const response=await onRequest({request:new Request('https://example.com/api/create',{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json'},body:'{}'}),env:{DB:db},params:{path:['create']}});
 assert.equal(response.status,400);assert.equal((await response.json()).error,'Enter a name and choose a free theme')
});

test('guarded edits, withdrawal scrub and atomic calendar removal',async()=>{const {db,sql}=makeDb(),env={DB:db,CALENDAR_EXTRAS_ENABLED:'true'},origin='https://calendar.test';async function call(path,body,cookie=''){const r=await onRequest({request:new Request(origin+'/api/'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie,'CF-Connecting-IP':'192.0.2.9'},body:JSON.stringify(body)}),env,params:{path:path.split('/')}});return {...await r.json(),status:r.status,cookie:r.headers.get('set-cookie')?.split(';')[0]||''}}const owner=await call('create',{name:'Owner',timezone:'UTC',mode:'custom',start:dayAt('UTC'),days:3,theme:'classic',relationship:'friends',multi:true});assert.equal(owner.status,201);const path='calendar/'+owner.id;const friend=await call(path+'/message',{door:1,body:'original',sender:'Private name'});assert.equal(friend.status,201);assert.equal((await call(path+'/edit',{message:friend.id,body:'edited'},friend.cookie)).status,200);assert.equal(sql.prepare('SELECT body FROM messages WHERE id=?').get(friend.id).body,'edited');sql.prepare('UPDATE messages SET hidden=1 WHERE id=?').run(friend.id);assert.equal((await call(path+'/edit',{message:friend.id,body:'must not change'},friend.cookie)).status,409);sql.prepare('UPDATE messages SET hidden=0 WHERE id=?').run(friend.id);assert.equal((await call(path+'/edit',{message:friend.id,remove:true},friend.cookie)).status,200);assert.equal(sql.prepare('SELECT sender_name FROM messages WHERE id=?').get(friend.id).sender_name,'[deleted]');assert.equal((await call(path+'/edit',{message:friend.id,body:'resurrect'},friend.cookie)).status,403);sql.prepare("INSERT INTO calendar_extras(calendar_id,welcome,updated_at) VALUES(?,'Private welcome',?)").run(owner.id,Date.now());assert.equal((await call(path+'/delete',{},owner.cookie)).status,200);assert.equal(sql.prepare('SELECT name FROM calendars WHERE id=?').get(owner.id).name,'[deleted]');assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM calendar_extras').get().n,0)});

test('private creation request keys prevent duplicate calendars and support a lost first response without reviving revoked sessions',async()=>{
 const {db,sql}=makeDb(),env={DB:db},origin='https://calendar.test';
 async function call(path,body,cookie=''){
  const r=await onRequest({request:new Request(origin+'/api/'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie,'CF-Connecting-IP':'192.0.2.11'},body:JSON.stringify(body)}),env,params:{path:path.split('/')}});
  return {...await r.json(),status:r.status,cookie:r.headers.get('set-cookie')?.split(';')[0]||''};
 }
 const draft={name:'Retry test',timezone:'UTC',mode:'custom',start:dayAt('UTC'),days:2,theme:'classic',requestKey:'a'.repeat(48)};
 assert.equal((await call('create',{...draft,requestKey:'invalid'})).status,400);
 const first=await call('create',draft);assert.equal(first.status,201);assert.ok(first.cookie&&first.recovery);
 assert.notEqual(first.id,draft.requestKey);assert.notEqual(first.id,first.recovery);
 const lost=await call('create',draft);assert.equal(lost.status,200);assert.equal(lost.id,first.id);assert.equal(lost.cookie,first.cookie);assert.equal(lost.recovery,first.recovery);
 const retried=await call('create',draft,first.cookie);assert.equal(retried.status,200);assert.equal(retried.id,first.id);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM calendars').get().n,1);
 const other=await call('create',{...draft,requestKey:'b'.repeat(48)});assert.equal(other.status,201);
 assert.equal((await call('create',draft,other.cookie)).status,409);
 const authenticated={...draft,requestKey:'c'.repeat(48)};
 const owned=await call('create',authenticated,first.cookie);assert.equal(owned.status,201);
 assert.equal((await call('create',authenticated,first.cookie)).id,owned.id);
 assert.equal((await call('create',authenticated)).status,409);
 const restored=await call('recover',{code:first.recovery});assert.equal(restored.status,200);
 assert.equal((await call('create',draft)).status,409);
 assert.equal((await call('create',draft,first.cookie)).status,409);
 assert.equal((await call('create',draft,restored.cookie)).id,first.id);
 assert.equal((await call('calendar/'+first.id+'/delete',{},restored.cookie)).status,200);
 assert.equal((await call('create',draft,restored.cookie)).status,409);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM calendars').get().n,3);
 const concurrent={...draft,requestKey:'d'.repeat(48)};
 const both=await Promise.all([call('create',concurrent),call('create',concurrent)]);
 assert.deepEqual(both.map(x=>x.status).sort(),[200,201]);
 assert.equal(both[0].id,both[1].id);assert.equal(both[0].cookie,both[1].cookie);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM calendars').get().n,4);
});

test('paused and unknown browser writes do not consume D1 rate-limit or session quota',async()=>{
 const {db,sql}=makeDb(),origin='https://calendar.test',env={DB:db,PAUSE_NEW_CALENDARS:'true',PAUSE_NEW_MESSAGES:'true',PAUSE_NEW_ORDERS:'true'};
 let calls=0;const guarded={prepare(...args){calls++;return db.prepare(...args)},batch(...args){calls++;return db.batch(...args)}};
 async function call(path,body={},crossOrigin=false){
  return onRequest({request:new Request(origin+'/api/'+path,{method:'POST',headers:{Origin:crossOrigin?'https://other.test':origin,'Content-Type':'application/json',Cookie:'at_session='+'a'.repeat(48)},body:JSON.stringify(body)}),env:{...env,DB:guarded},params:{path:path.split('/')}});
 }
 for(const path of ['create','checkout','calendar/'+'a'.repeat(48)+'/message'])assert.equal((await call(path)).status,503);
 assert.equal((await call('unknown')).status,404);
 assert.equal((await call('calendar/'+'a'.repeat(48)+'/unknown')).status,404);
 assert.equal((await call('create',{},true)).status,403);
 assert.equal(calls,0);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM rate_limits').get().n,0);
 const config=await onRequest({request:new Request(origin+'/api/config'),env,params:{path:['config']}});
 assert.equal((await config.json()).paymentsEnabled,false);
});
