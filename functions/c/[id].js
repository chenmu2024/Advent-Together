// Keep shared links stable; never silently serve the homepage for an invitation.
export async function onRequestGet({request,env,params}){
 const id=params.id;
 const headers={'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'};
 if(typeof id!=='string'||!/^[a-f0-9]{48}$/.test(id))return new Response('Invalid invitation link. Visit /join to enter a valid code.',{status:404,headers});
 const target=new URL('/c/',request.url);
 try{
  const asset=await env.ASSETS.fetch(target);
  if(asset.ok&&asset.headers.get('content-type')?.includes('text/html')){
   const html=await asset.text();
   if(html.includes('data-calendar-shell="true"')){
    const h=new Headers(asset.headers);
    for(const [key,value] of Object.entries(headers))h.set(key,value);
    h.delete('Content-Length');h.delete('Content-Encoding');h.delete('ETag');
    return new Response(html,{status:200,headers:h});
   }
  }
 }catch{}
 // The existing management shell uses the same role-aware calendar component.
 const fallback=new URL('/my-calendar/',request.url);fallback.searchParams.set('id',id);fallback.searchParams.set('view','friend');
 return new Response(null,{status:302,headers:{...headers,Location:fallback.href}});
}
