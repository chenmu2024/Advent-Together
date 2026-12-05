// Official public test credentials, used only on the isolated sandbox branch.
import {TEST_ORIGIN,testDbVerified} from './test-environment.mjs';
const DUMMY_SITE='1x00000000000000000000AA';
const DUMMY_SECRET='1x0000000000000000000000000000000AA';
export async function isolatedTurnstile(env,request){
 return env.APP_ENV==='test'&&env.TURNSTILE_TEST_MODE==='true'&&new URL(request.url).origin===TEST_ORIGIN&&await testDbVerified(env.DB);
}
export const testTurnstileSite=DUMMY_SITE;
// Fail closed and return only safe, classified errors; never disclose tokens or secrets.
export async function verifyTurnstile(env,body,request,fetcher=fetch){
 if(env.ALLOW_UNPROTECTED_DEV==='true')return null;
 const error=(code,message,status)=>({code,message,status});
 const testing=await isolatedTurnstile(env,request);
 const secret=testing?DUMMY_SECRET:typeof env.TURNSTILE_SECRET==='string'?env.TURNSTILE_SECRET.trim():'';
 if(!secret)return error('TURNSTILE_NOT_CONFIGURED','Security service is not configured. Please contact support.',503);
 const t=body.turnstileToken;
 if(typeof t!=='string'||!t.trim()||t.length>2048)return error('TURNSTILE_REQUIRED','Complete the security check before submitting.',403);
 let result;
 const data=JSON.stringify({secret,response:t,idempotency_key:crypto.randomUUID()});
 for(let attempt=0;attempt<3;attempt++){
  try{
   const res=await fetcher('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',headers:{'Content-Type':'application/json'},body:data,redirect:'manual',signal:AbortSignal.timeout(5000)});
   if(!res.ok)throw Error('provider unavailable');
   result=await res.json();
   if(!result||typeof result.success!=='boolean')throw Error('invalid response');
   if(!result['error-codes']?.includes('internal-error'))break;
  }catch{result=null}
 }
 if(!result)return error('TURNSTILE_UNAVAILABLE','Security verification service did not respond. Please try again.',503);
 const codes=Array.isArray(result?.['error-codes'])?result['error-codes']:[];
 if(codes.includes('missing-input-secret')||codes.includes('invalid-input-secret'))return error('TURNSTILE_SECRET_INVALID','Security service configuration is invalid. Please contact support.',503);
 if(result?.success===true){
  if(String(result.hostname||'').toLowerCase()!==(testing?'example.com':new URL(request.url).hostname.toLowerCase()))return error('TURNSTILE_HOSTNAME_MISMATCH','Security check is not configured for this website address. Please contact support.',503);
  return null;
 }
 if(codes.includes('timeout-or-duplicate'))return error('TURNSTILE_EXPIRED','The security check expired or was already used. Please complete the new check and try again.',403);
 if(codes.includes('internal-error'))return error('TURNSTILE_UNAVAILABLE','Security service is temporarily unavailable. Please try again later.',503);
 return error('TURNSTILE_REJECTED','Security check could not be verified. Please complete the new check and try again.',403);
}
