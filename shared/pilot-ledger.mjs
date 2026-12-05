import {createHash} from 'node:crypto';
// Read-only, bounded acceptance evidence. Do not return calendar IDs, customer IDs or message bodies.
export async function pilotLedger(db,env){
 const hash=env.WAFFO_LIVE_PILOT_HASH;
 if(env.APP_ENV!=='prod'||!/^[a-f0-9]{64}$/.test(hash||''))return {ok:false,reason:'NO_PILOT_CONFIG'};
 const {results}=await db.prepare("SELECT o.id,o.calendar_id,o.payment_state,o.fulfillment_state,o.charged_cents,o.provider_order,o.provider_payment,(SELECT COUNT(*) FROM entitlements e WHERE e.order_id=o.id AND e.revoked_at IS NULL) active,(SELECT COALESCE(SUM(r.amount_cents),0) FROM refunds r WHERE r.order_id=o.id AND r.state='succeeded') refunded,(SELECT m.wrapping FROM messages m WHERE m.id=o.id AND m.calendar_id=o.calendar_id) wrapping,(SELECT COUNT(*) FROM messages m WHERE m.id=o.id AND m.calendar_id=o.calendar_id) message_count FROM orders o WHERE o.environment='prod' AND o.sku='GIFT01' AND o.amount_cents=199 ORDER BY o.created_at DESC LIMIT 100").bind().all();
 const records=results.filter(o=>createHash('sha256').update(o.calendar_id).digest('hex')===hash).map(o=>({order:o.id.slice(0,8)+'…',paymentState:o.payment_state,fulfillmentState:o.fulfillment_state,chargedCents:o.charged_cents,refundedCents:o.refunded,activeEntitlements:o.active,wrapping:o.wrapping,messageCount:o.message_count,providerReferenceRecorded:!!o.provider_order&&!!o.provider_payment}));
 const delivered=records.some(o=>o.providerReferenceRecorded&&o.chargedCents>=199&&o.paymentState==='paid'&&o.fulfillmentState==='fulfilled'&&o.activeEntitlements===1&&o.wrapping==='GIFT01'&&o.messageCount===1);
 const refunded=records.some(o=>o.providerReferenceRecorded&&o.chargedCents>=199&&o.paymentState==='refunded'&&o.fulfillmentState==='fulfilled'&&o.refundedCents===o.chargedCents&&o.activeEntitlements===0&&o.wrapping==='classic'&&o.messageCount===1);
 return {ok:true,delivered,refunded,records};
}
