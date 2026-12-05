// Test branch only. Does not approve tickets, forge events, or change local payment state.
import {TEST_ORIGIN,testDbVerified} from './test-environment.mjs';
import {paymentConfig,cents} from './waffo.mjs';
import {edgeClient} from './waffo-edge.mjs';
export async function qaRefund({db,env,request,clientFactory=edgeClient,transport=fetch}){
 if(env.APP_ENV!=='test'||new URL(request.url).origin!==TEST_ORIGIN||!await testDbVerified(db))return {ok:false,error:'Test isolation required'};
 const cfg=paymentConfig(env,'test',{settlement:true});if(!cfg)return {ok:false,error:'Test merchant unavailable'};
 // Restrict to previously created, specifically named QA fixtures, not any customer order.
 const order=await db.prepare("SELECT o.* FROM orders o JOIN calendars c ON c.id=o.calendar_id WHERE o.environment='test' AND o.sku='CAL01' AND c.name='QA sandbox paid delivery' AND o.buyer_id=c.owner_id AND o.payment_state IN ('paid','refunded','refund_review') AND o.fulfillment_state='fulfilled' AND o.provider_order IS NOT NULL AND o.provider_payment IS NOT NULL ORDER BY o.created_at DESC LIMIT 1").first();
 if(!order)return {ok:false,error:'No previously paid QA theme fixture'};
 const local=await db.prepare("SELECT c.theme,(SELECT COUNT(*) FROM entitlements e WHERE e.order_id=? AND e.revoked_at IS NULL) active FROM calendars c WHERE c.id=?").bind(order.id,order.calendar_id).first();
 const summary={sku:order.sku,order:order.id.slice(0,8)+'…',paymentState:order.payment_state,fulfillmentState:order.fulfillment_state,theme:local?.theme,activeEntitlements:Number(local?.active||0)};
 if(order.payment_state==='refunded')return {ok:true,stage:'refund_confirmed',...summary};
 if(order.payment_state!=='paid'||order.provider_product!==cfg.mapping.CAL01||order.currency!=='USD'||order.amount_cents!==699||!Number.isSafeInteger(order.charged_cents)||order.charged_cents<=0||!/^PAY_[A-Za-z0-9]+$/.test(order.provider_payment))return {ok:false,error:'QA order not eligible',...summary};
 const client=clientFactory(cfg);
 const verified=await client.graphql.query({query:'query($id: String!) { onetimeOrder(id:$id) { id testMode status currency onetimeProduct { id } payments { id status snapshotAmountDetails { currency subtotal total } } } }',variables:{id:order.provider_order}});
 const o=verified.data?.onetimeOrder,p=o?.payments?.find(p=>p.id===order.provider_payment);
 if(verified.errors?.length||o?.id!==order.provider_order||o.testMode!==true||o.status!=='completed'||o.currency!=='USD'||o.onetimeProduct?.id!==cfg.mapping.CAL01||p?.status!=='succeeded'||p.snapshotAmountDetails?.currency!=='USD'||cents(p.snapshotAmountDetails?.subtotal)!==699||cents(p.snapshotAmountDetails?.total)!==order.charged_cents)return {ok:false,error:'Provider sandbox payment could not be verified',...summary};
 const issued=await client.auth.issueSessionToken({productId:order.provider_product,buyerIdentity:order.buyer_id});
 if(typeof issued.token!=='string'||!issued.token)return {ok:false,error:'Scoped QA customer token unavailable',...summary};
 const ref='qa-refund-'+order.id;
 const r=await transport('https://api.waffo.ai/v1/actions/refund-ticket/create-ticket',{method:'POST',headers:{Authorization:'Bearer '+issued.token,'X-Environment':'test','Content-Type':'application/json','X-Idempotency-Key':ref},body:JSON.stringify({paymentId:order.provider_payment,reason:'Authorized sandbox QA refund',requestedAmount:{amount:(order.charged_cents/100).toFixed(2),currency:'USD'},refundTicketMerchantExternalId:ref}),redirect:'error',signal:AbortSignal.timeout(20000)});
 const data=await r.json();
 const t=data.data?.ticket;
 if(!r.ok||data.errors?.length||!t?.id)return {ok:false,stage:'ticket_rejected',httpStatus:r.status,errors:(data.errors||[]).map(x=>String(x.message||'').replace(/[A-Za-z0-9_-]{24,}/g,'[redacted]').slice(0,160)),...summary};
 return {ok:true,stage:'ticket_accepted',ticketStatus:t.status,ticketId:t.id,...summary};
}
