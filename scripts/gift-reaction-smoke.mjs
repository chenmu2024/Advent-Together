// Explicit production smoke test: one synthetic free calendar, two free notes, no checkout.
// Do not print invitation IDs, cookies, recovery codes, or message contents.
import assert from 'node:assert/strict';
const origin='https://adventcalendarforfriends.online';
const jar={};
async function call(path,who,body){
 const headers={...(jar[who]?{Cookie:jar[who]}:{}),...(body!==undefined?{Origin:origin,'Content-Type':'application/json'}:{})};
 const r=await fetch(origin+'/api/'+path,{headers,method:body===undefined?'GET':'POST',...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual',signal:AbortSignal.timeout(20000)});
 const cookie=r.headers.get('set-cookie');if(cookie)jar[who]=cookie.split(';')[0];
 let json;try{json=await r.json()}catch{throw Error('Non-JSON response: HTTP '+r.status)}
 return {status:r.status,json};
}
let id;
try{
 const c=await call('create','owner',{name:'Automated gift reaction smoke test',theme:'classic',mode:'custom',timezone:'UTC',start:new Date().toISOString().slice(0,10),days:2,relationship:'friends',multi:false});
 assert.equal(c.status,201);id=c.json.id;assert.match(id,/^[a-f0-9]{48}$/);
 const p='calendar/'+id;
 const sent=await call(p+'/message','sender',{door:0,body:'Synthetic free wish for automated verification',sender:'Smoke test'});
 const future=await call(p+'/message','sender',{door:1,body:'Synthetic locked wish',sender:'Smoke test'});
 assert.equal(sent.status,201);assert.equal(future.status,201);
 assert.equal((await call(p+'/open?door=1','owner')).status,403);
 assert.equal((await call(p+'/reaction','owner',{message:future.json.id,reaction:'heart'})).status,403);
 assert.equal((await call(p+'/reaction','sender',{message:sent.json.id,reaction:'heart'})).status,403);
 assert.equal((await call(p+'/collection','sender')).status,403);
 const opened=await call(p+'/open?door=0','owner');assert.equal(opened.status,200);assert.equal(opened.json.reactionsEnabled,true);
 assert.equal((await call(p+'/reaction','owner',{message:sent.json.id,reaction:'heart'})).status,200);
 const received=await call(p+'/own-messages','sender');assert.equal(received.status,200);assert.equal(received.json.messages.find(m=>m.id===sent.json.id)?.reaction,'heart');
 assert.equal((await call(p+'/reaction','owner',{message:sent.json.id,reaction:'thanks'})).status,200);
 const updated=await call(p+'/own-messages','sender');assert.equal(updated.json.messages.find(m=>m.id===sent.json.id)?.reaction,'thanks');
 const stranger=await call(p+'/own-messages','stranger');assert.equal(stranger.status,200);assert.deepEqual(stranger.json.messages,[]);
 const collection=await call(p+'/collection','owner');assert.equal(collection.status,200);assert.deepEqual(collection.json.gifts,[]);
 console.log('PASS: production free-note gratitude, update, sender isolation, owner-only collection, locked date privacy. No checkout created.');
}finally{if(id){const removed=await call('calendar/'+id+'/delete','owner',{});assert.equal(removed.status,200,'Synthetic calendar cleanup failed');assert.equal(removed.json.deleted,true);console.log('PASS: synthetic calendar deleted through normal owner API.');}}
