// Read-only sandbox diagnostic. No payment mutation, refund submission or credential disclosure.
import {TEST_ORIGIN,testDbVerified} from './test-environment.mjs';
import {paymentConfig,cents} from './waffo.mjs';
import {edgeClient} from './waffo-edge.mjs';
export async function qaRefund({db,env,request,clientFactory=edgeClient}){
 let stage='isolation';
 const fail=(error,extra={})=>({ok:false,stage,error,...extra});
 try{
  if(request.method!=='GET'||env.APP_ENV!=='test'||new URL(request.url).origin!==TEST_ORIGIN||!await testDbVerified(db))return fail('Test isolation required');
  stage='configuration';
  const cfg=paymentConfig(env,'test',{settlement:true});if(!cfg)return fail('Test merchant unavailable');
  const gift=new URL(request.url).searchParams.get('sku')==='GIFT01';
  if(gift){
   stage='gift_refund';
   const rows=await db.prepare("SELECT o.id,o.payment_state,o.fulfillment_state,o.charged_cents,(SELECT COUNT(*) FROM entitlements e WHERE e.order_id=o.id AND e.revoked_at IS NULL) active,(SELECT COALESCE(SUM(r.amount_cents),0) FROM refunds r WHERE r.order_id=o.id AND r.state='succeeded') refunded,(SELECT m.wrapping FROM messages m WHERE m.id=o.id) wrapping,(SELECT COUNT(*) FROM messages m WHERE m.id=o.id) message_count FROM orders o JOIN calendars c ON c.id=o.calendar_id WHERE o.environment='test' AND o.sku='GIFT01' AND o.amount_cents=199 AND c.name='QA Test' ORDER BY o.created_at DESC LIMIT 10").bind().all();
   const records=rows.results.map(o=>({order:o.id.slice(0,8)+'…',paymentState:o.payment_state,fulfillmentState:o.fulfillment_state,chargedCents:o.charged_cents,refundedCents:o.refunded,activeEntitlements:o.active,wrapping:o.wrapping,messageCount:o.message_count}));
   const refunded=records.some(o=>o.paymentState==='refunded'&&o.refundedCents>0&&o.refundedCents===o.chargedCents&&o.activeEntitlements===0&&o.wrapping==='classic'&&o.messageCount===1);
   const unpaid=records.some(o=>o.paymentState==='pending'&&o.fulfillmentState==='pending'&&o.activeEntitlements===0&&o.messageCount===0);
   return {ok:true,stage:'gift_refund_diagnostic',refundConfirmed:refunded,unpaidNoDelivery:unpaid,records};
  }
  stage='local_order';
  const order=await db.prepare("SELECT o.* FROM orders o JOIN calendars c ON c.id=o.calendar_id WHERE o.environment='test' AND o.sku='CAL01' AND c.name='QA sandbox paid delivery' AND o.buyer_id=c.owner_id AND o.payment_state IN ('paid','refunded','refund_review') AND o.fulfillment_state='fulfilled' AND o.provider_order IS NOT NULL AND o.provider_payment IS NOT NULL ORDER BY o.created_at DESC LIMIT 1").bind().first();
  if(!order)return fail('No previously paid QA theme fixture');
  stage='local_entitlement';
  const local=await db.prepare("SELECT c.theme,(SELECT COUNT(*) FROM entitlements e WHERE e.order_id=? AND e.revoked_at IS NULL) active FROM calendars c WHERE c.id=?").bind(order.id,order.calendar_id).first();
  const summary={sku:order.sku,order:order.id.slice(0,8)+'…',paymentState:order.payment_state,fulfillmentState:order.fulfillment_state,theme:local?.theme,activeEntitlements:Number(local?.active||0)};
  if(order.payment_state==='refunded')return {ok:true,stage:'refund_confirmed',...summary};
  if(order.provider_product!==cfg.mapping.CAL01||order.currency!=='USD'||order.amount_cents!==699||!Number.isSafeInteger(order.charged_cents)||order.charged_cents<=0)return fail('QA order not eligible',summary);
  stage='provider_lookup';
  const client=clientFactory(cfg);
  const verified=await client.graphql.query({query:'query($id: String!) { onetimeOrder(id:$id) { id testMode status currency onetimeProduct { id } payments { id status snapshotAmountDetails { currency subtotal total } } } }',variables:{id:order.provider_order}});
  const o=verified.data?.onetimeOrder,p=o?.payments?.find(p=>p.id===order.provider_payment);
  if(verified.errors?.length||o?.id!==order.provider_order||o.testMode!==true||o.currency!=='USD'||o.onetimeProduct?.id!==cfg.mapping.CAL01||!p||p.snapshotAmountDetails?.currency!=='USD'||cents(p.snapshotAmountDetails?.subtotal)!==699||cents(p.snapshotAmountDetails?.total)!==order.charged_cents)return fail('Provider sandbox order not verified',summary);
  return {ok:true,stage:'provider_order_verified',providerOrderState:o.status,providerPaymentState:p.status,...summary,refundConfirmed:false};
 }catch{return fail('Diagnostic step failed')}
}
