// Match the expected support email, including Cloudflare's public HTML email protection encoding.
// Do not accept arbitrary obfuscation placeholders or email-decoding scripts as evidence.
export function containsPublicFact(html,fact){
 if(html.includes(fact))return true;
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fact))return false;
 for(const m of html.matchAll(/\bdata-cfemail=["']([0-9a-f]+)["']/gi)){
  const hex=m[1];if(hex.length<4||hex.length%2!==0)continue;
  const bytes=Buffer.from(hex,'hex'),key=bytes[0];
  const decoded=Buffer.from(bytes.subarray(1).map(n=>n^key)).toString('utf8');
  if(decoded===fact)return true;
 }
 return false;
}
