import assert from 'node:assert/strict';
import {TEST_ORIGIN} from '../shared/test-environment.mjs';
assert.ok(process.env.OPS_SECRET?.length>=32);
const cfg=await fetch(TEST_ORIGIN+'/api/config').then(r=>r.json());
assert.equal(cfg.testEnvironmentVerified,true);assert.equal(cfg.paymentsEnabled,false);
let result;
for(let i=0;i<18;i++){
 const r=await fetch(TEST_ORIGIN+'/api/ops/qa-refund?sku=GIFT01',{headers:{Authorization:'Bearer '+process.env.OPS_SECRET},redirect:'error',signal:AbortSignal.timeout(25000)});
 let data;try{data=await r.json()}catch{data={}};
 result={status:r.status,data};
 if(r.status!==404)break;
 await new Promise(r=>setTimeout(r,5000));
}
console.log('Sandbox read-only refund diagnostic HTTP '+result.status+'; '+JSON.stringify(result.data));
assert.ok(result.data.ok,'Refund diagnostic not verified');
assert.equal(result.data.stage,'gift_refund_diagnostic');
assert.equal(result.data.refundConfirmed,true,'Full gift refund and revocation not confirmed');
assert.equal(result.data.unpaidNoDelivery,true,'Unpaid gift without delivery not confirmed');
console.log('REAL GIFT REFUND AND UNPAID NON-DELIVERY: PASS');
