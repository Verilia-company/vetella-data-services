import {helpTopics} from './true-face-help.mjs';
import {trainingView,checkpoint} from './training.mjs';
import {createHash} from 'node:crypto';
import {canStart,profile,startedTasks,submitWork,entries,taskUpdates} from '../public/assets/workspace-data.js';
import {readLocal,writeLocal} from '../public/assets/contributor-state.js';
import {beginTask} from '../public/assets/task-readiness.js';
import {submissionWindow} from '../public/assets/task-terms.js';
import {journey} from '../public/assets/project-journey.js';
import {capacity} from '../public/assets/task-plan.js';
import {countries,meaningful,primaryMissing} from '../public/assets/profile-options.js';

export const trueFaceDetails='You will need a smartphone, recent selfies, head poses and older photos of yourself. Follow the counts shown in Train Plex.\n\nSign both documents and review the guidelines to see the Train Plex download links and Vetella vendor code. Enter the code in Train Plex before submitting to qualify for payment. The video and quiz are optional. Review the TELUS privacy agreement in Train Plex before uploading any photos. Submit only in Train Plex.\n\nReturn to Progress to request review. Vetella checks partner approval before crediting your earnings.';
export function publicBrief(task){
 if(!task)return null;
 return {title:task.title,description:task.description,details:task.projectDetails||trueFaceDetails,
   unavailable:submissionWindow(task)||capacity(task)};
}
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function revision(t){
 const {version,documents,countries}=t.external;
 return hash([t.id,t.reward,t.currency,t.submissionsClose,version,countries,documents]);
}
export function signed(t,r){
 const rev=revision(t);
 return r?.revision===rev && !r.withdrawn && t.external.documents.length===2 && t.external.documents.every((d,i)=>r.signatures[i]?.digest===hash(d));
}
// Keep the exact document revision already signed. New registrations use the international edition.
export function termsFor(t,record){
 const {international,...original}=t.external;
 if(t.id!=='true-face-2026'||!international)return t;
 if(record?.signatures?.length&&record.revision===revision(t))return {...t,external:original};
 return {...t,external:{...original,...international}};
}
function allowed(t,country){
 return t.id==='true-face-2026'&&t.external.scope==='international'
   ?typeof country==='string'&&Object.hasOwn(countries,country)
   :t.external.countries.includes(country);
}
export function projectView(t,person,records,kit,entry){
 const record=records.find(r=>r.task===t.id&&r.email===person?.email);
 t=termsFor(t,record);
 const config=t.external;
 const eligible=!!person&&canStart(t,person.email)&&allowed(t,person.country);
 const ready=eligible&&signed(t,record);
 const current=record?.revision===revision(t)?record:null;
 const signatures=current?.signatures||[];
 const documents=config.documents.slice(0,signatures.length+1);
 return {...config,country:person?.country,documents,revision:revision(t),eligible,ready,withdrawn:!!current?.withdrawn,
    reminders:current?.reminders!==false,videoConfirmed:!!current?.videoConfirmedAt,
    ...(ready&&t.id==='true-face-2026'&&!submissionWindow(t)?{helpTopics,helpTopic:current.helpTopic}:{}),
    journey:current&&!current.withdrawn&&eligible?journey(t,current,entry):undefined,
    signatures,status:current?.status,kit:ready&&!submissionWindow(t)?(t.id==='true-face-2026'?trainingView(current,kit,entry):kit):undefined};
}

export function externalAction(user,t,input){
 if(!t?.external||!canStart(t,user.email)||user.paused||user.role!=='contributor')throw Error('Project unavailable.');
 const p=profile(user.email),key=user.email+'/'+t.id,records=readLocal('projectRegistrations',[]);
 let row=records.find(r=>r.id===key);
 t=termsFor(t,row);
 const rev=revision(t);
 if(input.revision!==rev)throw Error('The documents changed. Reload and review them again.');
 const now=new Date().toISOString();
 if(input.operation==='withdraw'&&row){
   delete row.helpTopic;
   row.withdrawn??=now;row.status='Withdrawn';
   writeLocal('taskUpdates',[{id:key,task:t.id,email:user.email,status:row.status,note:'Contact operations for any outstanding review.',date:now},...taskUpdates().filter(x=>x.id!==key)]);
   return;
 }
 if(input.operation==='reminders'&&row&&!row.withdrawn&&typeof input.enabled==='boolean'){
   row.reminders=input.enabled;
   return;
 }
 if(row?.withdrawn||submissionWindow(t))throw Error('Registration is closed.');
 if(!p||!allowed(t,p.country))throw Error('Check the approved locations and your profile.');
 if(t.id==='true-face-2026' ? !meaningful(p.name) : primaryMissing(p).length)throw Error('Complete required details in My profile before signing.');
 if(input.operation==='sign'){
   if(input.adult!==true||input.locationConfirmed!==true)throw Error('Please confirm age and location.');
   if(!row){row={id:key,email:user.email,task:t.id,signatures:[],revision:rev};records.push(row)}
   if(row.revision!==rev)throw Error('Contact Vetella for updated documents.');
   const index=input.index;
   if(![0,1].includes(index)||index>row.signatures.length)throw Error('Review and sign the documents in order.');
   if(row.signatures[index])return;
   if(t.external.scope==='international'&&input.country!==p.country)throw Error('Your country changed. Refresh before signing.');
   const document=t.external.documents[index];
   row.signatures.push({index,document,digest:hash(document),version:t.external.version,at:now,signer:p.name,email:user.email,adult:true,country:p.country,locationConfirmed:true,action:'Sign document'});
   if(signed(t,row)){
     beginTask(t.id,[]);
     row.status='Registered';
   }
   return;
 }
 if(!signed(t,row)||!startedTasks(user.email).includes(t.id))throw Error('Sign both documents first.');
 const previous=entries().find(x=>x.task===t.id&&x.email===user.email);
 if(previous&&previous.status!=='Revision requested')throw Error('This submission is already under review or closed.');
 if(t.id==='true-face-2026'){
   // Reporting a problem cannot complete any training, consent or submission step.
   if(input.operation==='project-help'){
     const topic=helpTopics.find(item=>item.id===input.topic);
     if(input.topic===null){
       if(!row.helpTopic)return;
       row.status=row.beforeBlock||'Registered';
       delete row.beforeBlock;
       delete row.helpTopic;
     }else{
       if(!topic)throw Error('Choose a project help topic.');
       if(row.helpTopic===topic.id)return;
       if(row.helpTopic)throw Error('Your previous help request is still open.');
       row.beforeBlock=row.status;
       row.status='Blocked';
       row.helpTopic=topic.id;
     }
     row.lastActivityAt=now;
     row.history=[...(row.history||[]),{date:now,status:row.status,topic:input.topic}].slice(-50);
     writeLocal('taskUpdates',[{id:key,task:t.id,email:user.email,status:row.status,note:topic?.label||'',date:now},...taskUpdates().filter(x=>x.id!==key)]);
     return;
   }
   const result=checkpoint(row,input,now);
   row.lastActivityAt=now;
   if(input.operation!=='submit')return result;
 }
 if(input.operation==='video-confirmed'){
    row.videoConfirmedAt??=now;
    return;
 }
 if(input.operation==='progress'&&t.external.stages.includes(input.status)){
    if(input.status==='Blocked'&&row.status!=='Blocked')row.beforeBlock=row.status;
    row.status=input.status;
    writeLocal('taskUpdates',[{id:key,task:t.id,email:user.email,status:row.status,note:'',date:now},...taskUpdates().filter(x=>x.id!==key)]);
 }else if(input.operation==='submit'&&input.partnerConsent===true&&input.fullSet===true){
    if(t.id==='true-face-2026'&&input.vendorCodeEntered!==true)throw Error('Confirm you entered the Vetella vendor code in Train Plex.');
    submitWork(t,user,'Contributor reports a full set submitted in the partner app. Verify participant identity, vendor attribution and full client approval before approving payment.',previous?.id);
    if(t.id==='true-face-2026')row.vendorCodeConfirmedAt=now;
    row.partnerConsentConfirmedAt=now;
    row.fullSetConfirmedAt=now;
    row.status='Submitted';
    if(row.helpTopic){
      delete row.helpTopic;
      delete row.beforeBlock;
    }
 }else throw Error('Confirm partner consent and full submission before requesting review.');
 (row.history??=[]).push({date:now,status:row.status});
 row.history=row.history.slice(-50);
}
