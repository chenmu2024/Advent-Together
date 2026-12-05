import {products} from './catalog.mjs';
const usdCents=v=>typeof v==='string'&&/^\d{1,9}(\.\d{1,2})?$/.test(v)?Math.round(Number(v)*100):null;
export const APPROVED_STORE='STO_0jC2lFC77XTYCMpSAfB1YA';
export function matchMerchantCatalog(store,skus=null){
 if(store?.id!==APPROVED_STORE||!Array.isArray(store.onetimeProducts))throw Error('Store mismatch');
 const mapping={},issues=[],matched=[];
 for(const p of products.filter(p=>!p.disabled&&(!skus||skus.includes(p.sku)))){
  const candidates=store.onetimeProducts.filter(x=>x.name===p.name&&x.status==='active');
  if(candidates.length!==1){issues.push({sku:p.sku,name:p.name,reason:candidates.length?'duplicate active name':'no active matching product'});continue}
  const c=candidates[0];
  if(!/^PROD_[A-Za-z0-9]+$/.test(c.id||'')||!c.prices?.some(x=>x.currency==='USD'&&usdCents(x.priceInfo?.amount)===p.cents)){issues.push({sku:p.sku,name:p.name,reason:'invalid ID or USD price mismatch'});continue}
  if(Object.values(mapping).includes(c.id)){issues.push({sku:p.sku,name:p.name,reason:'duplicate product ID'});continue}
  mapping[p.sku]=c.id;matched.push({sku:p.sku,name:p.name,productId:c.id,usd:(p.cents/100).toFixed(2)});
 }
 return {ok:issues.length===0,matched,issues,mapping:issues.length===0?mapping:null};
}
