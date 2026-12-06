const valid=id=>typeof id==='string'&&/^[a-f0-9]{48}$/.test(id);
export function invitationPath(id,door=null){if(!valid(id))throw Error('Invalid calendar ID');if(door!==null&&(!Number.isInteger(door)||door<0||door>30))throw Error('Invalid invitation door');return '/c/'+id+(door===null?'':'?door='+(door+1))}
// A requested door is only a visitor-facing hint, never an authorization grant.
export function invitationDoor(search,days){const values=new URLSearchParams(search).getAll('door');if(values.length!==1||!/^([1-9]|[12][0-9]|3[01])$/.test(values[0]))return null;const i=Number(values[0])-1;return Number.isInteger(days)&&i<days?i:null}
export function managementPath(id){if(!valid(id))throw Error('Invalid calendar ID');return '/my-calendar/?id='+id}
export function calendarLocation(pathname,search=''){const p=new URLSearchParams(search);const pathId=pathname.match(/^\/c\/([a-f0-9]{48})\/?$/)?.[1];const id=pathId||p.get('id');return {id:valid(id)?id:null,friend:!!pathId||/^\/c\/?$/.test(pathname)||p.get('view')==='friend'}}
export function calendarView({owner,friend,demo=false}){return demo?'owner':friend?(owner?'preview':'guest'):owner?'owner':'unauthorized'}

// Compact invitation codes encode the same 24 random bytes (192 bits); no aliases, lookup table, or reduced entropy.
export function compactInvitationCode(id){if(!valid(id))throw Error('Invalid calendar ID');const bytes=id.match(/../g).map(x=>parseInt(x,16));return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_')}
export function invitationIdFromCode(value){if(typeof value!=='string')return null;const code=value.trim();if(valid(code))return code;if(!/^[A-Za-z0-9_-]{32}$/.test(code))return null;try{const id=Array.from(atob(code.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('');return valid(id)&&compactInvitationCode(id)===code?id:null}catch{return null}}
