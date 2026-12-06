import {chromium,webkit} from 'playwright';
const engine=process.env.E2E_ENGINE==='webkit'?'webkit':'chromium';
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import fs from 'node:fs';
import {compactInvitationCode,invitationDoor,invitationPath} from '../shared/calendar-links.mjs';
import {notePrompts,noteCategories} from '../shared/note-prompts.mjs';
assert.equal(new Set(Object.values(notePrompts).flat()).size,120);assert.equal(noteCategories.length,6);assert.ok(Object.values(notePrompts).every(v=>v.length===20));for(const query of ['?door=0','?door=32','?door=1&door=2','?door=1.5','?door=3'])assert.equal(invitationDoor(query,2),null);assert.equal(invitationDoor('?door=2',2),1);
import {gifts} from '../shared/catalog.mjs';
import {sceneSpecs} from '../shared/gift-scenes.mjs';
const origin='http://127.0.0.1:8788';
const persist='.wrangler/e2e-only-'+engine;
const wrangler='./node_modules/.bin/wrangler';
const migration=spawnSync(wrangler,['d1','migrations','apply','advent-together','--local','--persist-to',persist],{stdio:'inherit',env:{...process.env,CI:'true'}});
assert.equal(migration.status,0,'Local D1 migrations failed');
const server=spawn(wrangler,['pages','dev','dist','--ip','127.0.0.1','--port','8788','--persist-to',persist],{stdio:'inherit',env:{...process.env,CI:'true'}});
let browser,p,g;
try{
 for(let i=0;i<60;i++){try{const r=await fetch(origin+'/api/config');if(r.ok&&(await r.json()).humanVerificationRequired===false)break}catch{}if(i===59)throw Error('Local server did not start with rate-limited configuration');await new Promise(r=>setTimeout(r,1000))}
 browser=await (engine==='webkit'?webkit:chromium).launch({headless:true});
 const owner=await browser.newContext({viewport:{width:1440,height:1000},timezoneId:'UTC'});
 const guest=await browser.newContext({viewport:{width:engine==='webkit'?375:390,height:844},timezoneId:'UTC',isMobile:true,hasTouch:true});
 p=await owner.newPage();g=await guest.newPage();
 const errors=[];for(const page of [p,g])page.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/');
 await p.waitForFunction(()=>document.querySelectorAll('astro-island[ssr]').length===0);
 await p.locator('[data-native-creator][data-ready=true]').waitFor();assert.equal(await p.locator('[data-customize]').getAttribute('open'),null);assert.equal(await p.locator('[data-customize] img[src]').count(),0);await p.getByText('Customize dates and theme',{exact:true}).click();await p.waitForFunction(()=>Array.from(document.querySelectorAll('[data-customize] img')).every(img=>img.hasAttribute('src')));await p.getByRole('button',{name:'Winter Village',exact:true}).click();assert.equal(await p.getByRole('button',{name:'Winter Village',exact:true}).getAttribute('aria-pressed'),'true');await p.getByRole('button',{name:'Classic Christmas',exact:true}).click();await p.getByLabel('Your first name or nickname').fill('E2E Jamie');
 await p.getByRole('button',{name:'Custom',exact:true}).click();
 await p.getByLabel('Start date').fill(new Date().toISOString().slice(0,10));
 await p.getByLabel('Number of days').fill('2');
 await p.getByLabel('Your first name or nickname').fill('E2E Jamie');
 await p.waitForFunction(()=>{const form=document.querySelector('form.create-card');return form?.checkValidity()&&form.querySelector('button.primary')?.disabled===false});
 const createResponse=p.waitForResponse(r=>r.url().endsWith('/api/create')&&r.request().method()==='POST');await p.getByRole('button',{name:'Create my free calendar'}).click();assert.equal((await createResponse).status(),201);
 await p.getByText('YOUR CALENDAR IS READY').waitFor();
 const path=await p.getByRole('link',{name:'Preview as a friend'}).getAttribute('href');
 assert.match(path,/^\/c\/[a-f0-9]{48}$/);
 await p.getByRole('link',{name:'Open my calendar'}).click();
 await p.getByText('✦ YOUR PRIVATE CALENDAR',{exact:true}).waitFor();await p.getByLabel('Maximum dates per friend').fill('4');await p.getByRole('button',{name:'Save settings'}).click();await p.getByText('Settings saved.').waitFor();
 const management=p.url();
 await p.getByText('Calendar reminders (.ics)',{exact:true}).click();await p.getByLabel('Daily reminder time').fill('09:15');const reminderDownload=p.waitForEvent('download');await p.getByRole('button',{name:'Download reminders',exact:true}).click();const ics=await reminderDownload;assert.equal(ics.suggestedFilename(),'advent-reminders.ics');const icsText=fs.readFileSync(await ics.path(),'utf8');assert.equal((icsText.match(/BEGIN:VEVENT/g)||[]).length,2);assert.match(icsText,/DTSTART:\d{8}T091500Z/);assert.ok(!icsText.includes('E2E Jamie'));
 const share=p.locator('.share').first();for(const [label,host] of [['WhatsApp','wa.me'],['Facebook','www.facebook.com']]){const u=new URL(await share.getByRole('link',{name:label,exact:true}).getAttribute('href'));assert.equal(u.hostname,host);assert.ok(decodeURIComponent(u.search).includes(path));assert.ok(!decodeURIComponent(u.search).includes('/recover'));}
 await share.getByLabel('Invite for').selectOption('1');assert.ok(decodeURIComponent(new URL(await share.getByRole('link',{name:'WhatsApp',exact:true}).getAttribute('href')).search).includes(path+'?door=2'));await share.getByLabel('Invite for').selectOption('');await share.getByText('Link blocked in a chat or Story?',{exact:true}).click();assert.equal(await share.locator('.invite-fallback code').innerText(),compactInvitationCode(path.split('/').at(-1)));await share.getByRole('button',{name:'Copy invitation message with code',exact:true}).waitFor();
 await share.getByRole('button',{name:'Invitation QR'}).click();await share.getByRole('img',{name:'Invitation QR code'}).waitFor();assert.match(await share.getByRole('img',{name:'Invitation QR code'}).getAttribute('src'),/^data:image\/png/);
 const storyDownload=p.waitForEvent('download');await share.getByRole('button',{name:'Download Story',exact:true}).click();const story=await storyDownload;assert.match(story.suggestedFilename(),/^advent-invitation\.png$/);
 // Verify the actual exported PNG contains the expected invitation-only QR
 // modules and quiet zone, not merely that a download was triggered.
 const QR=(await import('qrcode')).default,matrix=QR.create(origin+path,{errorCorrectionLevel:'M'}).modules;
 const expected=Array.from({length:matrix.size},(_,row)=>Array.from({length:matrix.size},(_,col)=>!!matrix.get(row,col)));
 const encoded=fs.readFileSync(await story.path()).toString('base64');
 const pixels=await p.evaluate(async({encoded,expected})=>{
  const im=new Image();im.src='data:image/png;base64,'+encoded;await im.decode();const canvas=document.createElement('canvas');canvas.width=im.width;canvas.height=im.height;const ctx=canvas.getContext('2d');ctx.drawImage(im,0,0);const n=expected.length,q=4,m=Math.floor(320/(n+2*q)),left=Math.floor((1080-(n+2*q)*m)/2);let mismatches=0;
  for(let row=-q;row<n+q;row++)for(let col=-q;col<n+q;col++){const black=row>=0&&col>=0&&row<n&&col<n&&expected[row][col];const v=black?0:255;const d=ctx.getImageData(left+(col+q)*m+Math.floor(m/2),1160+(row+q)*m+Math.floor(m/2),1,1).data;if(d[0]!==v||d[1]!==v||d[2]!==v||d[3]!==255)mismatches++;}
  return {width:im.width,height:im.height,mismatches};
 },{encoded,expected});
 assert.deepEqual(pixels,{width:1080,height:1920,mismatches:0});console.log(engine+' Story PNG invitation QR modules and quiet zone verified');
 fs.mkdirSync('test-artifacts',{recursive:true});fs.copyFileSync(await story.path(),'test-artifacts/'+engine+'-invitation-story.png');
 await p.getByRole('link',{name:'Preview as a friend'}).click();
 await p.getByText('Friend preview · Your own calendar').waitFor();
 await p.getByRole('button',{name:/Door 1, empty/}).click();assert.ok(await p.locator('.door[data-door-state]').count()>0);
 await p.getByLabel('Your secret message').waitFor();
 assert.equal(await p.getByRole('button',{name:'Send free surprise'}).count(),0);
 await g.goto(origin+'/join/');await g.waitForFunction(()=>document.querySelectorAll('astro-island[ssr]').length===0);await g.getByLabel('Invitation code or link').fill(compactInvitationCode(path.split('/').at(-1)));await g.getByRole('button',{name:'Open calendar'}).click();await g.waitForURL(origin+path);await g.getByRole('button',{name:'Save friend’s calendar'}).waitFor();await g.waitForLoadState('networkidle');
 await g.goto(origin+path+'?door=1');await g.getByText(/Your friend invited you to fill door 1/).waitFor();await g.getByRole('button',{name:'Save friend’s calendar'}).click();await g.getByText('Saved on this browser only.').waitFor();await g.getByRole('button',{name:'Leave a wish',exact:false}).first().click();
 await g.getByLabel('Your name',{exact:true}).fill('E2E Friend');
 await g.getByText('Make it personal · doodle or song',{exact:true}).click();const doodle=g.locator('.doodle-tools canvas');await doodle.focus();await doodle.press('Space');await g.getByRole('button',{name:'Add doodle to wish'}).click();assert.match(await g.getByLabel('Your secret message').inputValue(),/A little doodle:/);await g.getByLabel('Song link (optional)').fill('https://youtu.be/dQw4w9WgXcQ?si=tracking');await g.getByRole('button',{name:'Add song to wish'}).click();assert.match(await g.getByLabel('Your secret message').inputValue(),/A song for you: https:\/\/www.youtube.com\/watch\?v=dQw4w9WgXcQ/);await g.getByLabel('Your secret message').fill('A private test wish.');
 await g.getByRole('button',{name:'Preview a magical gift'}).click();
 assert.equal(await g.locator('.gift-mini-grid button').count(),12);assert.equal(await g.locator('.gift-suggestions button').count(),3);assert.ok(await g.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Mobile gift selector overflow');await g.locator('.gift-mini-grid').getByRole('button',{name:/Magic Snow Globe/}).click();assert.equal(await g.locator('.gift-mini-grid').getByRole('button',{name:/Magic Snow Globe/}).getAttribute('aria-pressed'),'true');await g.getByRole('button',{name:'Skip wrapping'}).click();await g.locator('.draft-preview').getByText('A private test wish.',{exact:true}).waitFor();await g.getByRole('button',{name:'Shake the snow globe'}).click();await g.getByText('Snow drifts around the tiny forest').waitFor();await g.getByRole('button',{name:'Shake the snow globe'}).click();assert.equal(await g.locator('[data-gift-scene="globe"]').getAttribute('data-scene-step'),'1');await g.getByRole('button',{name:'Signature',exact:true}).click();assert.equal(await g.locator('.gift-mini-grid button').count(),2);assert.match(await g.locator('.selected-gift-summary > strong').innerText(),/Magic Snow Globe.*5.99/);await g.getByText('Your selected gift remains',{exact:false}).waitFor();await g.locator('.gift-mini-grid').getByRole('button',{name:/Christmas Miracle/}).click();assert.match(await g.locator('.selected-gift-summary > strong').innerText(),/Christmas Miracle.*19.99/);await g.getByRole('button',{name:'Skip wrapping'}).click();await g.getByRole('button',{name:'Light the Christmas village'}).click();await g.getByText('ACT II · THE CELEBRATION').waitFor();await g.getByRole('button',{name:'Celebrate the miracle'}).click();await g.getByText('ACT III · CHRISTMAS MIRACLE').waitFor();assert.equal(await g.getByRole('button',{name:'Send free surprise'}).count(),0);
 await g.getByRole('button',{name:'Classic surprise · Free'}).click();await g.getByRole('button',{name:'Send free surprise'}).click();
 await g.getByText('Your surprise is safely tucked away!',{exact:false}).waitFor();await g.getByRole('heading',{name:'You filled door 1!'}).waitFor();await g.getByRole('link',{name:'Create my own free calendar'}).waitFor();await g.getByText(/door 1, but it is no longer available/).waitFor();
 await g.getByText('1 of 2 doors filled',{exact:false}).waitFor();await g.goto(origin+'/my-calendars/');await g.getByRole('heading',{name:'Saved friends’ calendars'}).waitFor();await g.getByRole('link',{name:'E2E Jamie →'}).waitFor();await g.getByRole('button',{name:'Clear saved invitations'}).click();await g.getByText('No saved invitations yet.').waitFor();
 await p.goto(management);await p.getByText('1 of 2 doors filled',{exact:false}).waitFor();
 await p.getByRole('button',{name:/Door 1, filled/}).click();
 await p.getByRole('button',{name:'Unwrap your surprise',exact:false}).click();
 await p.getByText('A private test wish.').waitFor();await p.getByRole('button',{name:/Love it/}).click();await p.getByText('Your thanks is saved.',{exact:false}).waitFor();await p.getByRole('button',{name:'Open my gift collection'}).click();await p.getByRole('heading',{name:'My Gift Collection'}).waitFor();await p.getByText('No unlocked premium gifts yet.',{exact:false}).waitFor();await g.goto(origin+path);await g.getByText('Recipient thanked you:',{exact:false}).waitFor();
 const id=path.split('/').at(-1);
 const locked=await owner.request.get(origin+'/api/calendar/'+id+'/open?door=1');assert.equal(locked.status(),403);
 const forbidden=await guest.request.get(origin+'/api/calendar/'+id+'/open?door=0');assert.equal(forbidden.status(),403);
 // Dedicated party browser: no owner or regular guest session is accepted.
 const post=(context,path,data)=>context.request.post(origin+'/api/'+path,{headers:{Origin:origin},data});
 const partyStart=new Date(Date.now()-86400000).toISOString().slice(0,10);
 const partyCal=await post(owner,'create',{name:'E2E Party',timezone:'UTC',mode:'custom',start:partyStart,days:2,theme:'classic',relationship:'group',multi:true,perGuest:1});assert.equal(partyCal.status(),201);
 const partyId=(await partyCal.json()).id,partyApi='calendar/'+partyId+'/';
 assert.equal((await post(guest,partyApi+'party-link',{})).status(),403);
 const invite=await post(owner,partyApi+'party-link',{});assert.equal(invite.status(),200);const partyToken=(await invite.json()).token;
 assert.equal((await post(owner,partyApi+'party-info',{partyToken})).status(),403);
 assert.equal((await post(guest,partyApi+'party-info',{partyToken})).status(),403);
 const partyContext=await browser.newContext({viewport:{width:390,height:844},timezoneId:'UTC',isMobile:true,hasTouch:true});
 const partyPage=await partyContext.newPage();partyPage.on('pageerror',e=>errors.push(e.message));
 assert.equal((await post(partyContext,'calendar/'+id+'/party-info',{partyToken})).status(),403);
 assert.equal((await post(partyContext,partyApi+'party-info',{partyToken:partyToken+'x'})).status(),403);
 assert.equal((await post(partyContext,partyApi+'party-message',{partyToken:'invalid',door:0,body:'Forbidden',requestKey:'a'.repeat(48)})).status(),403);
 const firstParty={partyToken,door:0,sender:'Party friend one',body:'First party wish',requestKey:'b'.repeat(48)};
 assert.equal((await post(partyContext,partyApi+'party-message',firstParty)).status(),201);
 const replay=await post(partyContext,partyApi+'party-message',firstParty);assert.equal(replay.status(),200);assert.equal((await replay.json()).replayed,true);
 assert.equal((await post(partyContext,partyApi+'party-message',{...firstParty,body:'Changed after delivery'})).status(),409);
 assert.equal((await partyContext.cookies()).filter(c=>c.name==='at_session').length,0);
 await partyPage.goto(origin+invitationPath(partyId)+'#party='+partyToken);
 await partyPage.locator('.party-banner').waitFor();await partyPage.getByLabel('Choose a date').selectOption('0');assert.equal(await partyPage.locator('.wish-stationery textarea').count(),1);
 await partyPage.getByLabel('Your name',{exact:true}).fill('Party friend two');
 const creative='Second party wish\n\nA little doodle:\n'+Array.from({length:8},(_,i)=>i===0?'■'+ '□'.repeat(11):'□'.repeat(12)).join('\n')+'\n\nA song for you: https://www.youtube.com/watch?v=dQw4w9WgXcQ';
 await partyPage.getByLabel('Private party wish').fill(creative);
 await partyPage.getByRole('button',{name:'Send free party wish'}).click();
 await partyPage.getByText('Wish delivered! Pass the device to the next friend.').waitFor();
 assert.equal(await partyPage.getByLabel('Private party wish').inputValue(),'');
 assert.equal(await partyPage.getByLabel('Your name',{exact:true}).inputValue(),'');
 assert.equal((await partyContext.cookies()).filter(c=>c.name==='at_session').length,0);
 assert.equal((await partyContext.request.get(origin+'/api/'+partyApi+'open?door=0')).status(),403);
 assert.deepEqual((await (await partyContext.request.get(origin+'/api/'+partyApi+'own-messages')).json()).messages,[]);
 const partyOpened=await owner.request.get(origin+'/api/'+partyApi+'open?door=0');assert.equal(partyOpened.status(),200);
 const partyNotes=(await partyOpened.json()).messages;assert.equal(partyNotes.length,2);assert.ok(partyNotes.some(m=>m.body===creative));
 await p.goto(origin+'/my-calendar/?id='+partyId);await p.getByRole('heading',{name:'All 2 dates are unlocked.'}).waitFor();await p.getByRole('button',{name:'Celebrate the countdown'}).click();await p.getByRole('heading',{name:'Little moments, lasting memories.'}).waitFor();assert.equal(await p.locator('.final-stars i').count(),12);
 await partyPage.waitForLoadState('networkidle');await partyContext.close();
 console.log(engine+' party owner authorization, token scope, replay, separate guest identities, private-note protection, creative delivery and closing celebration verified');
 // Local emulator only: concurrent reads and a single-slot write contention test.
 const call=async(path,body)=>fetch(origin+'/api/'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const testCal=await call('create',{name:'Local capacity test',timezone:'UTC',mode:'custom',start:new Date().toISOString().slice(0,10),days:2,theme:'classic',relationship:'friends',multi:false});assert.equal(testCal.status,201);const testId=(await testCal.json()).id;
 const started=Date.now(),reads=await Promise.all(Array.from({length:60},()=>fetch(origin+'/api/calendar/'+testId)));assert.ok(reads.every(x=>x.status===200));console.log('60 concurrent local calendar reads completed in '+(Date.now()-started)+' ms');
 const writes=await Promise.all(Array.from({length:12},(_,i)=>call('calendar/'+testId+'/message',{door:0,body:'Local test '+i})));assert.equal(writes.filter(x=>x.status===201).length,1);assert.equal(writes.filter(x=>x.status===409).length,11);console.log('12 concurrent local writes: exactly one delivery, 11 conflicts');
 await g.goto(origin+'/demo/');await g.getByText('Explore all ten original themes').waitFor();await g.getByRole('button',{name:'Christmas Village',exact:true}).click();
 await g.locator('.calendar-board.village').waitFor();assert.equal(await g.locator('.calendar-board.village').count(),1);for(const [label,theme] of [['Golden Calendar','gold'],['Crystal Palace','crystal'],['Christmas Village','village'],['Royal Edition','royal']]){await g.getByRole('button',{name:label,exact:true}).click();await g.locator('.calendar-board [data-premium-scene="'+theme+'"]').waitFor();assert.ok(await g.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Theme overflow '+theme)}
 // All product previews and local PNG fixture exports; never create checkout.
 fs.mkdirSync('test-artifacts',{recursive:true});
 await g.goto(origin+'/gift-shop/');await g.waitForFunction(()=>document.querySelectorAll('astro-island[ssr]').length===0);
 for(const gift of gifts){
  const item=g.locator('.catalog article').filter({has:g.getByRole('heading',{name:gift.name,exact:true})});await item.getByRole('button',{name:'Preview '+gift.name,exact:true}).click();
  const region=g.getByRole('region',{name:'Product preview'});assert.equal(await region.getByRole('link',{name:'Open a friend’s invitation to send this gift →'}).getAttribute('href'),'/join/');await region.locator('[data-parcel="'+sceneSpecs[gift.art].parcel+'"]').waitFor();
  await region.getByRole('button',{name:'Skip wrapping'}).click();const scene=region.locator('[data-gift-scene="'+gift.art+'"]');await scene.waitFor();assert.equal(await scene.locator('svg[data-art-edition="studio"]').count(),1);assert.equal(await item.locator('svg[data-art-edition="studio"]').count(),1);
  if(gift.art==='aurora'){await scene.getByLabel('Shape the northern lights').fill('100')}else for(let n=0;n<sceneSpecs[gift.art].steps;n++)await scene.locator('.gift-interact').click();
  assert.equal(await scene.getAttribute('data-scene-step'),String(sceneSpecs[gift.art].steps));assert.ok(await g.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Gift overflow '+gift.sku);
  await scene.screenshot({path:'test-artifacts/'+engine+'-'+gift.sku+'.png',animations:'disabled'});
  if(gift.art==='star')await g.keyboard.press('Escape');else await region.getByRole('button',{name:'Close preview'}).click();await region.waitFor({state:'hidden'});
 }
 await g.goto(origin+'/premium-calendars/');await g.getByRole('heading',{name:'Choose an upgrade for your calendar',exact:true}).waitFor();await g.locator('.catalog article button').first().click();const upgradeDialog=g.getByRole('region',{name:'Product preview'});assert.equal(await upgradeDialog.getByRole('link',{name:'Open my calendar to choose this upgrade →'}).getAttribute('href'),'/my-calendars/');await upgradeDialog.getByRole('button',{name:'Close preview'}).click();await upgradeDialog.waitFor({state:'hidden'});console.log(engine+' all 12 original gift previews, parcels, interactions, owner upgrade routing and mobile screenshots passed');
 await p.goto(management);await p.getByText('✦ YOUR PRIVATE CALENDAR',{exact:true}).waitFor();
 let fixtureGifts=gifts.map((gift,i)=>({id:'fixture-'+i,door:0,sender_name:'Local test sender',wrapping:gift.sku}));await p.route(origin+'/api/calendar/'+id+'/collection',r=>r.fulfill({json:{gifts:fixtureGifts}}));
 await p.getByRole('button',{name:'Open my gift collection'}).click();const collection=p.locator('.gift-collection');await collection.waitFor();
 for(const gift of gifts){await collection.locator('.collection-tile').filter({hasText:gift.name}).click();await collection.getByRole('button',{name:'Skip wrapping'}).click();const download=p.waitForEvent('download');await collection.getByRole('button',{name:gift.tier==='signature'?'Download HD gift keepsake':'Download gift card',exact:true}).click();const result=await download;const filename='test-artifacts/'+engine+'-card-'+gift.sku+'.png';await result.saveAs(filename);const png=fs.readFileSync(filename);assert.equal(png.readUInt32BE(16),gift.tier==='signature'?2160:1080);assert.equal(png.readUInt32BE(20),gift.tier==='signature'?2700:1350);assert.ok(png.length>10000)}
 await collection.locator('.private-card summary').click();await collection.getByLabel('Add my own dedication').check();await collection.getByLabel('Private dedication (optional)').fill('Local private keepsake');const privateDownload=p.waitForEvent('download');await collection.getByRole('button',{name:'Download private copy'}).click();assert.match((await privateDownload).suggestedFilename(),/^private-gift-/);fixtureGifts=[];await p.evaluate(()=>window.dispatchEvent(new Event('focus')));await collection.getByText('No unlocked premium gifts yet.',{exact:false}).waitFor();assert.equal(await collection.locator('.collection-tile').count(),0);
 await p.unroute(origin+'/api/calendar/'+id+'/collection');
 console.log(engine+' all 12 actual PNG exports verified using a local UI collection fixture');
 await g.goto(origin+'/help/');await g.getByText('I paid but cannot find my gift',{exact:true}).click();assert.equal(await g.getByRole('link',{name:'Check an order',exact:false}).getAttribute('href'),'/orders/');await g.goto(origin+'/advent-calendar-note-ideas/');await g.getByLabel('Choose a relationship or occasion').selectOption('newyear');assert.equal(await g.locator('.idea-list button').count(),20);assert.equal(await g.getByLabel('Editable wish').inputValue(),notePrompts.newyear[0]);await g.getByRole('button',{name:'Another prompt'}).click();assert.equal(await g.getByLabel('Editable wish').inputValue(),notePrompts.newyear[1]);await g.goto(origin+'/christmas-messages-for-friends/');await g.waitForFunction(()=>document.querySelectorAll('astro-island[ssr]').length===0);await g.getByLabel('Tone').selectOption('funny');await g.getByLabel('Recipient (optional)').fill('Casey');await g.getByRole('button',{name:'Generate a wish'}).click();assert.match(await g.getByLabel('Editable wish').inputValue(),/^Casey,/);
 await g.goto(origin+'/demo/');await g.getByText('Explore all ten original themes').waitFor();await g.getByRole('button',{name:'Christmas Village',exact:true}).click();await g.locator('.calendar-board.village').waitFor();
 for(const width of [360,390,430]){await g.setViewportSize({width,height:844});for(const page of ['/','/gift-shop/','/demo/']){await g.goto(origin+page);await g.waitForFunction(()=>document.querySelectorAll('astro-island[ssr]').length===0);assert.ok(await g.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),page+' overflow at '+width);await g.waitForLoadState('networkidle')}}await g.emulateMedia({reducedMotion:'reduce'});await g.goto(origin+'/demo/');await g.getByRole('button',{name:'Christmas Village',exact:true}).click();await g.locator('.calendar-board.village').waitFor();await g.locator('.calendar-board .door[data-door-state]').first().waitFor();assert.equal(await g.locator('.calendar-board .door[data-door-state]').count(),24);assert.ok(await g.locator('.door-state-label').count()===24);await g.goto(origin+'/gift-shop/');await g.getByRole('button',{name:'Preview Golden Star',exact:true}).click();const reducedGift=g.locator('.product-dialog[open]');await reducedGift.waitFor();await reducedGift.getByRole('button',{name:'Unwrap preview',exact:false}).click();await reducedGift.locator('[data-gift-scene="star"]').waitFor();assert.equal(await reducedGift.locator('.letter-unfold').evaluate(el=>getComputedStyle(el).animationName),'none');await g.keyboard.press('Escape');console.log(engine+' 360/390/430px layout, door states, reduced-motion reveal and invitation shares verified');
 fs.mkdirSync('test-artifacts',{recursive:true});
 await p.screenshot({path:'test-artifacts/'+engine+'-owner-desktop.png',fullPage:true});
 await g.screenshot({path:'test-artifacts/'+engine+'-demo-mobile.png',fullPage:true});
 assert.deepEqual(errors,[]);
 console.log(engine+' local browser + D1 invitation, owner preview, guest note, unwrap and date-privacy regression passed');
}catch(e){fs.mkdirSync('test-artifacts',{recursive:true});for(const [name,page] of [['owner',p],['guest',g]]){if(page)try{await page.screenshot({path:'test-artifacts/failure-'+name+'.png',fullPage:true});console.log(name+' form diagnostics: '+JSON.stringify(await page.locator('form').evaluateAll(forms=>forms.map(f=>({valid:f.checkValidity(),invalid:Array.from(f.querySelectorAll(':invalid')).map(x=>({type:x.type,validation:x.validationMessage})),submitDisabled:f.querySelector('button.primary')?.disabled})))))}catch{}}throw e}finally{await browser?.close();server.kill('SIGTERM')}
