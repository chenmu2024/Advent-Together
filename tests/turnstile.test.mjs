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
