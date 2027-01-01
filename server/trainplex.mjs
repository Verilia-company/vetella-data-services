const invalid=message=>{throw Object.assign(Error(message),{status:400})};
export const stages=['Not yet joined','Not started','In progress','Awaiting review','Sent to QC','Sent back','Approved & paid','Rejected'];
function trainer(value){
 const id=typeof value==='string'?value.trim().toUpperCase():'';
 if(!/^[A-Z]{2,12}[0-9]{3,14}$/.test(id))invalid('Check the TrainPlex ID. Use the letters and digits shown in the app.');
 return id;
}
// Vendors see a short participant number. Contributors see an ID with letters.
function number(value){
 const id=typeof value==='string'?value.trim().toUpperCase():'';
 if(!/^([A-Z]{2,12})?[0-9]{3,14}$/.test(id))invalid('Check the TrainPlex number. It has at least 3 digits, such as 3415.');
 return id;
}
function day(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)
   invalid('Enter a valid date.');
 return value;
}
const member=value=>typeof value==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value)?value:invalid('Select an active contributor.');
const today=()=>new Date(Date.now()+10800000).toISOString().slice(0,10);
function progress(r,latest){
 if(!stages.includes(r?.stage))invalid('Choose a TrainPlex status.');
 if(!Number.isSafeInteger(r.version)||r.version<0||r.version>2147483646)invalid('Refresh and try again.');
 const counts={};
 for(const k of ['selfies','poses','historical','returned']){
   counts[k]=r[k]??0;
   if(!Number.isInteger(counts[k])||counts[k]<0||counts[k]>9999)invalid('Use whole photo counts between 0 and 9,999.');
 }
 if(counts.returned>counts.selfies+counts.poses+counts.historical)invalid('Photos sent back can’t be more than the photos uploaded.');
 const worked=r.worked==null||r.worked===''?null:day(r.worked);
 if(worked&&worked>latest)invalid('Check the report date and last worked date.');
 return {stage:r.stage,...counts,worked,version:r.version};
}
export function trainplexInput(input){
 const {op,project,trainer:code,rows}=input;
 if(project!=='true-face-2026')invalid('Select True Face.');
 if(op==='plex-claim')return {op,project,trainer:trainer(code)};
 if(op==='plex-list'||op==='plex-mine')return {op,project};
 if(op==='plex-set')return {op,project,member:member(input.member),trainer:code==null||code===''?null:number(code),...progress(input,today())};
 if(op!=='plex-publish'||!Array.isArray(rows)||!rows.length||rows.length>200)invalid('Choose up to 200 rows.');
 const ids=new Set(),people=new Set();
 return {op,project,rows:rows.map(r=>{
   const id=number(r?.trainer),observed=day(r.observed);
   if(ids.has(id))invalid('The number '+id+' appears twice in this update.');
   ids.add(id);
   if(typeof r.label!=='string'||!r.label.trim()||r.label.length>100||typeof r.active!=='boolean')invalid('Check the name on each row.');
   const who=r.member==null?null:member(r.member);
   if(who&&(!r.active||people.has(who)))invalid('Link each contributor to one row only.');
   if(who)people.add(who);
   if(observed>today())invalid('Check the report date and last worked date.');
   return {trainer:id,label:r.label.trim(),member:who,...progress(r,observed),observed,active:r.active};
 })};
}
