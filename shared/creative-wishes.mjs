// Small text-based creative extras use the existing 500-character wish budget.
// No arbitrary HTML, image uploads, embeds, or remote requests.
export const DRAW_COLS=12,DRAW_ROWS=8;
const marker='A little doodle:';
export function doodleText(cells){
 if(!Array.isArray(cells)||cells.length!==DRAW_COLS*DRAW_ROWS||cells.some(v=>typeof v!=='boolean')||!cells.some(Boolean))return '';
 return marker+'\n'+Array.from({length:DRAW_ROWS},(_,r)=>cells.slice(r*DRAW_COLS,(r+1)*DRAW_COLS).map(v=>v?'■':'□').join('')).join('\n');
}
export function safeMusicUrl(value){
 if(typeof value!=='string'||value.length>512)return null;
 try{const u=new URL(value.trim());if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
 if(u.hostname==='open.spotify.com'&&/^\/(track|album|playlist)\/[A-Za-z0-9]{22}\/?$/.test(u.pathname))return 'https://open.spotify.com'+u.pathname.replace(/\/$/,'');
 if(u.hostname==='youtu.be'&&/^\/[A-Za-z0-9_-]{11}\/?$/.test(u.pathname))return 'https://www.youtube.com/watch?v='+u.pathname.split('/')[1];
 if(['www.youtube.com','youtube.com','music.youtube.com'].includes(u.hostname)&&u.pathname==='/watch'&&u.searchParams.getAll('v').length===1&&/^[A-Za-z0-9_-]{11}$/.test(u.searchParams.get('v')||''))return 'https://'+(u.hostname==='music.youtube.com'?'music.youtube.com':'www.youtube.com')+'/watch?v='+u.searchParams.get('v');
 if(u.hostname==='music.apple.com'&&/^\/[a-z]{2}\/(album|song)\/[A-Za-z0-9%._~!$&'()+,-]+\/\d+\/?$/.test(u.pathname)){const track=u.searchParams.get('i');return 'https://music.apple.com'+u.pathname+(track&&/^\d+$/.test(track)?'?i='+track:'')}
 }catch{}return null;
}
export function appendWishExtra(body,extra){if(!extra)return null;const result=String(body||'').trim()+(String(body||'').trim()?'\n\n':'')+extra;return result.length<=500?result:null}
export function musicInWish(body){const s=String(body),m=s.match(/(?:^|\n)A song for you: (https:\/\/[^\s]+)(?=\n|$)/);return m?safeMusicUrl(m[1]):null}
