// Provider adapter: tested interface is intentionally separate from the live API.
// Never enable a real checkout before merchant, SKU, signed event and fulfillment acceptance.
import {WaffoPancake,verifyWebhook} from '@waffo/pancake-ts';
import {products} from './catalog.mjs';
export function cents(value){if(typeof value!=='string'||!/^\d{1,9}(\.\d{1,2})?$/.test(value))return null;const [a,b='']=value.split('.');return Number(a)*100+Number(b.padEnd(2,'0'))}
export function checkoutParams({order,productId,origin}){
 const p=products.find(x=>x.sku===order.sku&&!x.disabled);
 if(!p||p.cents!==order.amount_cents||order.currency!=='USD'||!/^PROD_[A-Za-z0-9]+$/.test(productId))throw Error('Invalid approved product mapping');
 return {productId,currency:'USD',buyerIdentity:order.buyer_id,priceSnapshot:{amount:(p.cents/100).toFixed(2),taxCategory:'digital_goods'},orderMerchantExternalId:order.id,metadata:{sku:p.sku,merchant_order_id:order.id},successUrl:new URL('/checkout/result',origin).href,allowPromotionCodes:false,expiresInSeconds:900};
}
export function paymentConfig(env,mode='test'){
 const test=mode==='test';if(!test&&mode!=='prod')return null;
 if(test?(env.APP_ENV!=='test'||env.WAFFO_SANDBOX_ENABLED!=='true'):(env.APP_ENV!=='prod'||env.PAYMENTS_ENABLED!=='true'||env.WAFFO_LIVE_ACCEPTED!=='true'||!env.OPS_SECRET||!env.SUPPORT_EMAIL))return null;
 const prefix=test?'WAFFO_TEST_':'WAFFO_';const merchantId=env[prefix+'MERCHANT_ID'],privateKey=env[prefix+'PRIVATE_KEY'],storeId=env[prefix+'STORE_ID'];let mapping;try{mapping=JSON.parse(env[prefix+'PRODUCTS']||'null')}catch{return null}if(!merchantId||!privateKey||!storeId||!mapping||typeof mapping!=='object'||Array.isArray(mapping))return null;
 if(!test&&products.filter(p=>!p.disabled).some(p=>typeof mapping[p.sku]!=='string'))return null;
 return {merchantId,privateKey,storeId,mapping,mode};
}
export async function createProviderCheckout(env,order,productId,origin,mode='test'){
 const cfg=paymentConfig(env,mode);if(!cfg)throw Error('Payments disabled');
 const client=new WaffoPancake({merchantId:cfg.merchantId,privateKey:cfg.privateKey,environment:mode});
 const product=await client.graphql.query({query:'query ($id: String!) { store(id: $id) { id onetimeProducts { id name status prices { currency priceInfo { amount } } } } }',variables:{id:cfg.storeId}});
 const store=product.data?.store;
 const mapped=store?.onetimeProducts?.find(p=>p.id===productId);
 if(product.errors?.length||store?.id!==cfg.storeId||!mapped||mapped.status!=='active'||!mapped.prices?.some(p=>p.currency==='USD'&&cents(p.priceInfo?.amount)===order.amount_cents))throw Error('Product not verified in test store');
 const result=await client.checkout.authenticated.create(checkoutParams({order,productId,origin}),{idempotencyKey:order.id});
 const u=new URL(result.checkoutUrl);if(u.protocol!=='https:'||u.hostname!=='pancake.waffo.ai')throw Error('Unexpected checkout host');
 return result;
}
export function parseProviderWebhook(raw,signature,env,mode='test'){
 const cfg=paymentConfig(env,mode);if(!cfg||!signature)throw Error('Payments disabled');
 const e=verifyWebhook(raw,signature,{environment:mode});
 if(e.mode!==mode||e.storeId!==cfg.storeId)throw Error('Unexpected store or environment');
 return e;
}
// Event-level matching; a provider order lookup and full transactional fulfillment are still required before production.
export function matchesCompleted(event,order){
 const d=event.data||{},price=d.listPrice||{};
 return event.eventType==='order.completed'&&d.orderStatus==='completed'&&d.paymentStatus==='succeeded'&&typeof d.paymentId==='string'&&d.paymentId.length>0&&d.orderMerchantExternalId===order.id&&d.merchantProvidedBuyerIdentity===order.buyer_id&&d.orderMetadata?.sku===order.sku&&d.orderMetadata?.merchant_order_id===order.id&&typeof d.orderId==='string'&&d.orderId.length>0&&d.currency===order.currency&&cents(price.subtotal)===order.amount_cents&&cents(price.discountAmount||'0')===0&&cents(price.taxAmount)!==null&&cents(price.total)===order.amount_cents+cents(price.taxAmount)&&cents(d.chargedAmount)===cents(price.total);
}

export async function verifyProviderPayment(env,event,mode='test'){
 const cfg=paymentConfig(env,mode);if(!cfg)return false;
 const client=new WaffoPancake({merchantId:cfg.merchantId,privateKey:cfg.privateKey,environment:mode});
 const result=await client.graphql.query({query:'query ($ref: String!) { payments(filter: { orderMerchantExternalId: { eq: $ref } }) { id orderId status orderMerchantExternalId } }',variables:{ref:event.data.orderMerchantExternalId}});
 if(result.errors?.length)return false;
 return Array.isArray(result.data?.payments)&&result.data.payments.some(p=>p.id===event.data.paymentId&&p.orderId===event.data.orderId&&p.status==='succeeded'&&p.orderMerchantExternalId===event.data.orderMerchantExternalId);
}
