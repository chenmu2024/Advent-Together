// Owner-approved, short-lived party capability. No cookie or owner credential in the link.
const encoder=new TextEncoder();
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const unhex=s=>Uint8Array.from(s.match(/../g),x=>parseInt(x,16));
const validId=s=>typeof s==='string'&&/^[a-f0-9]{48}$/.test(s);
const keyFor=secret=>crypto.subtle.importKey('raw',encoder.encode('advent-party-v1:'+secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
const payload=(id,expires,nonce)=>encoder.encode('advent-party-v1:'+id+':'+expires+':'+nonce);
export const PARTY_TTL=60*60*1000;
export async function issuePartyToken(id,secret,now=Date.now()){
 if(!validId(id)||typeof secret!=='string'||!(/^[a-f0-9]{64}$/.test(secret)))throw Error('Invalid party capability');
 const expires=now+PARTY_TTL,nonce=hex(crypto.getRandomValues(new Uint8Array(16)));
 return expires+'.'+nonce+'.'+hex(await crypto.subtle.sign('HMAC',await keyFor(secret),payload(id,expires,nonce)));
}
export async function verifyPartyToken(value,id,secret,now=Date.now()){
 if(!validId(id)||typeof value!=='string'||typeof secret!=='string'||!(/^[a-f0-9]{64}$/.test(secret)))return false;
 const m=value.match(/^(\d{13})\.([a-f0-9]{32})\.([a-f0-9]{64})$/);if(!m)return false;
 const expires=Number(m[1]);if(expires<=now||expires>now+PARTY_TTL)return false;
 return crypto.subtle.verify('HMAC',await keyFor(secret),unhex(m[3]),payload(id,expires,m[2]));
}
