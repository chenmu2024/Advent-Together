import {financialReport,reviewOrders} from './financial-report.mjs';
import {gifts} from './catalog.mjs';
import {reactionSchema} from './gift-reactions.mjs';
import {auditMerchantCatalog} from './waffo.mjs';
import {auditLiveReadiness} from './live-readiness.mjs';
import {reconcileFailedDeliveries} from './commerce.mjs';
const st=(db,s,...a)=>db.prepare(s).bind(...a);
async function authorized(request,env){
 if(typeof env.OPS_SECRET!=='string'||env.OPS_SECRET.length<32)return false;
 const value=request.headers.get('Authorization')||'';if(!value.startsWith('Bearer '))return false;
 const enc=new TextEncoder(),digest=async t=>new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(t)));
 const [a,b]=await Promise.all([digest(value.slice(7)),digest(env.OPS_SECRET)]);let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;
}
export async function metricsSchema(db){try{return !!(await st(db,"SELECT name FROM sqlite_master WHERE type='table' AND name='metric_events'").first())}catch{return false}}
const response=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex'}});
export async function operations({db,env,request,path}){
 if(!await authorized(request,env))return response({error:'Not found'},404);
 if(path==='ops/live-readiness'&&request.method==='GET')return response(await auditLiveReadiness(env));
 if(path==='ops/merchant-catalog'&&request.method==='GET'){try{
 const result=await auditMerchantCatalog(env);
 let configured={};try{configured=JSON.parse(env.WAFFO_PRODUCTS||'{}')||{}}catch{}
 const expected=result.mapping||{};
 const mappingConfigured=result.ok&&Object.keys(configured).length===Object.keys(expected).length&&Object.entries(expected).every(([k,v])=>configured[k]===v);
 let calendarExtrasSchema=false;try{if(db){const row=await db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE (type='table' AND name='calendar_extras') OR (type='index' AND name IN ('orders_calendar_gift_reservations','messages_calendar_sender_door'))").first();calendarExtrasSchema=Number(row?.n)===3;}}catch{}
 return response({...result,readiness:{mappingConfigured,calendarExtrasSchema,calendarExtrasEnabled:env.CALENDAR_EXTRAS_ENABLED==='true',salesEnabled:env.PAYMENTS_ENABLED==='true',liveAccepted:env.WAFFO_LIVE_ACCEPTED==='true'}});
 }catch{return response({ok:false,error:'Merchant catalog verification unavailable; check production key, store and environment.'},503)}}
 if(path==='ops/test-catalog'&&request.method==='GET'&&env.APP_ENV==='test'){try{return response(await auditMerchantCatalog(env,'test'))}catch{return response({ok:false,error:'Test catalog verification unavailable'},503)}}
 if(!db)return response({error:'Database unavailable'},503);
 const at=Date.now(),day=86400000;
 if(path==='ops/funnel'&&request.method==='GET'){
  // Created-cohort counts only; no visitor IDs, messages, IPs, or recovery codes.
  const since=at-7*day;
  const counts=await st(db,"SELECT (SELECT COUNT(*) FROM calendars WHERE created_at>=?) AS calendars_created,(SELECT COUNT(*) FROM messages WHERE created_at>=?) AS wishes_created,(SELECT COUNT(*) FROM orders WHERE environment=? AND created_at>=?) AS checkout_orders,(SELECT COUNT(*) FROM orders WHERE environment=? AND created_at>=? AND provider_session IS NOT NULL) AS provider_sessions,(SELECT COUNT(*) FROM orders WHERE environment=? AND created_at>=? AND payment_state IN ('paid','refunded','refund_review')) AS verified_paid,(SELECT COUNT(*) FROM orders WHERE environment=? AND created_at>=? AND fulfillment_state='fulfilled') AS historically_fulfilled,(SELECT COUNT(*) FROM orders WHERE environment=? AND created_at>=? AND payment_state='refunded') AS fully_refunded",since,since,env.APP_ENV||'prod', since,env.APP_ENV||'prod',since,env.APP_ENV||'prod',since,env.APP_ENV||'prod',since,env.APP_ENV||'prod',since).first();
  let optional={enabled:env.METRICS_ENABLED==='true',schemaAvailable:false,events:[]};
  try{const exists=await metricsSchema(db);optional.schemaAvailable=!!exists;if(exists&&optional.enabled){const r=await st(db,'SELECT event_type,source,COUNT(*) AS count FROM metric_events WHERE day>=? GROUP BY event_type,source',new Date(since).toISOString().slice(0,10)).all();optional.events=r.results;}}catch{optional.schemaAvailable=false}
  const orderRows=await st(db,"SELECT sku,COUNT(*) AS orders,SUM(CASE WHEN provider_session IS NOT NULL THEN 1 ELSE 0 END) AS sessions,SUM(CASE WHEN payment_state IN ('paid','refunded','refund_review') THEN 1 ELSE 0 END) AS verified_paid,SUM(CASE WHEN payment_state='paid' AND fulfillment_state='fulfilled' THEN 1 ELSE 0 END) AS currently_paid_delivered,SUM(CASE WHEN payment_state='refunded' THEN 1 ELSE 0 END) AS refunded FROM orders WHERE environment=? AND created_at>=? AND sku LIKE 'GIFT%' GROUP BY sku",env.APP_ENV||'prod',since).all();
  const giftStats=gifts.map(g=>{const o=orderRows.results.find(r=>r.sku===g.sku)||{};const n=event=>optional.events.find(r=>r.event_type===event&&r.source===g.sku)?.count||0;return {sku:g.sku,selected:optional.enabled&&optional.schemaAvailable?n('gift_selected'):null,previewed:optional.enabled&&optional.schemaAvailable?n('gift_previewed'):null,orders:Number(o.orders||0),sessions:Number(o.sessions||0),verifiedPaid:Number(o.verified_paid||0),currentlyPaidDelivered:Number(o.currently_paid_delivered||0),refunded:Number(o.refunded||0)}});
  return response({ok:true,windowDays:7,definition:'Creation cohorts; records, not unique people or causal conversion rates.',counts,optional,giftStats,measurementNote:'Optional opt-in events count selected or opened designs once per browser session, event, SKU and UTC date (including initial default selection). Event counts use UTC date buckets; order cohorts use rolling seven days. Order cohorts are independent, not unique-person conversion rates.'});
 }
 if(path==='ops/finance'&&request.method==='GET')return response({ok:true,...await financialReport(db,env.APP_ENV||'prod',at)});
 if(path==='ops/order-review'&&request.method==='GET')return response({ok:true,limit:100,orders:await reviewOrders(db,env.APP_ENV||'prod',at),note:'Read-only. Pending is not proof of charge or decline; verify in merchant records. Never automatically refund or grant access.'});
 if(path==='ops/gift-schema'&&request.method==='GET')return response({ok:true,reactionsAvailable:await reactionSchema(db)});
 if(path==='ops/status'&&request.method==='GET'){
  const totals=await st(db,"SELECT COUNT(*) AS orders,COALESCE(SUM(CASE WHEN payment_state='paid' AND fulfillment_state='fulfilled' THEN amount_cents ELSE 0 END),0) AS fulfilled_subtotal_cents,SUM(CASE WHEN payment_state='paid' AND fulfillment_state!='fulfilled' THEN 1 ELSE 0 END) AS unfulfilled,SUM(CASE WHEN payment_state='refund_review' OR (payment_state='paid' AND fulfillment_state='refund_required') THEN 1 ELSE 0 END) AS refunds_review,SUM(CASE WHEN payment_state='pending' AND created_at<? AND provider_session IS NOT NULL THEN 1 ELSE 0 END) AS stale_checkouts,SUM(CASE WHEN payment_state='pending' AND created_at<? AND provider_session IS NULL THEN 1 ELSE 0 END) AS stale_without_session FROM orders WHERE environment=?",at-3600000,at-3600000,env.APP_ENV||'prod').first();
  const stats=await st(db,"SELECT (SELECT COUNT(*) FROM calendars WHERE created_at>=?) AS calendars_24h,(SELECT COUNT(*) FROM messages WHERE created_at>=?) AS messages_24h,(SELECT COUNT(*) FROM reports WHERE state='open') AS open_reports",at-day,at-day).first();
  const blocked=Number(totals.unfulfilled||0)+Number(totals.refunds_review||0),unresolved=Number(totals.stale_checkouts||0)+Number(totals.stale_without_session||0);
  return response({ok:true,needsReview:blocked>0||unresolved>0||Number(stats.open_reports||0)>0,review:{confirmedPaymentOrRefundIssue:blocked>0,unverifiedAgedCheckout:unresolved>0,openReport:Number(stats.open_reports||0)>0,agedCheckoutMeaning:'Pending checkout older than one hour, with or without a stored session, is not proof of charge or decline. Verify merchant records.'},orders:totals,activity:stats,capacity:{actualAccountQuotaAvailable:false,manualFlags:{newOrdersPaused:env.PAUSE_NEW_ORDERS==='true',newCalendarsPaused:env.PAUSE_NEW_CALENDARS==='true',newMessagesPaused:env.PAUSE_NEW_MESSAGES==='true'},note:'Check account-wide Cloudflare analytics; local counts cannot establish remaining shared quota.'}});
 }
 if(path==='ops/reconcile'&&request.method==='POST'){
  try{const result=await reconcileFailedDeliveries({db,env});return response({ok:true,...result})}catch{return response({ok:false,error:'Provider reconciliation unavailable'},503)}
 }
 if(path==='ops/cleanup'&&request.method==='POST'){
  // Bounded batches; never delete accounting records, paid balances, or unresolved order targets.
  const batch=await db.batch([
    st(db,"DELETE FROM sessions WHERE hash IN (SELECT hash FROM sessions WHERE expires_at<=? LIMIT 250)",at),
    st(db,"DELETE FROM rate_limits WHERE (subject,bucket,action) IN (SELECT subject,bucket,action FROM rate_limits WHERE bucket<? LIMIT 250)",Math.floor((at-day*7)/3600000)),
    st(db,"UPDATE messages SET body='[expired]',sender_name='[expired]',deleted_at=? WHERE id IN (SELECT m.id FROM messages m JOIN calendars c ON c.id=m.calendar_id WHERE c.expires_at<=? AND m.deleted_at IS NULL LIMIT 250)",at,at),
    st(db,"UPDATE orders SET target_json='{}' WHERE id IN (SELECT o.id FROM orders o JOIN calendars c ON c.id=o.calendar_id WHERE (c.expires_at<=? OR c.deleted_at IS NOT NULL) AND o.target_json!='{}' AND (o.fulfillment_state='fulfilled' OR o.payment_state='refunded') LIMIT 250)",at)
  ]);
  await db.batch([
   st(db,"UPDATE calendars SET name='[expired]' WHERE id IN (SELECT id FROM calendars WHERE expires_at<=? AND deleted_at IS NULL AND name!='[expired]' LIMIT 250)",at),
   st(db,"UPDATE messages SET sender_name='[deleted]' WHERE id IN (SELECT id FROM messages WHERE deleted_at IS NOT NULL AND sender_name NOT IN ('[deleted]','[expired]') LIMIT 250)")
  ]);
  if(env.CALENDAR_EXTRAS_ENABLED==='true')await st(db,'DELETE FROM calendar_extras WHERE calendar_id IN (SELECT e.calendar_id FROM calendar_extras e JOIN calendars c ON c.id=e.calendar_id WHERE c.expires_at<=? OR c.deleted_at IS NOT NULL LIMIT 250)',at).run();
  if(await reactionSchema(db))await st(db,'DELETE FROM gift_reactions WHERE message_id IN (SELECT r.message_id FROM gift_reactions r JOIN messages m ON m.id=r.message_id JOIN calendars c ON c.id=m.calendar_id WHERE m.deleted_at IS NOT NULL OR c.deleted_at IS NOT NULL OR c.expires_at<=? LIMIT 250)',at).run();
  if(await metricsSchema(db))await st(db,'DELETE FROM metric_events WHERE (event_type,event_key) IN (SELECT event_type,event_key FROM metric_events WHERE day<? LIMIT 250)',new Date(at-90*day).toISOString().slice(0,10)).run();
  return response({ok:true,changes:batch.map(x=>Number(x?.meta?.changes||0))});
 }
 return response({error:'Not found'},404);
}
export const metricTypes=new Set(['share_clicked','invite_visited','gift_previewed','gift_selected','referred_calendar_created','door_opened']);
export async function recordMetric(db,env,b,hash){
 if(env.METRICS_ENABLED!=='true'||!metricTypes.has(b.event)||typeof b.key!=='string'||!/^[a-f0-9]{48}$/.test(b.key))return false;
 if(!await metricsSchema(db))return false;
 const isGift=gifts.some(g=>g.sku===b.source),giftEvent=['gift_selected','gift_previewed'].includes(b.event);if(b.event==='gift_selected'&&!isGift)return false;
 const day=new Date().toISOString().slice(0,10),source=giftEvent&&isGift?b.source:['invite','direct','story','qr'].includes(b.source)?b.source:'direct';
 await st(db,'INSERT OR IGNORE INTO metric_events(event_key,event_type,day,source) VALUES(?,?,?,?)',await hash(b.key+':'+day+':'+source),b.event,day,source).run();return true;
}
