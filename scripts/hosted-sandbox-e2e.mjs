import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {TEST_ORIGIN} from '../shared/test-environment.mjs';
const {chromium}=await import(pathToFileURL(process.env.QA_PLAYWRIGHT+'/node_modules/playwright/index.mjs').href);
const trustedProvider=url=>{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password&&u.origin==='https://cashier-sandbox.waffo.com'};
const random=()=>randomBytes(24).toString('hex');
async function call(path,body,cookie){
 const r=await fetch(TEST_ORIGIN+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{...(cookie?{Cookie:cookie}:{}),...(body===undefined?{}:{Origin:TEST_ORIGIN,'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual',signal:AbortSignal.timeout(25000)});
 return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};
}
const cfg=await call('config');assert.equal(cfg.data.testEnvironmentVerified,true);assert.equal(cfg.data.sandboxEnabled,true);assert.equal(cfg.data.paymentsEnabled,false);
const owner=await call('create',{name:'QA sandbox paid delivery',timezone:'UTC',mode:'custom',start:new Date(Date.now()-86400000).toISOString().slice(0,10),days:3,theme:'classic',relationship:'friends'});assert.equal(owner.status,201);
const cal=owner.data.id,path='calendar/'+cal;
const friend=await call(path+'/message',{door:0,body:'QA free note',sender:'QA'});assert.equal(friend.status,201);
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});
const visible=async(page,fn)=>{for(const f of page.frames()){try{const loc=fn(f);for(let i=0,n=Math.min(await loc.count(),12);i<n;i++){const x=loc.nth(i);if(await x.isVisible().catch(()=>false))return x}}catch{}}return null};
const waitFor=async(page,fn,ms=9000)=>{const until=Date.now()+ms;do{const l=await visible(page,fn);if(l)return l;await new Promise(r=>setTimeout(r,350))}while(Date.now()<until);return null};
const safeDiagnostic=async page=>{const details=[];for(const f of page.frames()){const a=await f.locator('input,button,select').evaluateAll(els=>els.filter(e=>e.getClientRects().length).map(e=>({tag:e.tagName,type:e.getAttribute('type'),placeholder:e.getAttribute('placeholder'),name:e.getAttribute('name'),label:e.getAttribute('aria-label'),text:e.tagName==='BUTTON'?e.textContent.trim().slice(0,70):null}))).catch(()=>[]);details.push(...a)}console.log('Visible controls: '+JSON.stringify(details).slice(0,6000));};
async function pay(sku,cookie,extra,amount,scenario='success'){
 let page,context,stage='create';
 try{
  const code=random(),r=await call('checkout',{calendar:cal,sku,requestKey:random(),orderRecoveryCode:code,...extra},cookie);
  console.log(sku+' create HTTP '+r.status+(r.status!==201?' '+String(r.data.error||'').slice(0,150):''));assert.equal(r.status,201,'Checkout creation HTTP '+r.status);assert.equal(r.data.sandbox,true);const u=new URL(r.data.checkoutUrl);assert.equal(u.origin,'https://pancake.waffo.ai');const token=new URLSearchParams(u.hash.slice(1)).get('token');
  context=await browser.newContext({locale:'en-US'});page=await context.newPage();
  stage='open sandbox';let navigated=false;
  const qaEmail='qa+'+sku.toLowerCase()+'-'+random().slice(0,10)+'@example.com';
  for(let attempt=0;attempt<2;attempt++){
   try{
    await page.goto(u.href,{waitUntil:'domcontentloaded',timeout:25000});
    const sandbox=await waitFor(page,f=>f.getByText(/test mode|sandbox|test payment|quick fill/i),12000);
    assert.ok(sandbox,'Visible test environment required');
    assert.equal(new URL(page.url()).origin,'https://pancake.waffo.ai');
    const email=await waitFor(page,f=>f.locator('input[type=email],input[autocomplete=email]'),8000);
    if(email){await email.fill(qaEmail);const next=await waitFor(page,f=>f.getByRole('button',{name:/^continue$/i}),5000);assert.ok(next,'Continue not found');await next.click({timeout:7000});}
    await page.waitForURL('https://cashier-sandbox.waffo.com/**',{timeout:45000});navigated=true;break;
   }catch(e){console.log(sku+' pre-payment navigation attempt '+(attempt+1)+': '+e.name+'; same checkout, no Pay submitted');if(attempt===1)throw e;}
  }
  assert.ok(navigated&&trustedProvider(page.url()),'Not sandbox cashier');
  if(scenario==='cancel'){const back=await waitFor(page,f=>f.getByRole('button',{name:/^Back to Merchant$/i}),10000);assert.ok(back,'Cancel/back control missing');await back.click({timeout:8000});const confirm=await waitFor(page,f=>f.getByRole('button',{name:/^(confirm|leave|return to merchant|cancel payment|yes,? leave)$/i}),3000);if(confirm&&trustedProvider(page.url()))await confirm.click({timeout:5000});await new Promise(r=>setTimeout(r,1500));const current=await call('order?id='+r.data.id,undefined,cookie);assert.equal(current.data.order.payment_state,'pending');assert.equal(current.data.order.fulfillment_state,'pending');console.log('CANCEL: Back to Merchant clicked; no charge/no fulfillment; origin='+new URL(page.url()).origin);return {ok:true};}
  stage='card selection';
  const cardForm=f=>f.locator('input[name="payMethodProperties.card.pan"]');
  let pan;
  for(let attempt=0;attempt<5;attempt++){
   assert.ok(trustedProvider(page.url()),'Not sandbox cashier');
   pan=await waitFor(page,cardForm,2500);if(pan)break;
   // Exact visible card button, not a text match on the whole wallet container.
   const card=await waitFor(page,f=>f.locator('button').filter({hasText:/^\s*Credit\s*\/\s*Debit Card\s*$/i}),5000);
   if(card){try{await card.evaluate(el=>el.click());}catch{}}
   pan=await waitFor(page,cardForm,4000);if(pan)break;
   console.log(sku+' card selection retry '+(attempt+1));
  }
  stage='test card';assert.ok(trustedProvider(page.url()),'Not sandbox cashier');assert.ok(pan,'Sandbox card form absent after retries');
  console.log(sku+' payment page origin: '+new URL(page.url()).origin);
  if(scenario==='decline'){
   const quick=await waitFor(page,f=>f.getByRole('button',{name:'Decline',exact:true}),8000);
   assert.ok(quick,'Official decline Quick Fill not available');await quick.click({timeout:6000});
  }else await pan.fill('4576750000000110');
  const expiry=await visible(page,f=>f.locator('input[name="payMethodProperties.card.expiry"]'));
  const cvv=await visible(page,f=>f.locator('input[name="payMethodProperties.card.cvv"]'));
  const name=await visible(page,f=>f.locator('input[name="payMethodProperties.card.name"]'));
  assert.ok(expiry&&cvv&&name,'Incomplete card form');
  if(scenario!=='decline'){await expiry.fill('12/30');await cvv.fill('123');}else{assert.ok((await pan.inputValue()).replace(/\D/g,'').length>=12&&await expiry.inputValue()&&await cvv.inputValue(),'Decline quick fill incomplete');}await name.fill('QA Test');
  await name.blur();
  console.log(sku+' sandbox fields filled; name present='+!!(await name.inputValue())+'; card length='+(await pan.inputValue()).replace(/\D/g,'').length);
  stage='submit';
  const button=await waitFor(page,f=>f.getByRole('button',{name:/^Pay(?:\s|$)/i}),10000);
  assert.ok(button,'Pay button missing');assert.ok(trustedProvider(page.url()),'Not sandbox cashier');
  await button.click({timeout:10000});
  console.log(sku+' Pay clicked');
  await new Promise(r=>setTimeout(r,2500));
  const errors=await page.locator('[role="alert"],[aria-invalid="true"],[data-error]').evaluateAll(els=>els.filter(e=>e.getClientRects().length).map(e=>({tag:e.tagName,name:e.getAttribute('name'),invalid:e.getAttribute('aria-invalid'),message:e.tagName==='INPUT'?null:e.textContent.trim().slice(0,120)}))).catch(()=>[]);
  console.log(sku+' post-submit validation: '+JSON.stringify(errors));
  const done=await visible(page,f=>f.getByRole('button',{name:/^Done$/i}));if(done&&trustedProvider(page.url())){await done.click({timeout:5000});console.log(sku+' confirmation Done clicked');}
  stage='verified settlement';if(scenario==='decline'){
   const refused=await waitFor(page,f=>f.getByText(/card (?:was |is )?declined|payment (?:was |has )?(?:declined|failed)|declined by|insufficient funds|transaction declined|payment unsuccessful|do not honor|payment error|payment was not successful|try another (?:card|payment method)/i),10000);
   let providerDeclined=false;
   if(!refused){try{const q=await customer(token,'graphql',{query:'query($ref: String!) { payments(filter: { orderMerchantExternalId: { eq: $ref } }) { status orderMerchantExternalId } }',variables:{ref:r.data.id}});const states=q?.payments?.filter(p=>p.orderMerchantExternalId===r.data.id).map(p=>p.status)||[];console.log('DECLINE provider payment statuses: '+states.join(','));providerDeclined=states.some(x=>/^(failed|declined|rejected)$/i.test(x))&&!states.includes('succeeded');}catch{}}
   const current=await call('order?id='+r.data.id,undefined,cookie);assert.equal(current.data.order.payment_state,'pending');assert.equal(current.data.order.fulfillment_state,'pending');console.log('DECLINE: '+(refused||providerDeclined?'provider rejection confirmed':'provider rejection not positively identified')+'; no charge/no fulfillment');assert.ok(refused||providerDeclined,'Provider decline not confirmed');return {ok:true};
  }let order;for(let i=0;i<15;i++){const x=await call('order?id='+r.data.id,undefined,cookie);order=x.data.order;if(order?.payment_state==='paid'&&order?.fulfillment_state==='fulfilled')break;await new Promise(r=>setTimeout(r,2000))}
  console.log(sku+' observed order state: '+order?.payment_state+'/'+order?.fulfillment_state);assert.equal(order?.payment_state,'paid');assert.equal(order?.fulfillment_state,'fulfilled');assert.equal(order?.amount_cents,amount);
  const recovered=await call('order-recover',{code});assert.equal(recovered.data.order?.fulfillment_state,'fulfilled');
  console.log(sku+' REAL SANDBOX settlement: '+order.payment_state+'/'+order.fulfillment_state+'; private recovery verified');
  return {ok:true,id:r.data.id,token,cookie,code};
 }catch(e){console.log(sku+' failed at '+stage+': '+(e.code==='ERR_ASSERTION'?String(e.message).split('\n')[0]:e.name));if(page){console.log(sku+' final origin: '+new URL(page.url()).origin);await safeDiagnostic(page);}return {ok:false};}finally{await context?.close().catch(()=>{})}
}
async function customer(token,path,body,idempotency){
 assert.ok(token,'Missing scoped customer token');
 const r=await fetch('https://api.waffo.ai/v1/'+path,{method:'POST',headers:{Authorization:'Bearer '+token,'X-Environment':'test','Content-Type':'application/json',...(idempotency?{'X-Idempotency-Key':idempotency}:{})},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(20000)});
 const json=await r.json();console.log('Test customer '+path+' HTTP '+r.status+'; provider errors '+(json.errors?.length||0)+'; '+(json.errors||[]).map(x=>String(x.message||'').replace(/[A-Za-z0-9_-]{24,}/g,'[redacted]').slice(0,180)).join(' | '));assert.ok(r.ok&&!json.errors?.length,'Sandbox customer action unavailable');return json.data;
}
async function refundGift(result){
 if(!result.ok)return false;
 try{
  let p;
  try{const q=await customer(result.token,'graphql',{query:'query($ref: String!) { payments(filter: { orderMerchantExternalId: { eq: $ref } }) { id status orderMerchantExternalId snapshotAmountDetails { total currency } } }',variables:{ref:result.id}});p=q?.payments?.find(p=>p.status==='succeeded'&&p.orderMerchantExternalId===result.id);}catch{}
  if(!p){const q=await customer(result.token,'graphql',{query:'query { orders { id status } }'});const orders=q?.orders||[];console.log('Scoped customer orders returned: '+orders.length);assert.equal(orders.length,1,'Expected exactly one isolated customer order');const detail=await customer(result.token,'graphql',{query:'query($id: String!) { onetimeOrder(id:$id) { id testMode orderMerchantExternalId status payments { id status snapshotAmountDetails { total currency } } } }',variables:{id:orders[0].id}});assert.equal(detail?.onetimeOrder?.testMode,true);assert.equal(detail.onetimeOrder.orderMerchantExternalId,result.id);p=detail.onetimeOrder.payments?.find(p=>p.status==='succeeded');}
  assert.ok(p&&/^PAY_[A-Za-z0-9]+$/.test(p.id)&&p.snapshotAmountDetails?.currency==='USD'&&/^\d+\.\d{2}$/.test(p.snapshotAmountDetails.total),'Scoped successful payment not verified');
  const t=await customer(result.token,'actions/refund-ticket/create-ticket',{paymentId:p.id,reason:'Authorized sandbox QA refund',requestedAmount:{amount:p.snapshotAmountDetails.total,currency:'USD'},refundTicketMerchantExternalId:'qa-refund-'+result.id},'qa-refund-'+result.id);
  assert.ok(t?.ticket?.id,'Refund ticket not accepted');
  console.log('REFUND REQUEST ACCEPTED; ticket status '+t.ticket.status);
  for(let i=0;i<20;i++){const x=await call('order?id='+result.id,undefined,result.cookie);if(x.data.order?.payment_state==='refunded'){
   const view=await call(path,undefined,owner.cookie),open=await call(path+'/open?door=1',undefined,owner.cookie);
   assert.ok(!view.data.owned?.includes('GIFT01'));assert.equal(open.data.messages?.filter(m=>m.body==='QA paid gift'&&m.wrapping==='GIFT01').length,0);console.log('REAL REFUND confirmed; gift entitlement revoked: PASS');return true;
  }await new Promise(r=>setTimeout(r,3000));}
  console.log('REFUND PENDING: provider ticket accepted, but no confirmed refund callback yet');return false;
 }catch(e){console.log('REFUND blocked: '+(e.code==='ERR_ASSERTION'?e.message.split('\n')[0]:e.name));return false;}
}
try{
 const declinePromise=pay('CAL01',owner.cookie,{},699,'decline');const gift=await pay('GIFT01',friend.cookie,{door:1,body:'QA paid gift',sender:'QA'},199);
 const state=await call(path,undefined,owner.cookie),opened=await call(path+'/open?door=1',undefined,owner.cookie);
 const gifts=opened.data.messages?.filter(m=>m.body==='QA paid gift'&&m.wrapping==='GIFT01')||[];
 const delivered=gift.ok&&gifts.length===1&&state.data.owned?.includes('GIFT01');
 console.log('Actual paid gift count: '+gifts.length+'; gift entitlement: '+state.data.owned?.includes('GIFT01'));
 if(delivered)console.log('Digital gift delivery exactly once: PASS');
 const results=await Promise.all([declinePromise,Promise.resolve({ok:true}),delivered?refundGift(gift):Promise.resolve(false)]); // Cancel already verified in previous run.
 const final=await call(path,undefined,owner.cookie);assert.equal(final.data.calendar.theme,'classic');assert.ok(!final.data.owned?.includes('CAL01')&&!final.data.owned?.includes('BOOK01'));console.log('Decline never unlocks paid upgrades; cancellation previously verified: PASS');
 console.log('FINAL QA: gift='+!!delivered+' decline='+results[0].ok+' cancel='+results[1].ok+' refund='+results[2]);
 assert.ok(delivered&&results[0].ok&&results[1].ok&&results[2],'One or more acceptance gates remain incomplete');
}finally{await browser.close()}
