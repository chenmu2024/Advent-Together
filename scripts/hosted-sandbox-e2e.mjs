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
const visible=async(page,fn)=>{for(const f of page.frames()){const loc=fn(f);for(let i=0,n=Math.min(await loc.count(),12);i<n;i++){const x=loc.nth(i);if(await x.isVisible().catch(()=>false))return x}}return null};
const waitFor=async(page,fn,ms=9000)=>{const until=Date.now()+ms;do{const l=await visible(page,fn);if(l)return l;await new Promise(r=>setTimeout(r,350))}while(Date.now()<until);return null};
const safeDiagnostic=async page=>{const details=[];for(const f of page.frames()){const a=await f.locator('input,button,select').evaluateAll(els=>els.filter(e=>e.getClientRects().length).map(e=>({tag:e.tagName,type:e.getAttribute('type'),placeholder:e.getAttribute('placeholder'),name:e.getAttribute('name'),label:e.getAttribute('aria-label'),text:e.tagName==='BUTTON'?e.textContent.trim().slice(0,70):null}))).catch(()=>[]);details.push(...a)}console.log('Visible controls: '+JSON.stringify(details).slice(0,6000));};
async function pay(sku,cookie,extra,amount){
 let page,context,stage='create';
 try{
  const code=random(),r=await call('checkout',{calendar:cal,sku,requestKey:random(),orderRecoveryCode:code,...extra},cookie);
  assert.equal(r.status,201);assert.equal(r.data.sandbox,true);const u=new URL(r.data.checkoutUrl);assert.equal(u.origin,'https://pancake.waffo.ai');
  context=await browser.newContext({locale:'en-US'});page=await context.newPage();
  stage='open sandbox';await page.goto(u.href,{waitUntil:'domcontentloaded',timeout:25000});
  const sandbox=await waitFor(page,f=>f.getByText(/test mode|sandbox|test payment|quick fill/i),12000);
  assert.ok(sandbox,'Visible test environment required before entering test data');
  assert.equal(new URL(page.url()).origin,'https://pancake.waffo.ai');
  stage='customer details';const email=await waitFor(page,f=>f.locator('input[type=email],input[autocomplete=email]'),5000);
  if(email){await email.fill('qa+'+sku.toLowerCase()+'@example.com');const next=await waitFor(page,f=>f.getByRole('button',{name:/^continue$/i}),5000);assert.ok(next,'Customer details continue not found');await next.click({timeout:7000});}
  stage='card selection';
  const cardForm=f=>f.locator('input[name="payMethodProperties.card.pan"]');
  assert.ok(trustedProvider(page.url()),'Not sandbox cashier');
  let pan=await waitFor(page,cardForm,4000);
  if(!pan){
   const card=await waitFor(page,f=>f.getByRole('button',{name:/^Credit\s*\/\s*Debit Card$/i}),10000);
   assert.ok(card,'Credit/Debit Card button missing');
   await card.scrollIntoViewIfNeeded();await card.click({timeout:7000});
   pan=await waitFor(page,cardForm,7000);
   if(!pan){await card.focus();await card.press('Enter');pan=await waitFor(page,cardForm,7000);}
  }
  stage='test card';
  assert.ok(trustedProvider(page.url()),'Not sandbox cashier');
  assert.ok(pan,'Sandbox card form absent');
  console.log(sku+' payment page origin: '+new URL(page.url()).origin);
  // Published sandbox-only Visa success test card. Never enter this outside exact sandbox origin.
  await pan.fill('4576750000000110');
  const expiry=await visible(page,f=>f.locator('input[name="payMethodProperties.card.expiry"]'));
  const cvv=await visible(page,f=>f.locator('input[name="payMethodProperties.card.cvv"]'));
  const name=await visible(page,f=>f.locator('input[name="payMethodProperties.card.name"]'));
  assert.ok(expiry&&cvv&&name,'Incomplete card form');
  await expiry.fill('12/30');await cvv.fill('123');await name.fill('QA Test');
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
  stage='verified settlement';let order;for(let i=0;i<15;i++){const x=await call('order?id='+r.data.id,undefined,cookie);order=x.data.order;if(order?.payment_state==='paid'&&order?.fulfillment_state==='fulfilled')break;await new Promise(r=>setTimeout(r,2000))}
  console.log(sku+' observed order state: '+order?.payment_state+'/'+order?.fulfillment_state);assert.equal(order?.payment_state,'paid');assert.equal(order?.fulfillment_state,'fulfilled');assert.equal(order?.amount_cents,amount);
  const recovered=await call('order-recover',{code});assert.equal(recovered.data.order?.fulfillment_state,'fulfilled');
  console.log(sku+' REAL SANDBOX settlement: '+order.payment_state+'/'+order.fulfillment_state+'; private recovery verified');
  return true;
 }catch(e){console.log(sku+' failed at '+stage+': '+(e.code==='ERR_ASSERTION'?String(e.message).split('\n')[0]:e.name));if(page){console.log(sku+' final origin: '+new URL(page.url()).origin);await safeDiagnostic(page);}return false;}finally{await context?.close().catch(()=>{})}
}
try{
 const result=await pay('GIFT01',friend.cookie,{door:1,body:'QA paid gift',sender:'QA'},199);
 const state=await call(path,undefined,owner.cookie),opened=await call(path+'/open?door=1',undefined,owner.cookie);
 const gifts=opened.data.messages?.filter(m=>m.body==='QA paid gift'&&m.wrapping==='GIFT01')||[];
 console.log('Actual paid gift count: '+gifts.length+'; gift entitlement: '+state.data.owned?.includes('GIFT01'));
 assert.ok(result,'Hosted sandbox gift payment not completed');assert.equal(gifts.length,1);assert.ok(state.data.owned?.includes('GIFT01'));
 console.log('Digital gift delivery exactly once: PASS');
}finally{await browser.close()}
