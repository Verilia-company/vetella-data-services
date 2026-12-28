import {createHmac,timingSafeEqual} from 'node:crypto';
// The replacement media stays in server-only configuration, never the public repository.
const rawVideo=process.env.TRUE_FACE_VIDEO_CONFIG;
const video=rawVideo?JSON.parse(rawVideo):{source:'1p5_qbsALO1pxMxnMTfb-rdiNUtn7wuk-',duration:398.479,size:68863538};
if(!/^[-\w]+$/.test(video.source)||!Number.isFinite(video.duration)||video.duration<=0||!Number.isSafeInteger(video.size)||video.size<=0)throw Error('Invalid True Face training media configuration');
export const source=video.source;
export const duration=video.duration;
export const minimum=Math.ceil(duration*.95);
export const size=video.size;
function signature(exp){
 return createHmac('sha256',process.env.WORKSPACE_SERVICE_KEY).update('true-face:training:'+exp).digest('hex');
}
export function validTicket(exp,mac){
 if(!process.env.WORKSPACE_SERVICE_KEY||typeof exp!=='string'||!/^\d{13}$/.test(exp)||Number(exp)<Date.now()||typeof mac!=='string'||! /^[a-f0-9]{64}$/.test(mac))return false;
 return timingSafeEqual(Buffer.from(signature(exp)),Buffer.from(mac));
}
export function trainingView(row,kit,entry){
 if(!kit)return;
 const done=!!row.trainingPassedAt;
 const exp=(Math.floor(Date.now()/3600000)+3)*3600000;
 const player=row.guidelinesAt&&process.env.WORKSPACE_SERVICE_KEY&&kit.video===source?
    '/api/project-video?exp='+exp+'&mac='+signature(exp):undefined;
 return {guidelines:(kit.guidelines||[]).map(line=>line.replaceAll(kit.code||'BNS7612','the Vetella vendor code').replace(/https?:\/\/\S+/gi,'[see links after reviewing the guidelines]')),reviewed:!!row.guidelinesAt,seconds:Math.min(duration,row.watchedSeconds||0),minimum,player,
    passed:done,codeAccess:!!row.codeAccessAt,appAccess:!!(row.storeAt||row.existingAppAt),store:row.store,
    ...(row.guidelinesAt?{alternate:kit.video===source?'https://drive.google.com/file/d/'+source+'/view':undefined,code:kit.code,steps:kit.steps,android:kit.android,ios:kit.ios}:{})};
}
export function checkpoint(row,i,now){
 const op=i.operation;
 if(op==='guidelines'){
   if(i.agreed!==true)throw Error('Read and accept the guidelines first.');
   row.guidelinesAt??=now;
   return;
 }
 if(!row.guidelinesAt)throw Error('Review the guidelines first.');
 if(op==='playback'){
   const position=i.seconds;
   const previous=row.watchedSeconds||0;
   const elapsed=row.playedAt?(Date.parse(now)-Date.parse(row.playedAt))/1000:0;
   if(!row.trainingStart)row.trainingStart=now;
   const total=(Date.parse(now)-Date.parse(row.trainingStart))/1000;
   if(!Number.isFinite(position)||position>total*1.3+1||position<0||position>duration+1||
     position-previous>Math.min(32,elapsed*1.55+.8))throw Error('Resume from your saved video position.');
   row.watchedSeconds=Math.min(duration,Math.max(position,previous));
   row.playedAt=now;
   return {seconds:row.watchedSeconds};
 }
 if(op==='video-confirmed'){
   if(!(row.watchedSeconds>=minimum)||i.confirm!==true)throw Error('Watch at least 95% of the video and confirm you watched it.');
   if(i.credit!=='vendor' || i.photos!=='partner')throw Error('Review the vendor code and photo guidelines, then try again.');
   row.trainingPassedAt??=now;
   row.videoConfirmedAt=now;
   return;
 }

 if(op==='code-access'){
   if(!['copy','reveal'].includes(i.method))throw Error('Choose a code action.');
   row.codeAccessAt??=now;
   if(i.method==='copy')row.codeCopiedAt??=now;
   return;
 }
 if(op==='app-access'){
   if(!['android','ios','existing'].includes(i.store))throw Error('Choose your app.');
   if(i.store==='existing')row.existingAppAt??=now;
   else {row.storeAt=now;row.store=i.store}
   return;
 }
 if(!row.codeAccessAt)throw Error('Get your vendor code first.');
 if(op!=='submit'||!(row.storeAt||row.existingAppAt))throw Error('Complete the checklist before requesting review.');
}
