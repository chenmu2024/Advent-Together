import assert from 'node:assert/strict';
import {products} from '../shared/catalog.mjs';
assert.ok(process.env.OPS_SECRET?.length>=32,'GitHub ADVENT_OPS_SECRET missing or too short');
const base='https://adventcalendarforfriends.online';
const get=path=>fetch(base+path,{headers:{Authorization:'Bearer '+process.env.OPS_SECRET},signal:AbortSignal.timeout(25000)});
let c;
for(let i=0;i<30;i++){
 const config=await fetch(base+'/api/config',{signal:AbortSignal.timeout(15000)});
 if(config.ok){c=await config.json();if(c.paymentsEnabled===true&&c.sandboxEnabled===false&&c.pilotEnabled===false)break;}
 await new Promise(r=>setTimeout(r,5000));
}
assert.ok(c,'Production config not available');console.log('Public checkout enabled: '+c.paymentsEnabled+'; sandbox: '+c.sandboxEnabled+'; pilot: '+c.pilotEnabled);
assert.equal(c.paymentsEnabled,true,'Production checkout not deployed or paused');
assert.equal(c.pilotEnabled,false,'Temporary pilot still exposed');
const status=await get('/api/ops/status');assert.equal(status.status,200,'Cloudflare OPS_SECRET authentication or database failed');assert.equal((await status.json()).ok,true);console.log('OPS authorization and D1 status: OK');
const r=await get('/api/ops/merchant-catalog');console.log('Merchant catalog HTTP: '+r.status);
assert.equal(r.status,200,'Check deployment and production Waffo credentials');
const result=await r.json();if(typeof result.reason==='string'&&/^[A-Z_]+$/.test(result.reason))console.log('Merchant diagnostic: '+result.reason);if(Number.isInteger(result.httpStatus))console.log('Provider HTTP status: '+result.httpStatus);for(const i of result.issues||[])console.log('Catalog issue: '+i.sku+' '+i.reason);
assert.equal(result.ok,true,'Merchant catalog incomplete');
const expected=products.filter(p=>!p.disabled);
assert.equal(Object.keys(result.mapping).length,expected.length);for(const p of expected)assert.match(result.mapping[p.sku],/^PROD_[A-Za-z0-9]+$/);
console.log('Matched active products: '+expected.length);console.log('WAFFO_PRODUCTS='+JSON.stringify(result.mapping));

if(result.readiness){for(const [key,value] of Object.entries(result.readiness))console.log('Readiness '+key+': '+value);assert.equal(result.readiness.salesEnabled,true);assert.equal(result.readiness.liveAccepted,true);assert.equal(result.readiness.mappingConfigured,true,'Production catalog mapping not deployed');}else throw Error('New merchant readiness diagnostic not deployed');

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

const productResponse=await fetch(base+'/api/products',{signal:AbortSignal.timeout(15000)});assert.equal(productResponse.status,200);
const catalog=await productResponse.json();assert.equal(catalog.paymentsEnabled,true);
assert.equal(catalog.products.length,18);
for(const p of expected)assert.ok(catalog.products.some(x=>x.sku===p.sku&&x.cents===p.cents&&!x.disabled));
const retired=await get('/api/ops/pilot-ledger');assert.equal(retired.status,404);
console.log('Public sales: 18 verified SKUs; temporary diagnostic retired. No live order created by CI.');

// Verify the new read-only aggregate route after the updated deployment is reachable.
let funnel;for(let i=0;i<18;i++){const r=await get('/api/ops/funnel');if(r.status===200){const f=await r.json();if(f.giftStats?.length===12){funnel=f;break}}if(r.status!==404&&r.status!==200)throw Error('Funnel HTTP '+r.status);await new Promise(r=>setTimeout(r,5000))}
assert.equal(funnel?.ok,true,'Aggregate reporting not deployed');assert.equal(funnel.windowDays,7);console.log('Aggregate reporting: OK; optional counters enabled='+funnel.optional.enabled+'; optional schema available='+funnel.optional.schemaAvailable);

const schema=await get('/api/ops/gift-schema');if(schema.ok){const data=await schema.json();console.log('Production gift reaction schema available: '+data.reactionsAvailable)}else console.log('Gift schema check HTTP '+schema.status+'; verify migration separately.');
// Read-only gift release verification; no new live order.
assert.equal(catalog.products.filter(p=>p.sku.startsWith('GIFT')).length,12);console.log('Production gift catalog: exactly 12 approved gifts.');

assert.equal(funnel.giftStats?.length,12,'V3.1 gift cohort endpoint not deployed');console.log('Gift cohort stats: 12 SKUs; optional event storage '+(funnel.optional.schemaAvailable?'available':'not installed')+'; enabled '+funnel.optional.enabled+'.');

let finance;for(let i=0;i<18;i++){const r=await get('/api/ops/finance');if(r.ok){finance=await r.json();break}if(r.status!==404)throw Error('Finance HTTP '+r.status);await new Promise(r=>setTimeout(r,5000))}assert.equal(finance?.ok,true);assert.equal(finance.actualNetIncomeCents,null);const review=await get('/api/ops/order-review');assert.equal(review.status,200);const queue=await review.json();assert.ok(Array.isArray(queue.orders));console.log('Finance and order-review endpoints available; fee/settlement evidence required. Review records '+queue.orders.length+' (no IDs logged).');
