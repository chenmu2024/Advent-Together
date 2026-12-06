// Authoritative recorded amounts; merchant fees/settlement are NOT inferred.
const st=(db,s,...a)=>db.prepare(s).bind(...a);
export async function financialReport(db,mode='prod',at=Date.now()){
 const since=at-30*86400000;
 const r=await st(db,`SELECT COUNT(*) AS verified_orders,COALESCE(SUM(amount_cents),0) AS listed_subtotal_cents,COALESCE(SUM(charged_cents),0) AS collected_cents,COALESCE(SUM(CASE WHEN charged_cents IS NULL THEN 1 ELSE 0 END),0) AS missing_charged_amounts FROM orders WHERE environment=? AND created_at>=? AND payment_state IN ('paid','refunded','refund_review')`,mode,since).first();
 const f=await st(db,"SELECT COALESCE(SUM(r.amount_cents),0) AS refunded_cents FROM refunds r JOIN orders o ON o.id=r.order_id WHERE o.environment=? AND o.created_at>=? AND r.state='succeeded'",mode,since).first();
 const complete=Number(r.missing_charged_amounts)===0;
 return {windowDays:30,scope:'Order creation cohort, not settlement date or payout balance. Collected amounts may include tax.',currency:'USD',verifiedOrders:Number(r.verified_orders),listedSubtotalCents:Number(r.listed_subtotal_cents),collectedCents:complete?Number(r.collected_cents):null,refundedCents:Number(f.refunded_cents),collectedLessRefundsCents:complete?Number(r.collected_cents)-Number(f.refunded_cents):null,actualProcessorFeesCents:null,actualDisputeFeesCents:null,actualPayoutFxCents:null,actualTaxCents:null,actualNetIncomeCents:null,settlementEvidenceRequired:true};
}
export async function reviewOrders(db,mode='prod',at=Date.now()){
 const rows=await st(db,`SELECT id,sku,created_at,payment_state,fulfillment_state,provider_session IS NOT NULL AS session_recorded,provider_payment IS NOT NULL AS payment_recorded FROM orders WHERE environment=? AND (payment_state='refund_review' OR fulfillment_state='refund_required' OR (payment_state='paid' AND fulfillment_state!='fulfilled') OR (payment_state='pending' AND created_at<=?)) ORDER BY CASE WHEN payment_state='refund_review' OR fulfillment_state='refund_required' OR payment_state='paid' THEN 0 ELSE 1 END,created_at LIMIT 100`,mode,at-3600000).all();
 return rows.results.map(({id,sku,created_at,payment_state,fulfillment_state,session_recorded,payment_recorded})=>({id,sku,createdAt:created_at,paymentState:payment_state,fulfillmentState:fulfillment_state,sessionRecorded:!!session_recorded,paymentRecorded:!!payment_recorded,action:payment_state==='pending'?'verify_merchant_order_before_any_change':payment_state==='refund_review'?'verify_refund_and_dispute_records':'verify_delivery_or_refund_with_merchant'}));
}
