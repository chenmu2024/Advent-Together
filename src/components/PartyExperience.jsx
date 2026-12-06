import React,{useEffect,useState} from 'react';
import {api,copy,randomKey} from './ClientCommon.jsx';
import {addDays} from '../../shared/calendar.mjs';
import {calendarLocation,invitationPath} from '../../shared/calendar-links.mjs';

export function PartyInvite({id}){
 const [url,setUrl]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 async function generate(){setBusy(true);setNotice('');setUrl('');try{const r=await api('calendar/'+id+'/party-link',{});setUrl(location.origin+invitationPath(id)+'#party='+r.token);setNotice('Party invitation ready. It expires in one hour.')}catch(e){setNotice(e.message)}finally{setBusy(false)}}
 return <details className="party-help"><summary>Host a pass-the-phone party</summary><p>Generate a one-hour invitation for a separate private browser or a dedicated guest device. Each participant sends one free wish and passes the blank form to the next person. Never hand around your signed-in owner browser or private recovery code.</p><button type="button" className="secondary" disabled={busy} onClick={generate}>{busy?'Preparing…':'Generate party invitation'}</button>{url&&<><label>Party invitation (expires in one hour)<input readOnly value={url} onFocus={e=>e.target.select()}/></label><button type="button" className="secondary" onClick={async()=>{await copy(url);setNotice('Party invitation copied or shown. Open it in a separate private browser.')}}>Copy party invitation</button></>}{notice&&<p role="status">{notice}</p>}</details>
}

export function PartyEntry({Calendar}){
 const [route,setRoute]=useState(null);
 useEffect(()=>{const hash=location.hash;const loc=calendarLocation(location.pathname,location.search);setRoute(loc.friend&&hash.startsWith('#party=')?{id:loc.id,token:hash.slice(7)}:{normal:true})},[]);
 if(!route)return <div className="panel" role="status">Opening the little doors…</div>;
 if(route.normal)return <Calendar/>;
 if(!route.id)return <div className="panel" role="alert">Invalid party invitation. Ask the calendar owner for a new link.</div>;
 return <PartyGuest id={route.id} token={route.token}/>;
}
function PartyGuest({id,token}){
 const [data,setData]=useState(null),[door,setDoor]=useState(''),[name,setName]=useState(''),[anonymous,setAnonymous]=useState(false),[body,setBody]=useState(''),[busy,setBusy]=useState(false),[pending,setPending]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const counts=Object.fromEntries((data?.counts||[]).map(x=>[x.door,x.count]));
 const options=data?Array.from({length:data.calendar.days},(_,i)=>i).filter(i=>(counts[i]||0)<(data.calendar.multi?30:1)):[];
 async function refresh(signal){try{const r=await api('calendar/'+id+'/party-info',{partyToken:token},signal);if(!signal?.aborted){setData(r);setError('')}}catch(e){if(!signal?.aborted){setData(null);setError(e.message)}}}
 useEffect(()=>{const c=new AbortController();refresh(c.signal);return()=>c.abort()},[id,token]);
 async function send(e){e.preventDefault();if(busy||(!pending&&(!body.trim()||door==='')))return;const payload=pending||{partyToken:token,requestKey:randomKey(),door:Number(door),sender:name,anonymous,body};setPending(payload);setBusy(true);setError('');setNotice('');
  try{await api('calendar/'+id+'/party-message',payload);setPending(null);setBody('');setName('');setAnonymous(false);setDoor('');setNotice('Wish delivered! Pass the device to the next friend.');await refresh()}catch(e){setError(e.message||'Could not confirm delivery.');if([400,403,409,429].includes(e.status))setPending(null)}finally{setBusy(false)}
 }
 return <section className="panel party-mode"><div className="party-banner"><span className="party-emblem" aria-hidden="true">✦</span><div className="eyebrow">PRIVATE PARTY MODE</div><span>One phone · many little surprises</span></div><h2>{data?'Leave a wish for '+data.calendar.name:'Pass the phone, share a little kindness'}</h2><p>Use a separate private browser without a calendar session. One free note per turn. After sending, the form clears and the next participant can choose a date. You cannot edit or recover a party note afterward. No purchases or private calendar contents are available here.</p>{error&&<p role="alert" className="error">{error}</p>}{notice&&<p role="status" className="notice party-delivered">{notice}</p>}{data&&<>{!options.length&&!pending?<p>All available doors are filled. Ask the owner to enable multiple notes if appropriate.</p>:<form autoComplete="off" onSubmit={send}><fieldset disabled={busy||!!pending}><label>Choose a date<select required value={door} onChange={e=>setDoor(e.target.value)}><option value="">Select a door</option>{options.map(i=><option key={i} value={i}>Door {i+1} · {addDays(data.calendar.start_date,i)}</option>)}</select></label><label>Your name<input maxLength={60} disabled={anonymous} value={name} onChange={e=>setName(e.target.value)} autoComplete="off"/></label><label className="inline-check"><input type="checkbox" checked={anonymous} onChange={e=>setAnonymous(e.target.checked)}/> Send anonymously</label><label className="wish-stationery ivory">Private party wish<textarea required maxLength={500} value={body} onChange={e=>setBody(e.target.value)} autoComplete="off"/></label><small>{body.length}/500</small></fieldset>{pending&&<p>Delivery has not been confirmed. Retry the same wish before passing the device.</p>}<button type="submit" className="primary" disabled={busy||(!pending&&(!body.trim()||door===''||!options.includes(Number(door))))}>{busy?'Sending…':pending?'Retry same wish':'Send free party wish'}</button></form>}</>}{!data&&!busy&&<button className="secondary" type="button" onClick={()=>refresh()}>Retry opening party invitation</button>}<small>When the gathering is finished, close the private browser window. Ask the owner for a new link if this invitation expires.</small></section>
}
