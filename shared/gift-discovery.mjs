// Editorial recommendations, not sales rankings.
export const featuredGiftSkus=['GIFT01','GIFT05','GIFT06','GIFT12'];
export const giftMoods=[{id:'all',name:'All occasions'},{id:'friends',name:'Friendship'},{id:'thanks',name:'Thank you'},{id:'love',name:'Love & hugs'},{id:'distance',name:'Across the miles'},{id:'magic',name:'Christmas magic'}];
const tags={star:['friends','thanks'],flake:['friends','thanks','magic'],candy:['friends','thanks'],house:['love','distance','magic'],bear:['love','distance','friends'],globe:['distance','magic','love'],train:['friends','distance','magic'],deer:['friends','magic'],aurora:['love','distance','magic'],castle:['magic','love'],crown:['thanks','love','magic'],miracle:['friends','love','magic']};
export function giftMatches(g,tier='all',mood='all'){return (tier==='all'||g.tier===tier)&&(mood==='all'||(tags[g.art]||[]).includes(mood))}
export const giftFeatures={star:'Light five golden points',flake:'Build a six-branch crystal',candy:'Spin three candy swirls',house:'Light windows and open the cottage',bear:'Wave and send a virtual hug',globe:'Shake a miniature snowy world',train:'Bring a Christmas train to its station',deer:'Light a four-star winter trail',aurora:'Shape the northern lights',castle:'Light and open an ice palace',crown:'Four-act royal celebration',miracle:'Three-act Christmas village celebration'};
export const cardDimensions=g=>g.tier==='signature'?'2160 × 2700 PNG':'1080 × 1350 PNG';
export const privateCardText=v=>String(v||'').replace(/[\r\n\t]+/g,' ').replace(/\s+/g,' ').trim().slice(0,100);
