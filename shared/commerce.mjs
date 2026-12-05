import {createProviderCheckout,parseProviderWebhook,matchesCompleted,verifyProviderPayment,cents,paymentConfig} from './waffo.mjs';
import {products,gifts,upgrades} from './catalog.mjs';
const st=(db,s,...args)=>db.prepare(s).bind(...args);
export function sandboxReady(env){return !!paymentConfig(env,'test')}
export function liveReady(env){return !!paymentConfig(env,'prod')}
export function paymentMode(env){return sandboxReady(env)?'test':liveReady(env)?'prod':null}
const giftSkus=new Set(gifts.map(x=>x.sku));
const themeMap={CAL01:'gold',CAL02:'crystal',CAL03:'village',CAL04:'royal'};
const themeSku=Object.fromEntries(Object.entries(themeMap).map(([k,v])=>[v,k]));
function conflicts(sku,existing){
 if(existing.has(sku))return true;
 if(sku==='BOOK01'&&(existing.has('PASS01')||existing.has('CAL04')))return true;
 if(['CAL01','CAL02','CAL03'].includes(sku)&&existing.has('PASS01'))return true;
 return false;
}
export async function ownedSkus(db,calendarId){
 const r=await st(db,'SELECT sku FROM entitlements WHERE calendar_id=? AND revoked_at IS NULL',calendarId).all();return new Set(r.results.map(x=>x.sku));
}
export function permittedTheme(theme,skus){return !!themeSku[theme]&&(skus.has(themeSku[theme])||(theme!=='royal'&&skus.has('PASS01')))}
export async function startCheckout({db,env,guest,calendar,body,origin,token,hash,provider=createProviderCheckout}){
 const mode=paymentMode(env),cfg=mode&&paymentConfig(env,mode);if(!cfg)throw Error('Payments are not configured');
 if(env.PAUSE_NEW_ORDERS==='true')throw Error('New orders are temporarily paused');
 const product=products.find(x=>x.sku===body.sku&&!x.disabled);if(!product)throw Error('Unknown product');
 const isGift=giftSkus.has(product.sku);
 if(!isGift&&['PASS01','BOOK01'].includes(product.sku)&&calendar.owner_id!==guest)throw Error('Only the calendar owner may buy this upgrade');
 const current=await ownedSkus(db,calendar.id);if(!isGift&&conflicts(product.sku,current))throw Error('This calendar already owns the selected product');
 const key=typeof body.requestKey==='string'&&/^[a-f0-9]{48}$/.test(body.requestKey)?body.requestKey:null;if(!key)throw Error('Missing checkout request key');
 let target={};
 if(isGift){
  if(calendar.owner_id===guest)throw Error('Use a separate guest identity to send a gift to this calendar');
  const door=typeof body.door==='number'?body.door:NaN,message=typeof body.body==='string'?body.body.trim():'';
  if(!Number.isInteger(door)||door<-1||door>=calendar.days||!message||message.length>500)throw Error('Choose a door and a message');
  target={door,body:message,sender:body.anonymous===true?'Anonymous':String(body.sender||'A friend').trim().slice(0,60)||'A friend',paper:['ivory','rose','blue','green'].includes(body.paper)?body.paper:'ivory',sticker:['star','heart','snow','tree'].includes(body.sticker)?body.sticker:'star'};
 }
 const productId=cfg.mapping[product.sku];if(typeof productId!=='string')throw Error('Product is not configured in the test store');
 const recovery=token(),orderId=token();
 const args=[orderId,guest,calendar.id,product.sku,product.cents,JSON.stringify(target),Date.now(),key,productId,await hash(recovery),mode];
 const insert='INSERT OR IGNORE INTO orders(id,buyer_id,calendar_id,sku,amount_cents,target_json,created_at,request_key,provider_product,recovery_hash,environment) SELECT ?,?,?,?,?,?,?,?,?,?,?';
 if(isGift){
  const door=target.door,limit=door===-1?30:calendar.multi?30:1,cutoff=Date.now()-20*60000;
  await st(db,insert+" WHERE EXISTS(SELECT 1 FROM calendars WHERE id=? AND deleted_at IS NULL AND expires_at>?) AND (SELECT COUNT(*) FROM messages WHERE calendar_id=? AND door=? AND deleted_at IS NULL)+(SELECT COUNT(*) FROM orders WHERE calendar_id=? AND sku LIKE 'GIFT%' AND payment_state='pending' AND created_at>? AND json_extract(target_json,'$.door')=?)<? AND NOT EXISTS(SELECT 1 FROM messages WHERE calendar_id=? AND door=? AND sender_id=? AND deleted_at IS NULL) AND NOT EXISTS(SELECT 1 FROM orders WHERE calendar_id=? AND buyer_id=? AND sku LIKE 'GIFT%' AND payment_state='pending' AND created_at>? AND json_extract(target_json,'$.door')=?)",...args,calendar.id,Date.now(),calendar.id,door,calendar.id,cutoff,door,limit,calendar.id,door,guest,calendar.id,guest,cutoff,door).run();
 }else await st(db,insert,...args).run();
 const order=await st(db,'SELECT * FROM orders WHERE buyer_id=? AND request_key=?',guest,key).first();
 if(!order||order.calendar_id!==calendar.id||order.sku!==product.sku||order.target_json!==JSON.stringify(target)||order.payment_state!=='pending'||order.provider_product!==productId||order.environment!==mode)throw Error('Existing checkout request has a different target or is not pending');
 const checkout=await provider(env,order,productId,origin,mode);
 await st(db,'UPDATE orders SET provider_session=? WHERE id=? AND payment_state=\'pending\'',checkout.sessionId,order.id).run();
 return {id:order.id,checkoutUrl:checkout.checkoutUrl,recovery:order.id===orderId?recovery:undefined,sandbox:mode==='test'};
}
export async function handlePaymentWebhook({db,env,request,mode,parse=parseProviderWebhook,verify=verifyProviderPayment}){
 if(!paymentConfig(env,mode))return new Response('Disabled',{status:503});
 const raw=await request.text();if(raw.length>100000)return new Response('Too large',{status:413});
 let event;try{event=parse(raw,request.headers.get('x-waffo-signature'),env,mode)}catch{return new Response('Invalid signature or environment',{status:400})}
 if(!['order.completed','refund.succeeded'].includes(event.eventType))return new Response('Ignored',{status:200});
 const data=event.data||{},id=data.orderMerchantExternalId;
 if(typeof id!=='string'||!/^[a-f0-9]{48}$/.test(id))return new Response('Unknown order',{status:400});
 const order=await st(db,"SELECT * FROM orders WHERE id=? AND environment=?",id,mode).first();
 if(!order)return new Response('Unknown order',{status:404});
 if(typeof event.eventId!=='string'||!event.eventId)return new Response('Missing event identity',{status:400});
 const eventKey=mode+':'+event.eventType+':'+event.eventId;
 if(await st(db,'SELECT id FROM webhook_events WHERE id=?',eventKey).first())return new Response('Already handled',{status:200});
 if(event.eventType==='refund.succeeded'){
  if(data.orderId!==order.provider_order||data.refundStatus!=='succeeded'||data.currency!=='USD'||cents(data.refundedAmount)===null)return new Response('Refund requires review',{status:409});
  const refunded=cents(data.refundedAmount),at=Date.now();if(!order.charged_cents||refunded<=0||refunded>order.charged_cents)return new Response('Refund requires review',{status:409});
  const full=refunded===order.charged_cents;
  const steps=[st(db,'INSERT OR IGNORE INTO refunds(id,order_id,amount_cents,state) VALUES(?,?,?,?)',eventKey,id,refunded,full?'succeeded':'review'),st(db,'UPDATE orders SET payment_state=? WHERE id=?',full?'refunded':'refund_review',id)];
  if(full){steps.push(st(db,'UPDATE entitlements SET revoked_at=? WHERE order_id=? AND revoked_at IS NULL',at,id));steps.push(st(db,"UPDATE messages SET wrapping='classic' WHERE id=? AND calendar_id=?",id,order.calendar_id));steps.push(st(db,"UPDATE calendars SET theme='classic' WHERE id=? AND theme=? AND NOT EXISTS (SELECT 1 FROM entitlements WHERE calendar_id=? AND sku=? AND revoked_at IS NULL)",order.calendar_id,themeMap[order.sku]||'__none__',order.calendar_id,order.sku))}
  steps.push(st(db,'INSERT OR IGNORE INTO webhook_events VALUES(?,?,?,?)',eventKey,mode,at,'handled'));
  await db.batch(steps);return new Response('OK');
 }
 if(!matchesCompleted(event,order)||!(await verify(env,event,mode)))return new Response('Payment not verified',{status:409});
 const at=Date.now(),target=JSON.parse(order.target_json),isGift=giftSkus.has(order.sku);
 if(order.provider_payment&&order.provider_payment!==data.paymentId)return new Response('Unexpected second payment',{status:409});
 const steps=[st(db,"UPDATE orders SET payment_state='paid',provider_payment=?,provider_order=?,charged_cents=? WHERE id=? AND payment_state='pending'",data.paymentId,data.orderId,cents(data.chargedAmount),id)];
 const eligible="EXISTS(SELECT 1 FROM orders o JOIN calendars c ON c.id=o.calendar_id WHERE o.id=? AND o.payment_state='paid' AND o.fulfillment_state='pending' AND c.deleted_at IS NULL AND c.expires_at>?)";
 if(isGift){
  steps.push(st(db,"INSERT OR IGNORE INTO messages(id,calendar_id,sender_id,door,sender_name,body,wrapping,paper,sticker,created_at) SELECT ?,?,?,?,?,?,?,?,?,? WHERE "+eligible+" AND (SELECT COUNT(*) FROM messages WHERE calendar_id=? AND door=? AND deleted_at IS NULL)<CASE WHEN ?=-1 OR (SELECT multi FROM calendars WHERE id=?)=1 THEN 30 ELSE 1 END AND NOT EXISTS(SELECT 1 FROM messages WHERE calendar_id=? AND sender_id=? AND door=? AND deleted_at IS NULL)",id,order.calendar_id,order.buyer_id,target.door,target.sender,target.body,order.sku,target.paper,target.sticker,at,id,at,order.calendar_id,target.door,target.door,order.calendar_id,order.calendar_id,order.buyer_id,target.door));
  steps.push(st(db,"INSERT OR IGNORE INTO entitlements(id,order_id,calendar_id,sku) SELECT ?,?,?,? WHERE "+eligible+" AND EXISTS(SELECT 1 FROM messages WHERE id=? AND wrapping=?)",id,id,order.calendar_id,order.sku,id,at,id,order.sku));
 }else{
  const prevent=order.sku==='BOOK01'?['BOOK01','PASS01','CAL04']:['CAL01','CAL02','CAL03'].includes(order.sku)?[order.sku,'PASS01']:[order.sku];
  const sql="INSERT OR IGNORE INTO entitlements(id,order_id,calendar_id,sku) SELECT ?,?,?,? WHERE "+eligible+" AND NOT EXISTS(SELECT 1 FROM entitlements WHERE calendar_id=? AND revoked_at IS NULL AND sku IN ("+prevent.map(()=>'?').join(',')+"))";
  steps.push(st(db,sql,id,id,order.calendar_id,order.sku,id,at,order.calendar_id,...prevent));
  if(themeMap[order.sku])steps.push(st(db,"UPDATE calendars SET theme=? WHERE id=? AND EXISTS(SELECT 1 FROM entitlements WHERE order_id=? AND revoked_at IS NULL)",themeMap[order.sku],order.calendar_id,id));
 }
 steps.push(st(db,"UPDATE orders SET fulfillment_state=CASE WHEN EXISTS(SELECT 1 FROM entitlements WHERE order_id=?) THEN 'fulfilled' ELSE 'refund_required' END WHERE id=? AND payment_state='paid' AND fulfillment_state='pending'",id,id));
 steps.push(st(db,"INSERT OR IGNORE INTO fulfillment_jobs(order_id,next_attempt,state) SELECT id,?,fulfillment_state FROM orders WHERE id=? AND payment_state='paid'",at,id));
 steps.push(st(db,"INSERT OR IGNORE INTO webhook_events VALUES(?,?,?,?)",eventKey,mode,at,'handled'));
 await db.batch(steps);
 return new Response('OK',{status:200});
}
