import {testDbVerified,TEST_ORIGIN} from '../../shared/test-environment.mjs';
import {freeThemes,dayAt,datesFor,addDays,isUnlocked,midnightUtc} from '../../shared/calendar.mjs';
import {products} from '../../shared/catalog.mjs';
import {sandboxReady,liveReady,paymentMode,startCheckout,handlePaymentWebhook,ownedSkus,permittedTheme} from '../../shared/commerce.mjs';
import {RESERVATION_MS,datedQuotaSQL,datedQuotaArgs} from '../../shared/gift-quota.mjs';
import {reactionSchema,decorateReactions} from '../../shared/gift-reactions.mjs';
import {giftReactions} from '../../shared/gift-experience.mjs';
import {readCollection,giftDoorStyles} from '../../shared/gift-collection.mjs';
import {issuePartyToken,verifyPartyToken} from '../../shared/party.mjs';
import {operations,recordMetric,metricsSchema} from '../../shared/operations.mjs';
const MAX_JSON_BYTES=12000;
async function readJsonBody(request){
 const declared=Number(request.headers.get('Content-Length')||0);
 if(declared>MAX_JSON_BYTES)return {error:'Request too large',status:413};
 if(!request.body)return {error:'Invalid JSON',status:400};
 const reader=request.body.getReader(),bytes=new Uint8Array(MAX_JSON_BYTES);
 let size=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;
   if(value.byteLength>MAX_JSON_BYTES-size){await reader.cancel().catch(()=>{});return {error:'Request too large',status:413}}
   bytes.set(value,size);size+=value.byteLength;
  }
 }catch{return {error:'Invalid JSON',status:400}}finally{reader.releaseLock()}
 let body;try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,size)))}catch{return {error:'Invalid JSON',status:400}}
 if(!body||typeof body!=='object'||Array.isArray(body))return {error:'Invalid request',status:400};
 return {body};
}
const ttl=365*24*60*60*1000;
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,'0')).join('');
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
const now=()=>Date.now();
const ok=(data,status=200,cookie)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex','X-Content-Type-Options':'nosniff',...(cookie?{'Set-Cookie':cookie}:{})}});
const err=(message,status=400)=>ok({error:message},status);
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
const validId=s=>typeof s==='string'&&/^[a-f0-9]{48}$/.test(s);
const cookie=(s,secure)=>'at_session='+s+'; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000'+(secure?'; Secure':'');
const stmt=(db,sql,...args)=>db.prepare(sql).bind(...args);
async function session(db,request){
 const s=request.headers.get('Cookie')?.match(/(?:^|; )at_session=([a-f0-9]{48})(?:;|$)/)?.[1];if(!s)return null;
 return (await stmt(db,'SELECT guest_id FROM sessions WHERE hash=? AND expires_at>?',await hash(s),now()).first())?.guest_id||null;
}
async function rate(db,subject,action,limit){
 const bucket=Math.floor(now()/3600000);
 const r=await stmt(db,'INSERT INTO rate_limits(subject,bucket,action,hits) VALUES(?,?,?,1) ON CONFLICT(subject,bucket,action) DO UPDATE SET hits=hits+1 WHERE hits<? RETURNING hits',subject,bucket,action,limit).first();
 return !!r;
}
async function newGuest(db,secure){const id=token(),recover=token(),s=token();await db.batch([stmt(db,'INSERT INTO guests VALUES(?,?,?)',id,await hash(recover),now()),stmt(db,'INSERT INTO sessions VALUES(?,?,?)',await hash(s),id,now()+ttl)]);return {id,recover,cookie:cookie(s,secure)}}
async function getCalendar(db,id){if(!validId(id))return null;return stmt(db,'SELECT * FROM calendars WHERE id=? AND deleted_at IS NULL AND expires_at>?',id,now()).first()}
function publicCalendar(c){return {id:c.id,name:c.name,theme:c.theme,mode:c.mode,timezone:c.timezone,start_date:c.start_date,days:c.days,multi:!!c.multi,relationship:c.relationship,per_guest:c.per_guest,expires_at:c.expires_at}}
export async function onRequest({request,env,params}){
 const u=new URL(request.url),path=Array.isArray(params.path)?params.path.join('/'):String(params.path||''),db=env.DB,method=request.method;
 if(env.APP_ENV==='test'&&(u.origin!==TEST_ORIGIN||!await testDbVerified(db)))return err('Isolated test database or hostname not verified',503);
 if(path==='config'&&method==='GET')return ok({humanVerificationRequired:false,abuseProtection:'rate-limits',metricsEnabled:env.METRICS_ENABLED==='true'&&await metricsSchema(db),paymentsEnabled:liveReady(env)&&env.PAUSE_NEW_ORDERS!=='true',pilotEnabled:false,sandboxEnabled:sandboxReady(env)&&env.PAUSE_NEW_ORDERS!=='true',devMode:false});
 if(path==='products'&&method==='GET')return ok({products:products.filter(p=>!p.disabled),paymentsEnabled:liveReady(env)&&env.PAUSE_NEW_ORDERS!=='true'});
 if(path.startsWith('ops/')){try{return await operations({db,env,request,path})}catch{return err('Operations unavailable',503)}}
 if(!db)return err('Calendar service has not been configured.',503);
 if(/^webhooks\/waffo\/(test|prod)$/.test(path)&&method==='POST'){try{return await handlePaymentWebhook({db,env,request,mode:path.split('/').at(-1)})}catch{return err('Webhook processing unavailable',503)}}
 try{
 let guest,newCookie,recovery;
 let b={};
 if(method==='POST'){
  if(request.headers.get('Origin')!==u.origin)return err('Invalid origin',403);
  if(request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/json')return err('JSON required',415);
  const parsed=await readJsonBody(request);if(parsed.error)return err(parsed.error,parsed.status);b=parsed.body;
  // Reject suspended writes before touching the D1 session or rate-limit tables.
  // Verified payment webhooks and authenticated operations are routed above.
  if(path==='create'&&env.PAUSE_NEW_CALENDARS==='true')return err('New calendars are temporarily paused. Existing calendars still work.',503);
  if(path==='checkout'&&(!paymentMode(env)||env.PAUSE_NEW_ORDERS==='true'))return err('Purchases are not enabled. You can still send a free gift.',503);
  if(/^calendar\/[a-f0-9]{48}\/(message|party-message)$/.test(path)&&env.PAUSE_NEW_MESSAGES==='true')return err('New wishes are temporarily paused. Please keep your draft and retry later.',503);
  // Invalid paths cannot create rate-limit records.
  if(!['create','checkout','recover','order-recover','metric'].includes(path)&&!/^calendar\/[a-f0-9]{48}\/(message|party-link|party-info|party-message|edit|report|welcome|settings|hide|delete|reaction)$/.test(path))return err('Not found',404);
  // Disabled optional analytics must not consume D1 write quota.
  if(path==='metric'&&(env.METRICS_ENABLED!=='true'||!await metricsSchema(db)))return ok({recorded:false});
  // All browser writes: IP cap before per-action caps. Signed webhooks and authenticated ops use separate paths.
  const ip=await hash(request.headers.get('CF-Connecting-IP')||'unknown');
  if(!(await rate(db,ip,'write-ip',120)))return err('Too many requests. Please try again later.',429);
 }
 guest=await session(db,request);
 if(path==='metric'&&method==='POST'){
  if(env.METRICS_ENABLED!=='true')return ok({recorded:false});
  const ip=request.headers.get('CF-Connecting-IP')||'unknown';if(!(await rate(db,await hash(ip),'metrics',30)))return ok({recorded:false});
  try{return ok({recorded:await recordMetric(db,env,b,hash)})}catch{return ok({recorded:false})}
 }
 if(path==='recover'&&method==='POST'){
  const ip=request.headers.get('CF-Connecting-IP')||'unknown';
  if(!(await rate(db,await hash(ip),'recover',12)))return err('Try again later',429);
  if(!validId(b.code))return err('Invalid recovery code');
  const found=await stmt(db,'SELECT id FROM guests WHERE recovery_hash=?',await hash(b.code)).first();if(!found)return err('Invalid recovery code',404);
  const s=token();await db.batch([stmt(db,'DELETE FROM sessions WHERE guest_id=?',found.id),stmt(db,'INSERT INTO sessions VALUES(?,?,?)',await hash(s),found.id,now()+ttl)]);
  return ok({restored:true},200,cookie(s,u.protocol==='https:'));
 }
 if(path==='my'&&method==='GET'){if(!guest)return ok({calendars:[]});const rows=await stmt(db,'SELECT id,name,theme,start_date,days,expires_at FROM calendars WHERE owner_id=? AND deleted_at IS NULL AND expires_at>? ORDER BY created_at DESC LIMIT 100',guest,now()).all();return ok({calendars:rows.results})}
 if(path==='orders'&&method==='GET'){if(!guest)return ok({orders:[]});const rows=await stmt(db,'SELECT id,sku,amount_cents,currency,payment_state,fulfillment_state,created_at FROM orders WHERE buyer_id=? ORDER BY created_at DESC LIMIT 100',guest).all();return ok({orders:rows.results})}
 if(path==='order'&&method==='GET'){
  if(!guest||!validId(u.searchParams.get('id')))return err('Order not found',404);
  const order=await stmt(db,'SELECT o.id,o.sku,o.amount_cents,o.currency,o.payment_state,o.fulfillment_state,o.created_at,c.id AS calendar_id,(c.owner_id=o.buyer_id) AS calendar_owner FROM orders o LEFT JOIN calendars c ON c.id=o.calendar_id AND c.deleted_at IS NULL AND c.expires_at>? WHERE o.id=? AND o.buyer_id=?',now(),u.searchParams.get('id'),guest).first();
  return order?ok({order}):err('Order not found',404);
 }
 if(path==='checkout'&&method==='POST'){
  const ip=request.headers.get('CF-Connecting-IP')||'unknown';if(!(await rate(db,await hash(ip),'sandbox-checkout',12)))return err('Too many requests',429);
  if(!products.some(p=>!p.disabled&&p.sku===b.sku)||!validId(b.requestKey))return err('Invalid checkout request');
  const calendar=await getCalendar(db,b.calendar);if(!calendar)return err('Calendar not found',404);
  if(guest&&!(await rate(db,guest,'checkout-guest',12)))return err('Too many checkout requests',429);
  if(!(await rate(db,'global','checkout-hour',300)))return err('Checkout is temporarily busy. Please try again later.',429);
  if(!guest){const g=await newGuest(db,u.protocol==='https:');guest=g.id;newCookie=g.cookie;recovery=g.recover}
  let r;try{r=await startCheckout({db,env,guest,calendar,body:b,origin:u.origin,token,hash})}catch(e){return ok({error:'Checkout is temporarily unavailable or this product is already owned. No new charge has been requested by this page.',guestRecovery:recovery},409,newCookie)}
  return ok({...r,guestRecovery:recovery},201,newCookie);
 }
 if(path==='order-recover'&&method==='POST'){
  if(!validId(b.code))return err('Invalid order recovery code');
  const ip=request.headers.get('CF-Connecting-IP')||'unknown';if(!(await rate(db,await hash(ip),'order-recover',12)))return err('Try again later',429);
  const order=await stmt(db,'SELECT id,sku,amount_cents,currency,payment_state,fulfillment_state,created_at FROM orders WHERE recovery_hash=?',await hash(b.code)).first();
  return order?ok({order}):err('Order not found',404);
 }
 if(path.startsWith('webhooks/'))return err('Payment integration not configured',503);
 if(path==='create'&&method==='POST'){
  const ip=request.headers.get('CF-Connecting-IP')||'unknown';if(!(await rate(db,await hash(ip),'create-ip',30)))return err('Too many requests',429);
  const name=clean(b.name,60),theme=b.theme,mode=b.mode,timezone=clean(b.timezone,80);
  if(!name||!freeThemes.includes(theme))return err('Enter a name and choose a free theme');
  let date;try{date=datesFor(mode,dayAt(timezone),b.start,b.days)}catch(e){return err(e.message)}
  const relationship=['friends','couple','family','group'].includes(b.relationship)?b.relationship:'friends';
  const per=b.perGuest===undefined?(relationship==='couple'?31:relationship==='family'?12:3):b.perGuest;
  if(!Number.isInteger(per)||per<1||per>31)return err('Choose a per-friend limit from 1 to 31 dates');
  // Optional high-entropy private request key; legacy clients remain compatible.
  // Separate domains ensure the public calendar ID cannot reveal guest/session credentials.
  if(b.requestKey!==undefined&&!validId(b.requestKey))return err('Invalid creation request key');
  const key=b.requestKey,derive=async label=>(await hash('advent-create-v1:'+label+':'+key)).slice(0,48);
  const id=key?await derive('calendar'):token();
  let derivedGuest,derivedRecovery,derivedSession;
  if(key){[derivedGuest,derivedRecovery,derivedSession]=await Promise.all([derive('guest'),derive('recovery'),derive('session')])}
  async function replay(){
   if(!key)return null;
   const existing=await stmt(db,'SELECT owner_id,created_at,expires_at,deleted_at FROM calendars WHERE id=?',id).first();
   if(!existing)return null;
   if(existing.deleted_at!==null&&existing.deleted_at!==undefined||existing.expires_at<=now())return err('This creation request is no longer available.',409);
   const firstGuest=existing.owner_id===derivedGuest,withinWindow=existing.created_at>now()-15*60*1000;
   if(guest===existing.owner_id){
    // Returning the original recovery code is limited to the short anonymous creation retry window.
    return ok({id,recovery:firstGuest&&withinWindow?derivedRecovery:undefined,replayed:true},200);
   }
   if(!guest&&firstGuest&&withinWindow){
    // Never reissue a session that has been revoked by recovery or has expired.
    const active=await stmt(db,'SELECT guest_id FROM sessions WHERE hash=? AND guest_id=? AND expires_at>?',await hash(derivedSession),derivedGuest,now()).first();
    if(active)return ok({id,recovery:derivedRecovery,replayed:true},200,cookie(derivedSession,u.protocol==='https:'));
   }
   return err('This creation request already exists. Open My Calendars or recover access before trying again.',409);
  }
  const prior=await replay();if(prior)return prior;
  if(!(await rate(db,'global','create-hour',600)))return err('Calendar creation is temporarily busy. Please try again later.',429);
  const first=!!key&&!guest;
  if(first){guest=derivedGuest;recovery=derivedRecovery;newCookie=cookie(derivedSession,u.protocol==='https:')}
  else if(!guest){const g=await newGuest(db,u.protocol==='https:');guest=g.id;newCookie=g.cookie;recovery=g.recover}
  if(!(await rate(db,guest,'create',10)))return err('Too many calendars',429);
  const at=now(),insert=stmt(db,'INSERT INTO calendars(id,owner_id,name,theme,mode,timezone,start_date,days,relationship,per_guest,multi,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)'+(key?' ON CONFLICT(id) DO NOTHING':''),id,guest,name,theme,mode,timezone,date.start,date.days,relationship,per,b.multi===true?1:0,at,at+ttl);
  if(first){
   // First guest, session, and calendar must commit together. Never recreate a revoked session.
   const results=await db.batch([
    stmt(db,'INSERT INTO guests(id,recovery_hash,created_at) VALUES(?,?,?) ON CONFLICT(id) DO NOTHING',guest,await hash(recovery),at),
    stmt(db,'INSERT INTO sessions(hash,guest_id,expires_at) SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM calendars WHERE id=?) ON CONFLICT(hash) DO NOTHING',await hash(derivedSession),guest,at+ttl,id),
    insert
   ]);
   if(!results[2].meta.changes){guest=null;return await replay()||err('Creation request conflict',409)}
  }else{
   const result=await insert.run();if(key&&!result.meta.changes)return await replay()||err('Creation request conflict',409);
  }
  return ok({id,recovery},201,newCookie);
 }
 const [type,id,action]=path.split('/');
 if(type!=='calendar')return err('Not found',404);
 const c=await getCalendar(db,id);if(!c)return err('Calendar not found or expired',404);
 const owner=guest===c.owner_id;
 if(method==='POST'&&['party-link','party-info','party-message'].includes(action)){
  if(action==='party-link'&&!owner)return err('Only the owner can create a party invitation.',403);
  if(action!=='party-link'&&guest)return err('Use a separate private browser with no existing calendar session for party mode.',403);
  const secret=(await stmt(db,'SELECT recovery_hash FROM guests WHERE id=?',c.owner_id).first())?.recovery_hash;
  if(!secret)return err('Party invitations are not available.',503);
  if(action==='party-link'){
   if(!(await rate(db,id,'party-link',4)))return err('Too many party invitations. Try again later.',429);
   return ok({token:await issuePartyToken(id,secret),expiresIn:3600});
  }
  if(!await verifyPartyToken(b.partyToken,id,secret))return err('This party invitation is invalid or expired. Ask the owner for a new one.',403);
  if(action==='party-info'){
   const rows=await stmt(db,'SELECT door,COUNT(*) AS count FROM messages WHERE calendar_id=? AND door>=0 AND deleted_at IS NULL GROUP BY door',id).all();
   return ok({calendar:publicCalendar(c),counts:rows.results});
  }
 }
 if(method==='GET'&&!action){
  const count=await stmt(db,'SELECT door,COUNT(*) AS count FROM messages WHERE calendar_id=? AND deleted_at IS NULL GROUP BY door',id).all();
  const owned=Array.from(await ownedSkus(db,id)).filter(s=>!s.startsWith('GIFT'));
  const visibleOwned=owner?owned:owned.filter(s=>s.startsWith('CAL')||s==='PASS01');
  let welcome='';if(owned.includes('PASS01')&&env.CALENDAR_EXTRAS_ENABLED==='true'){welcome=(await stmt(db,'SELECT welcome FROM calendar_extras WHERE calendar_id=?',id).first())?.welcome||'';}
  const giftDoors=owner?giftDoorStyles(await readCollection(db,c)):{};
  return ok({giftDoors,calendar:{...publicCalendar(c),welcome},owner,owned:visibleOwned,extrasEnabled:env.CALENDAR_EXTRAS_ENABLED==='true',counts:count.results.filter(x=>x.door>=0),bonusCount:count.results.find(x=>x.door===-1)?.count||0,today:dayAt(c.timezone),unlocked:Array.from({length:c.days},(_,i)=>isUnlocked(c,i))});
 }
 if(method==='GET'&&action==='collection'){
  if(!owner)return err('Only the calendar owner can view collected gifts',403);
  return ok({gifts:await readCollection(db,c)});
 }
 if(method==='POST'&&action==='reaction'){
  if(!owner)return err('Only the recipient can thank a sender',403);
  if(!validId(b.message)||typeof b.reaction!=='string'||!Object.hasOwn(giftReactions,b.reaction))return err('Choose a thank-you reaction');
  if(!await reactionSchema(db))return err('In-app thanks are not enabled yet',503);
  if(!(await rate(db,guest,'gift-reaction',60)))return err('Too many requests',429);
  const m=await stmt(db,'SELECT door FROM messages WHERE id=? AND calendar_id=? AND deleted_at IS NULL AND hidden=0',b.message,id).first();
  if(!m||(m.door!==-1&&!isUnlocked(c,m.door)))return err('Message is not available',403);
  const result=await stmt(db,"INSERT INTO gift_reactions(message_id,reaction,updated_at) SELECT id,?,? FROM messages WHERE id=? AND calendar_id=? AND hidden=0 AND deleted_at IS NULL AND EXISTS(SELECT 1 FROM calendars WHERE id=? AND owner_id=? AND deleted_at IS NULL AND expires_at>?) ON CONFLICT(message_id) DO UPDATE SET reaction=excluded.reaction,updated_at=excluded.updated_at",b.reaction,now(),b.message,id,id,guest,now()).run();
  return result.meta.changes?ok({reaction:b.reaction}):err('Message is not available',403);
 }
 if(method==='GET'&&action==='own-messages'){
  if(!guest)return ok({messages:[]});
  const rows=await stmt(db,'SELECT id,door,sender_name,body,paper,sticker,wrapping FROM messages WHERE calendar_id=? AND sender_id=? AND deleted_at IS NULL',id,guest).all();
  return ok(await decorateReactions(db,rows.results));
 }
 if(method==='GET'&&action==='bonus'){
  if(!owner)return err('Only the calendar owner can open gifts',403);
  const rows=await stmt(db,'SELECT id,sender_name,body,wrapping,paper,sticker FROM messages WHERE calendar_id=? AND door=-1 AND deleted_at IS NULL AND hidden=0 ORDER BY created_at',id).all();return ok(await decorateReactions(db,rows.results));
 }
 if(method==='GET'&&action==='archive'){
  if(!owner)return err('Not authorized',403);
  const last=Array.from({length:c.days},(_,i)=>isUnlocked(c,i)).lastIndexOf(true);
  const rows=await stmt(db,'SELECT id,door,sender_name,body,wrapping,paper,sticker FROM messages WHERE calendar_id=? AND door<=? AND deleted_at IS NULL AND hidden=0 ORDER BY door,created_at',id,last).all();
  return ok({messages:rows.results});
 }
 if(method==='GET'&&action==='open'){
  const rawDoor=u.searchParams.get('door');const door=rawDoor===null?NaN:Number(rawDoor);
  if(!owner)return err('Only the calendar owner can open gifts',403);
  if(!isUnlocked(c,door))return err('This door is still locked',403);
  const rows=await stmt(db,'SELECT id,sender_name,body,wrapping,paper,sticker FROM messages WHERE calendar_id=? AND door=? AND deleted_at IS NULL AND hidden=0 ORDER BY created_at',id,door).all();return ok(await decorateReactions(db,rows.results));
 }
 if(method==='POST'&&(action==='message'||action==='party-message')){
  const party=action==='party-message';
  if(owner)return err('Use the friend invitation with a separate guest identity to send wishes.',403);
  const ip=request.headers.get('CF-Connecting-IP')||'unknown';if(!(await rate(db,await hash(ip),'message-ip',60)))return err('Too many requests',429);
  const door=typeof b.door==='number'?b.door:NaN,body=clean(b.body,500),sender=b.anonymous?'Anonymous':clean(b.sender,60)||'A friend';
  if(typeof b.body!=='string'||b.body.trim().length>500||!Number.isInteger(door)||door<0||door>=c.days||!body)return err('Choose a door and write a message');
  let mid=token();
  if(party){
   if(!validId(b.requestKey))return err('Invalid party submission key');
   const seed=id+':'+b.partyToken+':'+b.requestKey;
   guest=(await hash('advent-party-guest-v1:'+seed)).slice(0,48);mid=(await hash('advent-party-message-v1:'+seed)).slice(0,48);
   const prior=await stmt(db,'SELECT door,body,sender_name,deleted_at FROM messages WHERE id=? AND calendar_id=? AND sender_id=?',mid,id,guest).first();
   if(prior)return prior.deleted_at==null&&prior.door===door&&prior.body===body&&prior.sender_name===sender?ok({id:mid,replayed:true}):err('This submission has already been used.',409);
   if(!(await rate(db,id,'party-message',31)))return err('This calendar has reached its hourly party limit.',429);
  }
  if(!(await rate(db,'global','message-hour',1800)))return err('Wishes are temporarily busy. Please try again later.',429);
  if(!guest){const g=await newGuest(db,u.protocol==='https:');guest=g.id;newCookie=g.cookie;recovery=g.recover}
  if(!(await rate(db,guest,'message',40)))return err('Too many messages',429);
  const paper=['ivory','rose','blue','green'].includes(b.paper)?b.paper:'ivory',sticker=['star','heart','snow','tree'].includes(b.sticker)?b.sticker:'star';
  const insert=stmt(db,`INSERT INTO messages(id,calendar_id,sender_id,door,sender_name,body,wrapping,paper,sticker,created_at)
 SELECT ?,?,?,?,?,?,'classic',?,?,? WHERE EXISTS(SELECT 1 FROM calendars WHERE id=? AND deleted_at IS NULL AND expires_at>?)
 AND (SELECT COUNT(*) FROM messages WHERE calendar_id=? AND door=? AND deleted_at IS NULL)+(SELECT COUNT(*) FROM orders WHERE calendar_id=? AND sku LIKE 'GIFT%' AND payment_state='pending' AND created_at>? AND json_extract(target_json,'$.door')=?)<CASE WHEN ?=1 THEN 30 ELSE 1 END
 AND NOT EXISTS(SELECT 1 FROM messages WHERE calendar_id=? AND door=? AND sender_id=? AND deleted_at IS NULL)
 AND NOT EXISTS(SELECT 1 FROM orders WHERE calendar_id=? AND buyer_id=? AND sku LIKE 'GIFT%' AND payment_state='pending' AND created_at>? AND json_extract(target_json,'$.door')=?)
 AND ${datedQuotaSQL}`+(party?' ON CONFLICT(id) DO NOTHING':''),mid,id,guest,door,sender,body,paper,sticker,now(),id,now(),id,door,id,now()-RESERVATION_MS,door,c.multi,id,door,guest,id,guest,now()-RESERVATION_MS,door,...datedQuotaArgs(door,id,guest,now()-RESERVATION_MS));
  const r=party?(await db.batch([stmt(db,'INSERT INTO guests(id,recovery_hash,created_at) VALUES(?,?,?) ON CONFLICT(id) DO NOTHING',guest,await hash(token()),now()),insert]))[1]:await insert.run();
  if(party&&!r.meta.changes){const prior=await stmt(db,'SELECT door,body,sender_name,deleted_at FROM messages WHERE id=? AND calendar_id=? AND sender_id=?',mid,id,guest).first();if(prior&&prior.deleted_at==null&&prior.door===door&&prior.body===body&&prior.sender_name===sender)return ok({id:mid,replayed:true});}
  if(!r.meta.changes)return ok({error:'That door is full or your message limit has been reached.',guestRecovery:recovery},409,newCookie);
  return ok({id:mid,recovery},201,newCookie);
 }
 if(method==='POST'&&action==='edit'){
  if(!guest)return err('Not authorized',403);
  const m=await stmt(db,'SELECT door,wrapping FROM messages WHERE id=? AND calendar_id=? AND sender_id=? AND deleted_at IS NULL',b.message,id,guest).first();
  if(!m||m.wrapping!=='classic'||m.door<0||isUnlocked(c,m.door))return err('Only your own unopened messages may be changed',403);
  // Use the database clock in the guarded write, not just the earlier request-time check.
  let deadline;try{deadline=midnightUtc(addDays(c.start_date,m.door),c.timezone).getTime()}catch{return err('This date cannot be edited safely',409)}
  const guard=" WHERE id=? AND calendar_id=? AND sender_id=? AND door=? AND wrapping='classic' AND deleted_at IS NULL AND hidden=0 AND CAST(strftime('%s','now') AS INTEGER)*1000<? AND EXISTS(SELECT 1 FROM calendars WHERE id=? AND deleted_at IS NULL AND expires_at>CAST(strftime('%s','now') AS INTEGER)*1000 AND start_date=? AND timezone=?)";
  const args=[b.message,id,guest,m.door,deadline,id,c.start_date,c.timezone];
  let result;if(b.remove===true)result=await stmt(db,"UPDATE messages SET deleted_at=?,body='[deleted]',sender_name='[deleted]'"+guard,now(),...args).run();
  else{const body=clean(b.body,500);if(!body||b.body.trim().length>500)return err('Enter a message of up to 500 characters');result=await stmt(db,'UPDATE messages SET body=?'+guard,body,...args).run()}
  if(!result.meta.changes)return err('This message changed or is no longer editable. Refresh the calendar.',409);
  return ok({saved:true});
 }
 if(method==='POST'&&action==='report'){
  const reason=clean(b.reason,500);if(!reason)return err('Please enter a reason');
  const ip=await hash(request.headers.get('CF-Connecting-IP')||'unknown');
  if(!(await rate(db,ip,'report-ip',10))||!(await rate(db,'global','report-hour',120)))return err('Too many reports',429);
  if(!guest){const g=await newGuest(db,u.protocol==='https:');guest=g.id;newCookie=g.cookie}
  if(!(await rate(db,guest,'report',5)))return err('Too many reports',429);
  await stmt(db,'INSERT INTO reports(id,calendar_id,reporter_id,reason,created_at) VALUES(?,?,?,?,?)',token(),id,guest,reason,now()).run();return ok({received:true},201,newCookie);
 }
 if(!owner)return err('Not authorized',403);
 if(method==='POST'&&action==='welcome'){
  if(env.CALENDAR_EXTRAS_ENABLED!=='true')return err('Welcome messages are not yet enabled',503);
  if(!(await ownedSkus(db,id)).has('PASS01'))return err('Holiday Plus is required',403);
  if(typeof b.welcome!=='string'||b.welcome.trim().length>160)return err('Use up to 160 characters');
  await stmt(db,'INSERT INTO calendar_extras(calendar_id,welcome,updated_at) VALUES(?,?,?) ON CONFLICT(calendar_id) DO UPDATE SET welcome=excluded.welcome,updated_at=excluded.updated_at',id,b.welcome.trim(),now()).run();return ok({saved:true});
 }
 if(method==='POST'&&action==='settings'){
  if(!freeThemes.includes(b.theme)&&!permittedTheme(b.theme,await ownedSkus(db,id)))return err('Choose an owned theme');
  const per=b.perGuest===undefined?c.per_guest:b.perGuest;
  if(!Number.isInteger(per)||per<1||per>31)return err('Choose a per-friend limit from 1 to 31 dates');
  const nextMulti=b.multi===true?1:0,cutoff=now()-RESERVATION_MS;
  // Do not reduce capacity below existing dated wishes or pending paid reservations.
  const changed=await stmt(db,`UPDATE calendars SET theme=?,multi=?,per_guest=? WHERE id=? AND owner_id=? 
  AND NOT EXISTS(SELECT 1 FROM (SELECT sender_id AS person,door FROM messages WHERE calendar_id=? AND deleted_at IS NULL AND door>=0 UNION SELECT buyer_id AS person,CAST(json_extract(target_json,'$.door') AS INTEGER) AS door FROM orders WHERE calendar_id=? AND sku LIKE 'GIFT%' AND payment_state='pending' AND created_at>? AND json_extract(target_json,'$.door')>=0) GROUP BY person HAVING COUNT(*)>?)
  AND NOT (multi=1 AND ?=0 AND EXISTS(SELECT 1 FROM orders WHERE calendar_id=? AND sku LIKE 'GIFT%' AND payment_state='pending' AND created_at>? AND json_extract(target_json,'$.door')>=0))`,b.theme,nextMulti,per,id,guest,id,id,cutoff,per,nextMulti,id,cutoff).run();
  if(!changed.meta.changes)return err('Existing wishes or pending gift reservations need the current capacity. Increase the limit or wait for pending checkouts.',409);
  return ok({saved:true});
 }
 if(method==='POST'&&action==='hide'){
  await stmt(db,'UPDATE messages SET hidden=1 WHERE id=? AND calendar_id=?',b.message,id).run();return ok({saved:true});
 }
 if(method==='POST'&&action==='delete'){
  const at=now(),steps=[stmt(db,"UPDATE calendars SET deleted_at=?,name='[deleted]' WHERE id=? AND owner_id=? AND deleted_at IS NULL",at,id,guest),stmt(db,"UPDATE messages SET deleted_at=COALESCE(deleted_at,?),body='[deleted]',sender_name='[deleted]' WHERE calendar_id=? AND EXISTS(SELECT 1 FROM calendars WHERE id=? AND owner_id=? AND deleted_at IS NOT NULL)",at,id,id,guest)];
  if(env.CALENDAR_EXTRAS_ENABLED==='true')steps.push(stmt(db,'DELETE FROM calendar_extras WHERE calendar_id=?',id));
  if(await reactionSchema(db))steps.push(stmt(db,'DELETE FROM gift_reactions WHERE message_id IN (SELECT id FROM messages WHERE calendar_id=?)',id));
  // Preserve all accounting and unresolved delivery targets.
  await db.batch(steps);return ok({deleted:true});
 }
 return err('Not found',404);
 }catch(e){console.error('API failure',e?.name||'Error');return err('Service temporarily unavailable. Please retry.',503)}
}
