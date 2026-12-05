import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectStoreReadiness,auditLiveReadiness,LIVE_WEBHOOK} from '../shared/live-readiness.mjs';
import {APPROVED_STORE} from '../shared/merchant-catalog.mjs';
import {PRIMARY_SITE,SUPPORT_EMAIL} from '../shared/site.mjs';
const hook={channel:'http',url:LIVE_WEBHOOK,events:['order.completed','refund.succeeded'],testMode:false};
const fixture=()=>({id:APPROVED_STORE,status:'active',prodEnabled:true,website:PRIMARY_SITE,supportEmail:SUPPORT_EMAIL,storeWebhooks:[hook]});
test('production gate requires active merchant, public domain, support email and both live webhook events',()=>{
 assert.equal(inspectStoreReadiness(fixture()).ok,true);
 for(const patch of [{prodEnabled:false},{status:'inactive'},{website:'https://example.com'},{supportEmail:'other@example.com'},{storeWebhooks:[{...hook,testMode:true}]},{storeWebhooks:[{...hook,events:['order.completed']}]},{storeWebhooks:[hook,hook]}])assert.equal(inspectStoreReadiness({...fixture(),...patch}).ok,false);
 assert.equal(inspectStoreReadiness({...fixture(),id:'wrong'}).ok,false);
});
test('production readiness is read-only and never exposes arbitrary provider errors',async()=>{
 const env={APP_ENV:'prod',WAFFO_MERCHANT_ID:'mock',WAFFO_PRIVATE_KEY:'mock',WAFFO_STORE_ID:APPROVED_STORE,WAFFO_PRODUCTS:'{}'};
 let calls=0;
 const r=await auditLiveReadiness(env,()=>({graphql:{query:async()=>{calls++;return {data:{store:fixture()}}}}}));
 assert.equal(r.ok,true);assert.equal(calls,1);
 assert.equal((await auditLiveReadiness({...env,APP_ENV:'test'},()=>{throw Error('unexpected')})).reason,'PRODUCTION_ENV_REQUIRED');
 assert.deepEqual(await auditLiveReadiness(env,()=>{throw Error('private details')}),{ok:false,reason:'PROVIDER_READINESS_QUERY_FAILED'});
});
