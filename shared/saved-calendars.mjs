// Explicit opt-in device-local friend invitation bookmarks. Never store messages or recovery codes.
const valid=x=>x&&typeof x.id==='string'&&/^[a-f0-9]{48}$/.test(x.id)&&typeof x.name==='string'&&x.name.trim().length>0;
export function savedCalendars(value){try{const list=JSON.parse(value||'[]');if(!Array.isArray(list))return [];const seen=new Set();return list.filter(x=>{if(!valid(x)||seen.has(x.id))return false;seen.add(x.id);return true}).slice(0,8).map(x=>({id:x.id,name:x.name.trim().slice(0,60)}))}catch{return []}}
export function rememberCalendar(list,calendar){if(!valid(calendar))return list;return [{id:calendar.id,name:calendar.name.trim().slice(0,60)},...list.filter(x=>x.id!==calendar.id)].slice(0,8)}
