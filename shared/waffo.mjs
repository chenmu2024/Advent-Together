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
export async function createSandboxCheckout(env,order,productId,origin){
 if(env.APP_ENV!=='test'||env.WAFFO_SANDBOX_ENABLED!=='true'||!env.WAFFO_TEST_MERCHANT_ID||!env.WAFFO_TEST_PRIVATE_KEY)throw Error('Sandbox disabled');
 const client=new WaffoPancake({merchantId:env.WAFFO_TEST_MERCHANT_ID,privateKey:env.WAFFO_TEST_PRIVATE_KEY,environment:'test'});
 const result=await client.checkout.authenticated.create(checkoutParams({order,productId,origin}));
 const u=new URL(result.checkoutUrl);if(u.protocol!=='https:'||u.hostname!=='pancake.waffo.ai')throw Error('Unexpected checkout host');
 return result;
}
export function parseSandboxWebhook(raw,signature,env){
 if(env.APP_ENV!=='test'||env.WAFFO_SANDBOX_ENABLED!=='true'||!signature)throw Error('Sandbox disabled');
 const e=verifyWebhook(raw,signature,{environment:'test'});
 if(e.mode!=='test'||e.storeId!==env.WAFFO_TEST_STORE_ID)throw Error('Unexpected store or environment');
 return e;
}
// Event-level matching; a provider order lookup and full transactional fulfillment are still required before production.
export function matchesCompleted(event,order){
 const d=event.data||{},price=d.listPrice||{};
 return event.eventType==='order.completed'&&d.orderStatus==='completed'&&d.paymentStatus==='succeeded'&&typeof d.paymentId==='string'&&d.paymentId.length>0&&d.orderMerchantExternalId===order.id&&d.merchantProvidedBuyerIdentity===order.buyer_id&&d.orderMetadata?.sku===order.sku&&d.currency===order.currency&&cents(price.subtotal)===order.amount_cents&&cents(price.discountAmount||'0')===0&&cents(price.taxAmount)!==null&&cents(price.total)===order.amount_cents+cents(price.taxAmount)&&cents(d.chargedAmount)===cents(price.total);
}
