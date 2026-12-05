// Web Crypto transport for Cloudflare Pages. Wire protocol and default verification
// keys follow Waffo SDK v0.25.0 (signing.ts, http-client.ts, webhooks.ts,
// checkout-authenticated.ts). No third-party crypto, no client-side credentials.
const enc=new TextEncoder(),algorithm={name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'};
const b64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes)));
const from64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const join=(...arrays)=>{const r=new Uint8Array(arrays.reduce((n,a)=>n+a.length,0));let i=0;for(const a of arrays){r.set(a,i);i+=a.length}return r};
function tlv(tag,body){let n=body.length,l=[];while(n>0){l.unshift(n&255);n>>>=8}return join(Uint8Array.of(tag,...(body.length<128?[body.length]:[128+l.length,...l])),body)}
const rsaAlg=Uint8Array.of(48,13,6,9,42,134,72,134,247,13,1,1,1,5,0);
function der(pem,type){if(typeof pem!=='string'||!pem.trim())throw Error('Missing key');const s=pem.replace(/\\r\\n|\\n/g,'\n').trim();const pkcs1=s.includes('BEGIN RSA '+type+' KEY');const raw=from64(s.replace(/-----BEGIN (?:RSA )?(?:PRIVATE|PUBLIC) KEY-----|-----END (?:RSA )?(?:PRIVATE|PUBLIC) KEY-----|\s/g,''));if(!pkcs1)return raw;return type==='PRIVATE'?tlv(48,join(Uint8Array.of(2,1,0),rsaAlg,tlv(4,raw))):tlv(48,join(rsaAlg,tlv(3,join(Uint8Array.of(0),raw))))}
export const importMerchantKey=pem=>crypto.subtle.importKey('pkcs8',der(pem,'PRIVATE'),algorithm,false,['sign']);
export async function signWaffoRequest(key,path,timestamp,body){const hash=b64(await crypto.subtle.digest('SHA-256',enc.encode(body)));return b64(await crypto.subtle.sign(algorithm,key,enc.encode('POST\n'+path+'\n'+timestamp+'\n'+hash)))}
export function edgeClient({merchantId,privateKey,fetch:transport=fetch}){
 const key=importMerchantKey(privateKey);
 async function post(path,body,idempotencyKey){const json=JSON.stringify(body),t=String(Math.floor(Date.now()/1000));const signature=await signWaffoRequest(await key,path,t,json);const headers={'Content-Type':'application/json','X-Merchant-Id':merchantId,'X-Timestamp':t,'X-Signature':signature};if(idempotencyKey)headers['X-Idempotency-Key']=idempotencyKey;
 const res=await transport('https://api.waffo.ai'+path,{method:'POST',headers,body:json,redirect:'manual',signal:AbortSignal.timeout(15000)});if(res.status>=300&&res.status<400)throw Error('Provider redirect rejected');const data=await res.json();if(!res.ok&&!data.errors?.length)throw Error('Provider HTTP failure');return data}
 async function action(path,body,id){const r=await post(path,body,id);if(r.errors?.length||!r.data)throw Error('Provider action rejected');return r.data}
 return {graphql:{query:params=>post('/v1/graphql',params)},auth:{issueSessionToken:params=>action('/v1/actions/auth/issue-session-token',params)},checkout:{authenticated:{create:async(params,opts)=>{const {buyerIdentity,...sessionParams}=params;if(!buyerIdentity||!params.productId)throw Error('Invalid checkout');const [token,session]=await Promise.all([action('/v1/actions/auth/issue-session-token',{productId:params.productId,buyerIdentity}),action('/v1/actions/checkout/create-session',sessionParams,opts?.idempotencyKey)]);if(typeof token.token!=='string'||!token.token||typeof session.sessionId!=='string'||!session.sessionId||typeof session.checkoutUrl!=='string')throw Error('Invalid provider response');const u=new URL(session.checkoutUrl);if(u.origin!=='https://pancake.waffo.ai'||u.username||u.password||u.hash)throw Error('Invalid checkout URL');return {...session,checkoutUrl:session.checkoutUrl+'#token='+token.token}}}}}
}
const publicKeys={"test":"-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAxnmRY6yMMA3lVqmAU6ZG\nb1sjL/+r/z6E+ZjkXaDAKiqOhk9rpazni0bNsGXwmftTPk9jy2wn+j6JHODD/WH/\nSCnSfvKkLIjy4Hk7BuCgB174C0ydan7J+KgXLkOwgCAxxB68t2tezldwo74ZpXgn\nF49opzMvQ9prEwIAWOE+kV9iK6gx/AckSMtHIHpUesoPDkldpmFHlB2qpf1vsFTZ\n5kD6DmGl+2GIVK01aChy2lk8pLv0yUMu18v44sLkO5M44TkGPJD9qG09wrvVG2wp\nOTVCn1n5pP8P+HRLcgzbUB3OlZVfdFurn6EZwtyL4ZD9kdkQ4EZE/9inKcp3c1h4\nxwIDAQAB\n-----END PUBLIC KEY-----","prod":"-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAz+xApdTIb4ua+DgZKQ54\niBsD82ybyhGCLRETONW4Jgbb3A8DUM1LqBk6r/CmTOCHqLalTQHNigvP3R5zkDNX\niRJz6gA4MJ/+8K0+mnEE2RISQzN+Qu65TNd6svb+INm/kMaftY4uIXr6y6kchtTJ\ndwnQhcKdAL2v7h7IFnkVelQsKxDdb2PqX8xX/qwd01iXvMcpCCaXovUwZsxH2QN5\nZKBTseJivbhUeyJCco4fdUyxOMHe2ybCVhyvim2uxAl1nkvL5L8RCWMCAV55LLo0\n9OhmLahz/DYNu13YLVP6dvIT09ZFBYU6Owj1NxdinTynlJCFS9VYwBgmftosSE1U\ndwIDAQAB\n-----END PUBLIC KEY-----"};
export async function verifyEdgeWebhook(raw,header,{mode,publicKey,now=Date.now()}){
 if(!['test','prod'].includes(mode)||typeof header!=='string')throw Error('Invalid webhook environment');
 const fields={};for(const pair of header.split(',')){const i=pair.indexOf('=');if(i<0)continue;const k=pair.slice(0,i).trim();if(k==='t'||k==='v1'){if(fields[k])throw Error('Duplicate signature field');fields[k]=pair.slice(i+1).trim()}}
 const t=fields.t,v1=fields.v1;if(!/^\d{13}$/.test(t||'')||!v1||now-Number(t)>45*60*1000||Number(t)-now>60*1000)throw Error('Invalid webhook timestamp or signature');
 const key=await crypto.subtle.importKey('spki',der(publicKey||publicKeys[mode],'PUBLIC'),algorithm,false,['verify']);
 if(!await crypto.subtle.verify(algorithm,key,from64(v1),enc.encode(t+'.'+raw)))throw Error('Invalid webhook signature');
 return JSON.parse(raw);
}
