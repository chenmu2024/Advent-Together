const valid=id=>typeof id==='string'&&/^[a-f0-9]{48}$/.test(id);
export function invitationPath(id){if(!valid(id))throw Error('Invalid calendar ID');return '/c/'+id}
export function managementPath(id){if(!valid(id))throw Error('Invalid calendar ID');return '/my-calendar/?id='+id}
export function calendarLocation(pathname,search=''){const p=new URLSearchParams(search);const pathId=pathname.match(/^\/c\/([a-f0-9]{48})\/?$/)?.[1];const id=pathId||p.get('id');return {id:valid(id)?id:null,friend:!!pathId||/^\/c\/?$/.test(pathname)||p.get('view')==='friend'}}
export function calendarView({owner,friend,demo=false}){return demo?'owner':friend?(owner?'preview':'guest'):owner?'owner':'unauthorized'}

// Compact invitation codes encode the same 24 random bytes (192 bits); no aliases, lookup table, or reduced entropy.
export function compactInvitationCode(id){if(!valid(id))throw Error('Invalid calendar ID');const bytes=id.match(/../g).map(x=>parseInt(x,16));return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_')}
export function invitationIdFromCode(value){if(typeof value!=='string')return null;const code=value.trim();if(valid(code))return code;if(!/^[A-Za-z0-9_-]{32}$/.test(code))return null;try{const id=Array.from(atob(code.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('');return valid(id)&&compactInvitationCode(id)===code?id:null}catch{return null}}
