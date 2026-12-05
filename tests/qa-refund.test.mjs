import test from 'node:test';
import assert from 'node:assert/strict';
import {makeDb} from './db-fixture.mjs';
import {qaRefund} from '../shared/qa-refund.mjs';
import {operations} from '../shared/operations.mjs';
import {TEST_ORIGIN,TEST_DB_ID} from '../shared/test-environment.mjs';
const id='a'.repeat(48),owner='b'.repeat(48),order='c'.repeat(48),secret='d'.repeat(48);
const env={APP_ENV:'test',WAFFO_TEST_MERCHANT_ID:'mock',WAFFO_TEST_PRIVATE_KEY:'mock',WAFFO_TEST_STORE_ID:'store',WAFFO_TEST_PRODUCTS:JSON.stringify({CAL01:'PROD_2'}),OPS_SECRET:secret};
const request=(method='GET',auth=true)=>new Request(TEST_ORIGIN+'/api/ops/qa-refund',{method,headers:auth?{Authorization:'Bearer '+secret}:{}});
function fixture(){
 const {db,sql}=makeDb();
 sql.exec('CREATE TABLE payment_test_identity(id TEXT PRIMARY KEY)');
 sql.prepare('INSERT INTO payment_test_identity VALUES(?)').run(TEST_DB_ID);
 sql.prepare('INSERT INTO guests VALUES(?,?,?)').run(owner,'hash',1);
 sql.prepare("INSERT INTO calendars(id,owner_id,name,theme,mode,timezone,start_date,days,relationship,per_guest,multi,created_at,expires_at) VALUES(?,?,'QA sandbox paid delivery','gold','custom','UTC','2026-12-05',2,'friends',3,0,?,?)").run(id,owner,Date.now(),Date.now()+86400000);
 sql.prepare("INSERT INTO orders(id,buyer_id,calendar_id,sku,amount_cents,currency,payment_state,fulfillment_state,provider_order,provider_product,provider_payment,charged_cents,target_json,created_at,environment) VALUES(?,?,?,'CAL01',699,'USD','paid','fulfilled','ORD_demo','PROD_2','PAY_demo',699,'{}',?,'test')").run(order,owner,id,Date.now());
 sql.prepare("INSERT INTO entitlements(id,order_id,calendar_id,sku) VALUES(?,?,?,'CAL01')").run(order,order,id);
 return {db,sql};
}
const clientFactory=()=>({graphql:{query:async()=>({data:{onetimeOrder:{id:'ORD_demo',testMode:true,status:'completed',currency:'USD',onetimeProduct:{id:'PROD_2'},payments:[{id:'PAY_demo',status:'succeeded',snapshotAmountDetails:{currency:'USD',subtotal:'6.99',total:'6.99'}}]}}})}});
test('read-only refund diagnostic verifies existing sandbox payment without claiming a refund',async()=>{
 const {db,sql}=fixture(),r=await qaRefund({db,env,request:request(),clientFactory});
 assert.equal(r.ok,true);assert.equal(r.stage,'provider_order_verified');assert.equal(r.refundConfirmed,false);assert.equal(r.activeEntitlements,1);
 assert.equal(sql.prepare('SELECT payment_state FROM orders').get().payment_state,'paid');
});
test('refund diagnostic rejects writes, wrong environment and unauthenticated management access',async()=>{
 const {db}=fixture();
 assert.equal((await qaRefund({db,env,request:request('POST'),clientFactory})).ok,false);
 assert.equal((await qaRefund({db,env:{...env,APP_ENV:'prod'},request:request(),clientFactory})).ok,false);
 assert.equal((await operations({db,env,request:request('GET',false),path:'ops/qa-refund'})).status,404);
 assert.equal((await operations({db,env,request:request('POST'),path:'ops/qa-refund'})).status,404);
});
test('provider exception returns only a safe stage; no raw credentials or exception text',async()=>{
 const {db}=fixture(),r=await qaRefund({db,env,request:request(),clientFactory:()=>{throw Error('private diagnostic detail')}});
 assert.deepEqual(r,{ok:false,stage:'provider_lookup',error:'Diagnostic step failed'});
});

test('gift diagnostic distinguishes full refund from unpaid non-delivery',async()=>{const {db,sql}=fixture();sql.prepare("UPDATE calendars SET name='QA Test' WHERE id=?").run(id);sql.prepare("UPDATE orders SET sku='GIFT01',amount_cents=199,charged_cents=199,payment_state='refunded' WHERE id=?").run(order);sql.prepare("UPDATE entitlements SET sku='GIFT01',revoked_at=1 WHERE order_id=?").run(order);sql.prepare("INSERT INTO refunds VALUES('refund-demo',?,199,'succeeded')").run(order);sql.prepare("INSERT INTO messages(id,calendar_id,sender_id,door,sender_name,body,wrapping,created_at) VALUES(?,?,?,0,'QA','test','classic',1)").run(order,id,owner);sql.prepare("INSERT INTO orders(id,buyer_id,calendar_id,sku,amount_cents,target_json,created_at,environment) VALUES(?,?,?,'GIFT01',199,'{}',2,'test')").run('e'.repeat(48),owner,id);const req=new Request(TEST_ORIGIN+'/api/ops/qa-refund?sku=GIFT01');const r=await qaRefund({db,env,request:req});assert.equal(r.refundConfirmed,true);assert.equal(r.unpaidNoDelivery,true);});
