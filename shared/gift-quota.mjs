// Reserve dated capacity consistently for free and paid wishes. Bonus gifts do not consume a dated slot.
export const RESERVATION_MS=20*60*1000;
export const datedQuotaSQL="(?=-1 OR (SELECT COUNT(*) FROM (SELECT door FROM messages WHERE calendar_id=? AND sender_id=? AND deleted_at IS NULL AND door>=0 UNION SELECT CAST(json_extract(target_json,'$.door') AS INTEGER) AS door FROM orders WHERE calendar_id=? AND buyer_id=? AND sku LIKE 'GIFT%' AND payment_state='pending' AND created_at>? AND json_extract(target_json,'$.door')>=0))<(SELECT per_guest FROM calendars WHERE id=?))";
export const datedQuotaArgs=(door,calendar,guest,cutoff)=>[door,calendar,guest,calendar,guest,cutoff,calendar];
export const deliveredQuotaSQL="(?=-1 OR (SELECT COUNT(DISTINCT door) FROM messages WHERE calendar_id=? AND sender_id=? AND deleted_at IS NULL AND door>=0)<(SELECT per_guest FROM calendars WHERE id=?))";
export const deliveredQuotaArgs=(door,calendar,guest)=>[door,calendar,guest,calendar];
