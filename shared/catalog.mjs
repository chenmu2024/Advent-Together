import {giftExperience} from './gift-experience.mjs';
const g=[['Golden Star',199,9,'star'],['Crystal Snowflake',299,14,'flake'],['Candy Wonderland',299,14,'candy'],['Gingerbread Cottage',399,18,'house'],['Christmas Teddy',399,18,'bear'],['Magic Snow Globe',599,27,'globe'],['Christmas Train',599,27,'train'],['Enchanted Reindeer',699,32,'deer'],['Aurora Dream',899,41,'aurora'],['Winter Castle',999,45,'castle'],['Royal Christmas',1499,68,'crown'],['Christmas Miracle',1999,90,'miracle']];
export const gifts=g.map(([name,cents,stars,art],i)=>({sku:'GIFT'+String(i+1).padStart(2,'0'),name,cents,stars,art,kind:'gift',tier:giftExperience[art].tier,description:giftExperience[art].description}));
export const upgrades=[['CAL01','Golden Calendar',699,'gold'],['CAL02','Crystal Palace',799,'crystal'],['CAL03','Christmas Village',899,'village'],['CAL04','Royal Edition',1499,'royal'],['PASS01','Holiday Plus',1299,'pass'],['BOOK01','Memories Forever',499,'book']].map(([sku,name,cents,art])=>({sku,name,cents,art,kind:'upgrade'}));
export const stars=[['STAR20',20,399],['STAR55',55,999],['STAR120',120,1999]].map(([sku,stars,cents])=>({sku,stars,cents,disabled:true,kind:'wallet'}));
export const products=[...gifts,...upgrades,...stars];
export const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n/100);
