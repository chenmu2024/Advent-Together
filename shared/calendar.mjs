export const freeThemes=['classic','winter','gingerbread','sugar','aurora','nordic'];
export const themeNames={classic:'Classic Christmas',winter:'Winter Village',gingerbread:'Gingerbread Land',sugar:'Sugar Wonderland',aurora:'Northern Lights',nordic:'Nordic Christmas',gold:'Golden Calendar',crystal:'Crystal Palace',village:'Christmas Village',royal:'Royal Edition'};
const formatters=new Map();
export function dayAt(timezone, date=new Date()){
 let formatter=formatters.get(timezone);if(!formatter){formatter=new Intl.DateTimeFormat('en-US',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'});if(formatters.size>=32)formatters.delete(formatters.keys().next().value);formatters.set(timezone,formatter)}
 const p=Object.fromEntries(formatter.formatToParts(date).map(x=>[x.type,x.value]));
 return p.year+'-'+p.month+'-'+p.day;
}
export function addDays(date,n){ const d=new Date(date+'T00:00:00Z'); if(!Number.isFinite(d.getTime()) || d.toISOString().slice(0,10)!==date)throw Error('Invalid date');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
export function duration(a,b){return Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000)+1}
export function datesFor(mode,today,start,days){
 const y=Number(today.slice(0,4)); const christmas=y+'-12-24';
 if(mode==='classic')return {start:(today>christmas?y+1:y)+'-12-01',days:24};
 if(mode==='today'){const end=today>christmas?(y+1)+'-12-24':christmas;const n=duration(today,end);if(n<1||n>31)throw Error('Choose a custom calendar outside the Christmas season');return {start:today,days:n}}
 if(mode==='newyear'){if(today.slice(5)==='01-01')return {start:today,days:1};const end=(y+1)+'-01-01';const first=today>y+'-12-24'?today:y+'-12-25';return {start:first,days:duration(first,end)}}
 if(!['7','12','custom'].includes(mode))throw Error('Unknown calendar mode');
 const first=start||today;addDays(first,0);
 const count=mode==='custom'?Number(days):Number(mode);
 if(!Number.isInteger(count)||count<1||count>31||Math.abs(duration(today,first))>370)throw Error('Choose 1–31 days within one year');
 return {start:first,days:count};
}
export function isUnlocked(cal,door,now=new Date()){return Number.isInteger(door)&&door>=0&&door<cal.days&&addDays(cal.start_date,door)<=dayAt(cal.timezone,now)}
export function recommend(today){const m=today.slice(5);if(m>='12-25'||m==='01-01')return 'newyear';if(m>='12-02'&&m<='12-24')return 'today';return 'classic'}
// A seasonal landing page may outlive its preset. Keep a valid, clearly labelled
// default in the visitor's time zone without changing any manually selected mode.
export function initialMode(today,preset){
 if(!preset)return recommend(today);
 if(preset!=='today')return preset;
 try{datesFor('today',today,today,14);return 'today'}catch{
  const m=today.slice(5);return m>='12-25'||m==='01-01'?'newyear':'7';
 }
}

// First instant of a local calendar date, including zones with DST transitions.
export function midnightUtc(date,zone){addDays(date,0);const center=Date.parse(date+'T00:00:00Z');let lo=center-36*3600000,hi=center+36*3600000;while(hi-lo>1){const mid=Math.floor((hi+lo)/2);if(dayAt(zone,new Date(mid))<date)lo=mid;else hi=mid}if(dayAt(zone,new Date(hi))!==date)throw Error('Date does not exist in selected timezone');return new Date(hi)}
