import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {TEST_ORIGIN} from '../shared/test-environment.mjs';
const random=()=>randomBytes(24).toString('hex');
async function call(path,{body,cookie}={}){
 const r=await fetch(TEST_ORIGIN+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{...(cookie?{Cookie:cookie}:{}),...(body===undefined?{}:{Origin:TEST_ORIGIN,'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual',signal:AbortSignal.timeout(35000)});
 let data;try{data=await r.json()}catch{data={}};
 return {status:r.status,data,cookie:r.headers.get('set-cookie')?.split(';')[0]};
}
const config=await call('config');
assert.equal(config.status,200);assert.equal(config.data.testEnvironmentVerified,true);assert.equal(config.data.sandboxEnabled,true);assert.equal(config.data.paymentsEnabled,false);
const owner=await call('create',{body:{name:'QA sandbox checkout',timezone:'UTC',mode:'custom',start:new Date().toISOString().slice(0,10),days:3,theme:'classic',relationship:'friends'}});
assert.equal(owner.status,201,'Sandbox calendar creation');assert.ok(owner.cookie&&owner.data.id);
const calendar=owner.data.id,path='calendar/'+calendar;
const friend=await call(path+'/message',{body:{door:0,body:'QA free message',sender:'QA friend'}});
assert.equal(friend.status,201,'Free friend message');assert.ok(friend.cookie);
assert.equal((await call(path+'/open?door=0',{cookie:owner.cookie})).data.messages?.[0]?.body,'QA free message');
assert.equal((await call(path+'/open?door=1',{cookie:owner.cookie})).status,403,'Future door lock');
console.log('Sandbox free calendar, friend message and date lock: PASS');
let failures=0;
for(const [sku,amount,cookie,extra] of [['GIFT01',199,friend.cookie,{door:1,body:'QA unpaid gift',sender:'QA friend'}],['CAL01',699,owner.cookie,{}],['BOOK01',499,owner.cookie,{}]]){
 try{
  const code=random(),body={calendar,sku,requestKey:random(),orderRecoveryCode:code,...extra};
  const checkout=await call('checkout',{cookie,body});
  console.log(sku+' checkout HTTP '+checkout.status);
  assert.equal(checkout.status,201,'Provider checkout creation failed');assert.equal(checkout.data.sandbox,true);
  assert.equal(new URL(checkout.data.checkoutUrl).origin,'https://pancake.waffo.ai');
  const id=checkout.data.id;assert.match(id,/^[a-f0-9]{48}$/);
  const result=await call('order?id='+id,{cookie});
  assert.equal(result.status,200);assert.equal(result.data.order.sku,sku);assert.equal(result.data.order.amount_cents,amount);assert.equal(result.data.order.currency,'USD');assert.equal(result.data.order.payment_state,'pending');assert.equal(result.data.order.fulfillment_state,'pending');
  const recovery=await call('order-recover',{body:{code}});assert.equal(recovery.status,200);assert.equal(recovery.data.order.id,id);
  assert.equal((await call('order?id='+id)).status,404,'Anonymous order disclosure');
  if(sku==='GIFT01'){const duplicate=await call('checkout',{cookie,body});assert.equal(duplicate.status,201);assert.equal(duplicate.data.id,id,'Idempotency');}
  console.log(sku+' provider session created; order '+id.slice(0,8)+'…; USD '+(amount/100).toFixed(2)+'; pending/pending; recovery PASS; no charge attempted');
 }catch(e){failures++;console.log(sku+' acceptance failed: '+(e.code==='ERR_ASSERTION'?String(e.message).split('\n')[0]:e.name));}
}
const view=await call(path,{cookie:owner.cookie});assert.equal(view.status,200);assert.equal(view.data.calendar.theme,'classic');assert.equal(view.data.counts.some(x=>x.door===1),false);assert.deepEqual(view.data.owned,[]);
console.log('Unpaid orders grant no gift or upgrade: PASS. Real signed provider payment callbacks not exercised.');
assert.equal(failures,0,'One or more sandbox checkout sessions failed');
