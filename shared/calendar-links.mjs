const valid=id=>typeof id==='string'&&/^[a-f0-9]{48}$/.test(id);
export function invitationPath(id){if(!valid(id))throw Error('Invalid calendar ID');return '/c/'+id}
export function managementPath(id){if(!valid(id))throw Error('Invalid calendar ID');return '/my-calendar/?id='+id}
export function calendarLocation(pathname,search=''){const p=new URLSearchParams(search);const pathId=pathname.match(/^\/c\/([a-f0-9]{48})\/?$/)?.[1];const id=pathId||p.get('id');return {id:valid(id)?id:null,friend:!!pathId||/^\/c\/?$/.test(pathname)||p.get('view')==='friend'}}
export function calendarView({owner,friend,demo=false}){return demo?'owner':friend?(owner?'preview':'guest'):owner?'owner':'unauthorized'}
