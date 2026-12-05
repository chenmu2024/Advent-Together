import {createHash} from 'node:crypto';
import {APPROVED_STORE,matchMerchantCatalog} from './merchant-catalog.mjs';
// Provider adapter: tested interface is intentionally separate from the live API.
// Never enable a real checkout before merchant, SKU, signed event and fulfillment acceptance.
import {edgeClient,importMerchantKey,verifyEdgeWebhook} from './waffo-edge.mjs';
import {products} from './catalog.mjs';
export function cents(value){if(typeof value!=='string'||!/^\d{1,9}(\.\d{1,2})?$/.test(value))return null;const [a,b='']=value.split('.');return Number(a)*100+Number(b.padEnd(2,'0'))}
export function checkoutParams({order,productId,origin}){
 const p=products.find(x=>x.sku===order.sku&&!x.disabled);
 if(!p||p.cents!==order.amount_cents||order.currency!=='USD'||!/^PROD_[A-Za-z0-9]+$/.test(productId))throw Error('Invalid approved product mapping');
 return {productId,currency:'USD',buyerIdentity:order.buyer_id,priceSnapshot:{amount:(p.cents/100).toFixed(2),taxCategory:'digital_goods'},orderMerchantExternalId:order.id,metadata:{sku:p.sku,merchant_order_id:order.id},successUrl:new URL('/checkout/result/?order='+encodeURIComponent(order.id),origin).href,allowPromotionCodes:false,expiresInSeconds:900};
}
// Restricted acceptance: only a nominated calendar and Golden Star may initiate a live order.
export function pilotConfigured(env){return env.APP_ENV==='prod'&&env.PAYMENTS_ENABLED==='false'&&env.WAFFO_LIVE_ACCEPTED!=='true'&&env.PAUSE_NEW_ORDERS!=='true'&&/^[a-f0-9]{64}$/.test(env.WAFFO_LIVE_PILOT_HASH||'')}
export function pilotTarget(env,calendar,sku='GIFT01'){
 return pilotConfigured(env)&&typeof calendar==='string'&&/^[a-f0-9]{48}$/.test(calendar)&&sku==='GIFT01'&&createHash('sha256').update(calendar).digest('hex')===env.WAFFO_LIVE_PILOT_HASH;
}
export function paymentConfig(env,mode='test',{settlement=false,pilot=false}={}){
 const test=mode==='test';if(!test&&mode!=='prod')return null;
 if(test?env.APP_ENV!=='test':env.APP_ENV!=='prod')return null;
 if(!settlement&&(test?env.WAFFO_SANDBOX_ENABLED!=='true':(!pilot&&(env.PAYMENTS_ENABLED!=='true'||env.WAFFO_LIVE_ACCEPTED!=='true'))||typeof env.OPS_SECRET!=='string'||env.OPS_SECRET.length<32||!env.SUPPORT_EMAIL||env.CALENDAR_EXTRAS_ENABLED!=='true'))return null;
 if(pilot&&(test||!pilotConfigured(env)))return null;
 const prefix=test?'WAFFO_TEST_':'WAFFO_';const merchantId=env[prefix+'MERCHANT_ID'],privateKey=env[prefix+'PRIVATE_KEY'],storeId=env[prefix+'STORE_ID'];let mapping;try{mapping=JSON.parse(env[prefix+'PRODUCTS']||'null')}catch{return null}if(!merchantId||!privateKey||!storeId||!mapping||typeof mapping!=='object'||Array.isArray(mapping))return null;
 if(!settlement&&!test&&products.filter(p=>!p.disabled).some(p=>!/^PROD_[A-Za-z0-9]+$/.test(mapping[p.sku]||'')))return null;
 return {merchantId,privateKey,storeId,mapping,mode};
}
export async function createProviderCheckout(env,order,productId,origin,mode='test'){
 const cfg=paymentConfig(env,mode)|| (mode==='prod'&&pilotTarget(env,order.calendar_id,order.sku)?paymentConfig(env,mode,{pilot:true}):null);if(!cfg)throw Error('Payments disabled');
 const client=edgeClient(cfg);
 const product=await client.graphql.query({query:'query ($id: String!) { store(id: $id) { id onetimeProducts { id name status prices { currency priceInfo { amount } } } } }',variables:{id:cfg.storeId}});
 const store=product.data?.store;
 const mapped=store?.onetimeProducts?.find(p=>p.id===productId);
 if(product.errors?.length||store?.id!==cfg.storeId||!mapped||mapped.status!=='active'||!mapped.prices?.some(p=>p.currency==='USD'&&cents(p.priceInfo?.amount)===order.amount_cents))throw Error('Product not verified in configured store');
 const result=await client.checkout.authenticated.create(checkoutParams({order,productId,origin}),{idempotencyKey:order.id});
 const u=new URL(result.checkoutUrl);if(u.protocol!=='https:'||u.hostname!=='pancake.waffo.ai')throw Error('Unexpected checkout host');
 return result;
}
export async function parseProviderWebhook(raw,signature,env,mode='test'){
 const cfg=paymentConfig(env,mode,{settlement:true});if(!cfg||!signature)throw Error('Payments disabled');
 const e=await verifyEdgeWebhook(raw,signature,{mode,publicKey:env[mode==='test'?'WAFFO_WEBHOOK_TEST_PUBLIC_KEY':'WAFFO_WEBHOOK_PROD_PUBLIC_KEY']||env.WAFFO_WEBHOOK_PUBLIC_KEY});
 if(e.mode!==mode||e.storeId!==cfg.storeId)throw Error('Unexpected store or environment');
 return e;
}
// Event-level matching; a provider order lookup and full transactional fulfillment are still required before production.
export function matchesCompleted(event,order){
 const d=event.data||{},price=d.listPrice||{};
 return event.eventType==='order.completed'&&d.orderStatus==='completed'&&d.paymentStatus==='succeeded'&&typeof d.paymentId==='string'&&d.paymentId.length>0&&d.orderMerchantExternalId===order.id&&d.merchantProvidedBuyerIdentity===order.buyer_id&&d.orderMetadata?.sku===order.sku&&d.orderMetadata?.merchant_order_id===order.id&&typeof d.orderId==='string'&&d.orderId.length>0&&d.currency===order.currency&&cents(price.subtotal)===order.amount_cents&&cents(price.discountAmount||'0')===0&&cents(price.taxAmount)!==null&&cents(price.total)===order.amount_cents+cents(price.taxAmount)&&cents(d.chargedAmount)===cents(price.total);
}

export async function verifyProviderPayment(env,event,mode='test',order){
 const cfg=paymentConfig(env,mode,{settlement:true});if(!cfg||!order)return false;
 const client=edgeClient(cfg);
 const result=await client.graphql.query({query:'query ($id: String!) { onetimeOrder(id: $id) { id currency status testMode onetimeProduct { id } priceSnapshot { currency subtotal taxAmount total } payments { id status snapshotAmountDetails { currency subtotal taxAmount total } } } }',variables:{id:event.data.orderId}});
 const o=result.data?.onetimeOrder,p=o?.payments?.find(p=>p.id===event.data.paymentId),price=p?.snapshotAmountDetails;
 return !result.errors?.length&&o?.id===event.data.orderId&&o.currency===order.currency&&o.status==='completed'&&o.testMode===(mode==='test')&&o.onetimeProduct?.id===order.provider_product&&p?.status==='succeeded'&&price?.currency===order.currency&&cents(price.subtotal)===order.amount_cents&&cents(price.total)===cents(event.data.chargedAmount)&&cents(price.taxAmount)===cents(event.data.listPrice?.taxAmount);
}
export async function failedDeliveries(env,mode='test'){
 const cfg=paymentConfig(env,mode,{settlement:true});if(!cfg)return [];
 const client=edgeClient(cfg);
 const r=await client.graphql.query({query:'query ($storeId: String!) { webhookDeliveries(storeId: $storeId, limit: 20, filter: { status: { eq: "failed" } }) { id storeId eventType eventId payload status } }',variables:{storeId:cfg.storeId}});
 if(r.errors?.length||!Array.isArray(r.data?.webhookDeliveries))throw Error('Delivery lookup failed');
 return r.data.webhookDeliveries.filter(d=>d.storeId===cfg.storeId&&d.status==='failed').flatMap(d=>{try{const e=typeof d.payload==='string'?JSON.parse(d.payload):d.payload;return e?.mode===mode&&e.storeId===cfg.storeId&&e.eventType===d.eventType&&e.eventId===d.eventId?[e]:[]}catch{return []}});
}

// Read-only production catalog audit, independent of checkout enablement and SKU mapping.
export async function auditMerchantCatalog(env,mode='prod'){
 const test=mode==='test',prefix=test?'WAFFO_TEST_':'WAFFO_';
 const merchantId=env[prefix+'MERCHANT_ID'],privateKey=env[prefix+'PRIVATE_KEY'],storeId=env[prefix+'STORE_ID'];
 const fail=reason=>({ok:false,reason,matched:[],issues:[],mapping:null});
 if(env.APP_ENV!==mode)return fail('APP_ENV_MISMATCH');
 if(storeId!==APPROVED_STORE)return fail('WAFFO_STORE_ID_MISSING_OR_MISMATCH');
 if(!/^MER_[A-Za-z0-9]+$/.test(merchantId||''))return fail('WAFFO_MERCHANT_ID_MISSING_OR_INVALID');
 if(typeof privateKey!=='string'||!privateKey.trim())return fail('WAFFO_PRIVATE_KEY_MISSING');
 let reached=false,httpStatus=0;
 const transport=async(url,opts)=>{if(new URL(url).origin!=='https://api.waffo.ai')throw Error('Unexpected provider host');reached=true;const res=await fetch(url,{...opts,redirect:'manual',signal:AbortSignal.timeout(15000)});httpStatus=res.status;return res};
 let client;try{await importMerchantKey(privateKey);client=edgeClient({merchantId,privateKey,fetch:transport})}catch{return fail('SDK_KEY_INITIALIZATION_FAILED')}
 let result;try{result=await client.graphql.query({query:'query ($id: String!) { store(id: $id) { id onetimeProducts { id name status prices { currency priceInfo { amount } } } } }',variables:{id:APPROVED_STORE}})}catch{ return {...fail(!reached?'SDK_SIGNING_OR_VALIDATION_FAILED':httpStatus?'PROVIDER_RESPONSE_PARSE_FAILED':'PROVIDER_NETWORK_FAILED'),httpStatus}; }
 if(result.errors?.length)return {...fail('PROVIDER_GRAPHQL_REJECTED'),httpStatus};
 if(result.data?.store?.id!==APPROVED_STORE)return fail('PROVIDER_STORE_NOT_FOUND');
 try{return matchMerchantCatalog(result.data.store,test?['GIFT01','CAL01','BOOK01']:null)}catch{return fail('PROVIDER_CATALOG_FORMAT_INVALID')}
}
