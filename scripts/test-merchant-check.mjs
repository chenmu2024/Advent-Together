import assert from 'node:assert/strict';
import {TEST_ORIGIN} from '../shared/test-environment.mjs';
assert.ok(process.env.OPS_SECRET?.length>=32,'Missing GitHub management secret');
const config=await fetch(TEST_ORIGIN+'/api/config',{signal:AbortSignal.timeout(15000)});console.log('Preview config HTTP '+config.status);assert.equal(config.status,200,'Preview not deployed or test database not initialized');const c=await config.json();assert.equal(c.paymentsEnabled,false);assert.equal(c.devMode,false);assert.equal(c.sandboxEnabled,true,'Test checkout not deployed');assert.equal(c.testEnvironmentVerified,true,'Preview deployment has not loaded the isolated test build');console.log('Human verification required: '+c.humanVerificationRequired+'; sandbox: '+c.sandboxEnabled);
const r=await fetch(TEST_ORIGIN+'/api/ops/test-catalog',{headers:{Authorization:'Bearer '+process.env.OPS_SECRET},signal:AbortSignal.timeout(25000)});console.log('Test catalog HTTP '+r.status);assert.equal(r.status,200,'Preview management key or deployment unavailable');const x=await r.json();if(x.reason)console.log('Test diagnostic: '+x.reason);for(const i of x.issues||[])console.log(i.sku+': '+i.reason);assert.equal(x.ok,true);assert.equal(Object.keys(x.mapping).length,3);console.log('WAFFO_TEST_PRODUCTS='+JSON.stringify(x.mapping));

assert.equal(c.humanVerificationRequired,false,'Captcha-free preview not deployed');
const probe=await fetch(TEST_ORIGIN+'/api/create',{method:'POST',headers:{Origin:TEST_ORIGIN,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(15000)});const p=await probe.json();console.log('No-captcha API validation HTTP '+probe.status+'; '+p.error);assert.equal(probe.status,400);assert.equal(p.error,'Enter a name and choose a free theme');

if(process.env.GITHUB_EVENT_PATH){
 const {readFileSync}=await import('node:fs');
 const event=JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));
 if(event.head_commit?.message?.includes('[sandbox-checkout-smoke]')){
  const {spawnSync}=await import('node:child_process');
  const local=spawnSync(process.execPath,['--test','tests/commerce.test.mjs','tests/waffo-edge.test.mjs'],{stdio:'inherit'});
  assert.equal(local.status,0,'Local payment/fulfillment regression failed');
  await import('./sandbox-checkout-smoke.mjs');
 }
}

if(process.env.GITHUB_EVENT_PATH){
 const {readFileSync,mkdtempSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const event=JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));
 if(event.head_commit?.message?.includes('[hosted-sandbox-e2e]')){
  const {spawnSync}=await import('node:child_process');const prefix=mkdtempSync(join(tmpdir(),'advent-qa-'));
  const install=spawnSync('npm',['install','--prefix',prefix,'--no-audit','--no-fund','playwright@1.56.1'],{stdio:'inherit'});assert.equal(install.status,0,'QA browser dependency install failed');
  process.env.QA_PLAYWRIGHT=prefix;await import('./hosted-sandbox-e2e.mjs');
 }
}

if(process.env.GITHUB_EVENT_PATH){const {readFileSync}=await import('node:fs');const event=JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));if(event.head_commit?.message?.includes('[sandbox-qa-refund]'))await import('./sandbox-qa-refund.mjs');}
