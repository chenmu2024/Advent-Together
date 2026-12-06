import {addDays,midnightUtc} from './calendar.mjs';
const stamp=d=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
function formatter(zone){return new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})}
function wall(f,ms){const p=Object.fromEntries(f.formatToParts(new Date(ms)).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute}
// Choose the earliest matching instant on repeated clock times. For a skipped
// local time, use the first valid minute after it, on the same date.
export function reminderInstant(date,time,zone){
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('Choose a valid reminder time.');
 const f=formatter(zone),start=midnightUtc(date,zone).getTime(),target=date+'T'+time,wallMs=Date.parse(target+':00Z');
 const candidates=new Set();
 for(let h=0;h<=30;h+=6){const sample=Math.floor((start+h*3600000)/60000)*60000;const offset=Date.parse(wall(f,sample)+':00Z')-sample;const candidate=wallMs-offset;if(wall(f,candidate)===target)candidates.add(candidate)}
 if(candidates.size)return {date:new Date(Math.min(...candidates)),adjusted:false};
 for(let ms=Math.ceil(start/60000)*60000;ms<start+30*3600000;ms+=60000){const local=wall(f,ms);if(!local.startsWith(date+'T'))break;if(local>target)return {date:new Date(ms),adjusted:true}}
 throw Error('No valid reminder time on this date.');
}
export function reminderFile(cal,time='09:00',now=new Date()){
 if(!/^[a-f0-9]{48}$/.test(cal.id)||!Number.isInteger(cal.days)||cal.days<1||cal.days>31)throw Error('Invalid calendar.');
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('Choose a valid reminder time.');
 formatter(cal.timezone);
 let adjusted=0,skipped=0,events=[];
 for(let i=0;i<cal.days;i++){try{const r=reminderInstant(addDays(cal.start_date,i),time,cal.timezone);if(r.adjusted)adjusted++;events.push(['BEGIN:VEVENT','UID:'+cal.id+'-'+i+'@advent-together','DTSTAMP:'+stamp(now),'DTSTART:'+stamp(r.date),'DURATION:PT5M','SUMMARY:Open your advent surprise','BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:PT0M','DESCRIPTION:Your advent surprise is ready','END:VALARM','END:VEVENT'].join('\r\n'))}catch{skipped++}}
 if(!events.length)throw Error('No valid reminder dates.');
 return {text:['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Advent Calendar for Friends//Reminders//EN',...events,'END:VCALENDAR',''].join('\r\n'),count:events.length,adjusted,skipped};
}
