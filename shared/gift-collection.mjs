import {isUnlocked} from './calendar.mjs';
import {gifts} from './catalog.mjs';
const skuSet=new Set(gifts.map(g=>g.sku));
export function unlockedGiftRows(rows,calendar,now=new Date()){return rows.filter(m=>skuSet.has(m.wrapping)&&(m.door===-1||isUnlocked(calendar,m.door,now)))}
export function giftDoorStyles(rows){const result={};for(const m of rows){if(m.door<0)continue;result[m.door]=result[m.door]===undefined?m.wrapping:result[m.door]===m.wrapping?m.wrapping:'mixed'}return result}
export async function readCollection(db,calendar){const r=await db.prepare("SELECT m.id,m.door,m.sender_name,m.wrapping FROM messages m JOIN entitlements e ON e.order_id=m.id AND e.calendar_id=m.calendar_id AND e.sku=m.wrapping AND e.revoked_at IS NULL JOIN orders o ON o.id=m.id AND o.payment_state IN ('paid','refund_review') AND o.fulfillment_state='fulfilled' WHERE m.calendar_id=? AND m.deleted_at IS NULL AND m.hidden=0 AND m.wrapping LIKE 'GIFT%' ORDER BY m.door,m.created_at LIMIT 960").bind(calendar.id).all();return unlockedGiftRows(r.results,calendar)}
