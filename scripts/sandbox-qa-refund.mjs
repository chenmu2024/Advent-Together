import assert from 'node:assert/strict';
import {TEST_ORIGIN} from '../shared/test-environment.mjs';
assert.ok(process.env.OPS_SECRET?.length>=32);
const cfg=await fetch(TEST_ORIGIN+'/api/config').then(r=>r.json());
assert.equal(cfg.testEnvironmentVerified,true);assert.equal(cfg.paymentsEnabled,false);
async function run(){
 const r=await fetch(TEST_ORIGIN+'/api/ops/qa-refund',{method:'POST',headers:{Authorization:'Bearer '+process.env.OPS_SECRET},redirect:'error',signal:AbortSignal.timeout(55000)});
 let j;try{j=await r.json()}catch{j={}};
 return {status:r.status,data:j};
}
let result;
for(let i=0;i<9;i++){
 result=await run();if(result.status!==404)break;await new Promise(r=>setTimeout(r,5000));
}
console.log('Sandbox refund HTTP '+result.status+'; '+JSON.stringify(result.data));
assert.ok(result.data.ok,'Actual refund ticket request not accepted');
if(result.data.stage!=='refund_confirmed'){
 for(let i=0;i<12;i++){
  await new Promise(r=>setTimeout(r,5000));result=await run();
  if(result.data.stage==='refund_confirmed')break;
 }
}
console.log('Final refund status: '+JSON.stringify(result.data));
assert.equal(result.data.stage,'refund_confirmed','Refund request may be pending merchant review; actual refund not confirmed');
assert.equal(result.data.activeEntitlements,0);assert.equal(result.data.theme,'classic');
console.log('REAL SANDBOX REFUND AND THEME REVOCATION: PASS');
