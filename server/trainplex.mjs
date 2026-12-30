const invalid=message=>{throw Object.assign(Error(message),{status:400})};
function trainer(value){
 const id=typeof value==='string'?value.trim().toUpperCase():'';
 if(!/^[A-Z]{2,12}[0-9]{3,14}$/.test(id))invalid('Check the TrainPlex ID. Use the letters and digits shown in the app.');
 return id;
}
function day(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)
   invalid('Enter a valid date.');
 return value;
}
export function trainplexInput({op,project,trainer:code,rows}){
 if(project!=='true-face-2026')invalid('Select True Face.');
 if(op==='plex-claim')return {op,project,trainer:trainer(code)};
 if(op==='plex-list'||op==='plex-mine')return {op,project};
 if(op!=='plex-publish'||!Array.isArray(rows)||!rows.length||rows.length>200)invalid('Choose up to 200 rows.');
 const seen=new Set();
 const today=new Date(Date.now()+10800000).toISOString().slice(0,10);
 return {op,project,rows:rows.map(r=>{
   const id=trainer(r?.trainer);
   if(seen.has(id))invalid('Duplicate trainer ID in this update.');
   seen.add(id);
   if(typeof r.label!=='string'||!r.label.trim()||r.label.length>100||typeof r.active!=='boolean'
     ||!Number.isSafeInteger(r.version)||r.version<0||r.version>2147483646
     ||!['Not started','In progress','With QC','Accepted'].includes(r.stage))invalid('Check the trainer name and status.');
   if(r.member!=null&&(typeof r.member!=='string'||!r.active||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(r.member)))invalid('Select an active contributor.');
   for(const k of ['selfies','poses','historical'])if(!Number.isInteger(r[k])||r[k]<0||r[k]>9999)invalid('Use whole photo counts between 0 and 9,999.');
   const observed=day(r.observed),worked=r.worked==null?null:day(r.worked);
   if(observed>today||worked&&worked>observed)invalid('Check the report date and last worked date.');
   return {trainer:id,label:r.label.trim(),member:r.member??null,stage:r.stage,selfies:r.selfies,poses:r.poses,
     historical:r.historical,worked,observed,active:r.active,version:r.version,verified:r.verified===true};
 })};
}
