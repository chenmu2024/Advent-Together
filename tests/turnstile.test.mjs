import test from 'node:test';import assert from 'node:assert/strict';import {verifyTurnstile} from '../shared/turnstile.mjs';
const env={TURNSTILE_SECRET:'test-secret'},body={turnstileToken:'sample'},request=new Request('https://advent.example/api/create');
const mock=data=>async()=>Response.json(data);
test('missing or wrong secret fails closed with actionable diagnostics',async()=>{
 assert.equal((await verifyTurnstile({},body,request)).code,'TURNSTILE_NOT_CONFIGURED');
 assert.equal((await verifyTurnstile(env,body,request,mock({success:false,'error-codes':['invalid-input-secret']}))).code,'TURNSTILE_SECRET_INVALID');
});
test('expired token and unexpected hostname remain rejected',async()=>{
 assert.equal((await verifyTurnstile(env,body,request,mock({success:false,'error-codes':['timeout-or-duplicate']}))).code,'TURNSTILE_EXPIRED');
 assert.equal((await verifyTurnstile(env,body,request,mock({success:true,hostname:'elsewhere.example'}))).code,'TURNSTILE_HOSTNAME_MISMATCH');
 assert.equal(await verifyTurnstile(env,body,request,mock({success:true,hostname:'advent.example'})),null);
});
test('provider downtime and malformed tokens are rejected',async()=>{
 assert.equal((await verifyTurnstile(env,body,request,async()=>{throw Error('network')})).code,'TURNSTILE_UNAVAILABLE');
 assert.equal((await verifyTurnstile(env,{},request)).code,'TURNSTILE_REQUIRED');
});

test('Siteverify JSON and retries keep one idempotency key; fail closed after exhaustion',async()=>{let count=0,first;const result=await verifyTurnstile(env,body,request,async(url,opts)=>{assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');assert.equal(opts.headers['Content-Type'],'application/json');assert.equal(opts.redirect,'manual');const sent=JSON.parse(opts.body);assert.equal(sent.secret,env.TURNSTILE_SECRET);assert.equal(sent.response,body.turnstileToken);if(!first)first=sent.idempotency_key;assert.equal(sent.idempotency_key,first);if(++count===1)throw Error('network');if(count===2)return Response.json({success:false,'error-codes':['internal-error']});return Response.json({success:true,hostname:'advent.example'})});assert.equal(result,null);assert.equal(count,3);let failures=0;assert.equal((await verifyTurnstile(env,body,request,async()=>{failures++;return new Response('',{status:503})})).code,'TURNSTILE_UNAVAILABLE');assert.equal(failures,3)});

test('official dummy key allowed only on verified isolated preview',async()=>{const {TEST_DB_ID,TEST_ORIGIN}=await import('../shared/test-environment.mjs');const db={prepare:()=>({bind:()=>({first:async()=>({id:TEST_DB_ID})})})};const e={APP_ENV:'test',TURNSTILE_TEST_MODE:'true',DB:db,TURNSTILE_SECRET:'real-key'};let sent;const provider=async(url,opts)=>{sent=JSON.parse(opts.body);return Response.json({success:true,hostname:'example.com'})};assert.equal(await verifyTurnstile(e,body,new Request(TEST_ORIGIN+'/api/create'),provider),null);assert.equal(sent.secret,'1x0000000000000000000000000000000AA');assert.equal((await verifyTurnstile({...e,APP_ENV:'prod'},body,new Request(TEST_ORIGIN+'/api/create'),provider)).code,'TURNSTILE_HOSTNAME_MISMATCH');assert.equal(sent.secret,'real-key');assert.equal((await verifyTurnstile({...e,DB:null},body,new Request(TEST_ORIGIN+'/api/create'),provider)).code,'TURNSTILE_HOSTNAME_MISMATCH');assert.equal(sent.secret,'real-key');});
