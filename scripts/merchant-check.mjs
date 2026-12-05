import assert from 'node:assert/strict';
import {products} from '../shared/catalog.mjs';
assert.ok(process.env.OPS_SECRET?.length>=32,'GitHub ADVENT_OPS_SECRET missing or too short');
const base='https://adventcalendarforfriends.online';
const get=path=>fetch(base+path,{headers:{Authorization:'Bearer '+process.env.OPS_SECRET},signal:AbortSignal.timeout(25000)});
const config=await fetch(base+'/api/config',{signal:AbortSignal.timeout(15000)});assert.equal(config.status,200);const c=await config.json();console.log('Public checkout enabled: '+c.paymentsEnabled+'; sandbox: '+c.sandboxEnabled);
assert.equal(c.paymentsEnabled,false,'Unexpected live checkout enabled during onboarding');
const status=await get('/api/ops/status');assert.equal(status.status,200,'Cloudflare OPS_SECRET authentication or database failed');assert.equal((await status.json()).ok,true);console.log('OPS authorization and D1 status: OK');
const r=await get('/api/ops/merchant-catalog');console.log('Merchant catalog HTTP: '+r.status);
assert.equal(r.status,200,'Check deployment and production Waffo credentials');
const result=await r.json();if(typeof result.reason==='string'&&/^[A-Z_]+$/.test(result.reason))console.log('Merchant diagnostic: '+result.reason);if(Number.isInteger(result.httpStatus))console.log('Provider HTTP status: '+result.httpStatus);for(const i of result.issues||[])console.log('Catalog issue: '+i.sku+' '+i.reason);
assert.equal(result.ok,true,'Merchant catalog incomplete');
const expected=products.filter(p=>!p.disabled);
assert.equal(Object.keys(result.mapping).length,expected.length);for(const p of expected)assert.match(result.mapping[p.sku],/^PROD_[A-Za-z0-9]+$/);
console.log('Matched active products: '+expected.length);console.log('WAFFO_PRODUCTS='+JSON.stringify(result.mapping));

if(result.readiness){for(const [key,value] of Object.entries(result.readiness))console.log('Readiness '+key+': '+value);assert.equal(result.readiness.salesEnabled,false);assert.equal(result.readiness.liveAccepted,false);assert.equal(result.readiness.mappingConfigured,true,'Production catalog mapping not deployed');}else throw Error('New merchant readiness diagnostic not deployed');

assert.equal(c.humanVerificationRequired,false,'Production CAPTCHA-free release not deployed');assert.equal(c.abuseProtection,'rate-limits');
const probe=await fetch(base+'/api/create',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(15000)});const validation=await probe.json();assert.equal(probe.status,400);assert.equal(validation.error,'Enter a name and choose a free theme');console.log('Production no-CAPTCHA validation: HTTP 400, no calendar created');

assert.equal(c.sandboxEnabled,false,'Production must not accept sandbox checkout');
assert.equal(result.readiness.calendarExtrasSchema,true,'Production D1 schema incomplete');
assert.equal(result.readiness.calendarExtrasEnabled,true,'Production extras disabled');
// Verify the deployed version, not the previous Pages build, before making readiness claims.
let live;
for(let i=0;i<18;i++){
 const response=await get('/api/ops/live-readiness');
 if(response.status===200){live=await response.json();break}
 if(response.status!==404)throw Error('Live readiness HTTP '+response.status);
 await new Promise(r=>setTimeout(r,5000));
}
assert.ok(live,'Live readiness endpoint not deployed');
console.log('Production merchant readiness: '+JSON.stringify(live));
const invalid=await fetch(base+'/api/webhooks/waffo/prod',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',redirect:'manual',signal:AbortSignal.timeout(15000)});
console.log('Unsigned production webhook HTTP '+invalid.status);assert.equal(invalid.status,400,'Unsigned live webhook must be rejected');
assert.equal(live.ok,true,'Production merchant or webhook readiness gate incomplete');

if(process.env.GITHUB_EVENT_PATH){
 const {readFileSync}=await import('node:fs');
 const e=JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));
 if(e.head_commit?.message?.includes('[pilot-ledger]')||process.env.GITHUB_EVENT_NAME==='workflow_dispatch'){
  let result;
  for(let i=0;i<18;i++){const r=await get('/api/ops/pilot-ledger');if(r.status===200){result=await r.json();break}if(r.status===409&&process.env.GITHUB_EVENT_NAME==='workflow_dispatch'){console.log('No active pilot ledger configured');break}if(r.status!==404)throw Error('Pilot ledger HTTP '+r.status);await new Promise(r=>setTimeout(r,5000));}
  if(result){console.log('Production pilot ledger: '+JSON.stringify(result));assert.ok(result.delivered||result.refunded,'Real order not yet verified as fulfilled');if(e.head_commit?.message?.includes('[pilot-refund-required]'))assert.equal(result.refunded,true,'Real refund and entitlement revocation not confirmed');}
  else if(process.env.GITHUB_EVENT_NAME!=='workflow_dispatch')throw Error('Pilot ledger not deployed');
 }
}
