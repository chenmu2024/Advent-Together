import {APPROVED_STORE} from './merchant-catalog.mjs';
import {paymentConfig} from './waffo.mjs';
import {edgeClient} from './waffo-edge.mjs';
import {PRIMARY_SITE,SUPPORT_EMAIL} from './site.mjs';
export const LIVE_WEBHOOK=PRIMARY_SITE+'/api/webhooks/waffo/prod';
const REQUIRED=['order.completed','refund.succeeded'];
export function inspectStoreReadiness(store){
 if(store?.id!==APPROVED_STORE)return {ok:false,reason:'STORE_MISMATCH'};
 const hooks=Array.isArray(store.storeWebhooks)?store.storeWebhooks:[];
 const production=hooks.filter(h=>h.testMode===false&&h.channel==='http'&&h.url===LIVE_WEBHOOK);
 const events=REQUIRED.filter(event=>production.some(h=>Array.isArray(h.events)&&h.events.includes(event)));
 const details={merchantProductionEnabled:store.prodEnabled===true,storeActive:store.status==='active',storeWebsiteMatches:typeof store.website==='string'&&store.website.replace(/\/$/,'')===PRIMARY_SITE,storeSupportEmailMatches:store.supportEmail===SUPPORT_EMAIL,webhookCount:production.length,requiredWebhookEvents:events,webhookConfigured:events.length===REQUIRED.length,duplicateWebhook:production.length>1};
 return {ok:details.merchantProductionEnabled&&details.storeActive&&details.storeWebsiteMatches&&details.storeSupportEmailMatches&&details.webhookConfigured&&!details.duplicateWebhook,...details};
}
export async function auditLiveReadiness(env,clientFactory=edgeClient){
 if(env.APP_ENV!=='prod')return {ok:false,reason:'PRODUCTION_ENV_REQUIRED'};
 const cfg=paymentConfig(env,'prod',{settlement:true});
 if(!cfg||cfg.storeId!==APPROVED_STORE)return {ok:false,reason:'PRODUCTION_CONFIGURATION_MISSING'};
 try{
  const client=clientFactory(cfg);
  const r=await client.graphql.query({query:'query($id: String!) { store(id:$id) { id status prodEnabled website supportEmail storeWebhooks { channel url events testMode } } }',variables:{id:cfg.storeId}});
  if(r.errors?.length)return {ok:false,reason:'PROVIDER_READINESS_QUERY_REJECTED'};
  return inspectStoreReadiness(r.data?.store);
 }catch{return {ok:false,reason:'PROVIDER_READINESS_QUERY_FAILED'}}
}
