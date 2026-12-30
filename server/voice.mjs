import {cleanVoice,consentVersion,scriptId,statuses,minSeconds,maxSeconds} from '../public/assets/voice-options.js';
import {languages} from '../public/assets/profile-options.js';
import {inspectRecording,presign,removeRecording,storageReady} from './voice-storage.mjs';
// Voice profile requests from the workspace. call(request) runs public.workspace_voice as the signed-in person.
const keyPattern=/^voices\/[0-9a-f-]{36}\.flac$/;
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const number=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)?Math.min(max,Math.max(min,Math.round(v*1e6)/1e6)):null;
// Only the measurements the review list shows, as numbers in a sensible range.
export function cleanQuality(q){
 const i=q&&typeof q==='object'?q:{};
 const out={peakDb:number(i.peakDb,-120,0),speechDb:number(i.speechDb,-120,0),noiseDb:number(i.noiseDb,-120,0),snrDb:number(i.snrDb,0,140),
   clipped:number(i.clipped,0,1e6),speaking:number(i.speaking,0,1),processing:typeof i.processing==='boolean'?i.processing:null,
   label:['Excellent','Good','Fair','Poor'].includes(i.label)?i.label:null};
 return Object.fromEntries(Object.entries(out).filter(([,v])=>v!==null));
}
export async function voiceAction(input,call,{inspect=inspectRecording,sign=presign,ready=storageReady}={}){
 const op=input?.op;
 if(op==='context')return {...await call({op:'context'}),recording:ready()};
 if(op==='upload'){
   if(!ready())fail('Voice recording is not available yet. Please try again later.',503);
   const {key}=await call({op:'reserve'});
   return {key,url:sign('PUT',key,{expires:1800,contentType:'audio/flac'}),headers:{'Content-Type':'audio/flac'}};
 }
 if(op==='save'){
   if(typeof input.key!=='string'||!keyPattern.test(input.key))fail('Record again.');
   if(input.consent!==true)fail('Tick the consent box to send your voice.');
   const profile=cleanVoice(input.profile,languages);
   const file=await inspect(input.key);
   if(!file)fail('Your recording did not finish uploading. Send it again.');
   if(!file.flac||file.channels!==1||file.bits!==16)fail('Your recording could not be read. Record again.');
   if(file.bytes>40*1048576)fail('Your recording is too large. Record again.');
   if(file.seconds<minSeconds-5||file.seconds>maxSeconds+20)fail('Read for between '+Math.round(minSeconds/60*10)/10+' and '+maxSeconds/60+' minutes.');
   return call({op:'save',key:input.key,...profile,script:scriptId(profile.native),bytes:file.bytes,seconds:file.seconds,
     sampleRate:file.rate,quality:cleanQuality(input.quality),consentVersion});
 }
 if(op==='remove')return call({op:'remove'});
 if(op==='audio'){
   const {key}=await call({op:'audio',email:typeof input.email==='string'?input.email.slice(0,200):undefined});
   return {url:sign('GET',key,{expires:900})};
 }
 if(op==='list')return call({op:'list'});
 if(op==='review'){
   if(!statuses.includes(input.status))fail('Choose a status.');
   if(typeof input.email!=='string'||input.email.length>200)fail('Choose a voice profile.');
   const note=String(input.note??'').slice(0,1000);
   return call({op:'review',email:input.email,status:input.status,note});
 }
 fail('Unknown voice request.');
}
// Deletes replaced, removed and abandoned recordings from storage. Safe to run often; it stops when there is nothing left.
export async function purgeVoices(database,{remove=removeRecording,ready=storageReady}={}){
 if(!ready())return 0;
 let done=[],removed=0;
 for(let round=0;round<4;round++){
   const keys=await database('workspace_voice_trash',null,{done});
   done=[];
   for(const key of Array.isArray(keys)?keys:[])if(keyPattern.test(key)&&await remove(key).catch(()=>false)){done.push(key);removed++;}
   if(!keys?.length||!done.length)break;
 }
 if(done.length)await database('workspace_voice_trash',null,{done});
 return removed;
}
