import assert from 'node:assert/strict';
import {TEST_ORIGIN} from '../shared/test-environment.mjs';
assert.ok(process.env.OPS_SECRET?.length>=32);
const cfg=await fetch(TEST_ORIGIN+'/api/config').then(r=>r.json());
assert.equal(cfg.testEnvironmentVerified,true);assert.equal(cfg.paymentsEnabled,false);
let result;
for(let i=0;i<18;i++){
 const r=await fetch(TEST_ORIGIN+'/api/ops/qa-refund',{headers:{Authorization:'Bearer '+process.env.OPS_SECRET},redirect:'error',signal:AbortSignal.timeout(25000)});
 let data;try{data=await r.json()}catch{data={}};
 result={status:r.status,data};
 if(r.status!==404)break;
 await new Promise(r=>setTimeout(r,5000));
}
console.log('Sandbox read-only refund diagnostic HTTP '+result.status+'; '+JSON.stringify(result.data));
assert.ok(result.data.ok,'Refund diagnostic not verified');
if(result.data.stage==='refund_confirmed'){assert.equal(result.data.activeEntitlements,0);assert.equal(result.data.theme,'classic');console.log('Refund and entitlement revocation confirmed');}
else console.log('Read-only provider verification completed. Actual refund remains unconfirmed. Check existing tickets in merchant dashboard before making another request.');
