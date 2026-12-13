import {onCertificate} from './course-referrals.mjs';
import {createHmac,randomUUID,timingSafeEqual} from 'node:crypto';
import {getSession,progressKey,readLocal} from '../public/assets/contributor-state.js';
import {alignedProgress,learningPath} from '../public/assets/course-progress.js';

export function ownedCertificate(course){
  const {email}=getSession();
  return readLocal('courseCertificates',[]).find(item=>item.email===email && item.course===course);
}

export function issueCertificate(course){
  const existing=ownedCertificate(course.id);
  if(existing)return existing;
  const raw=readLocal(progressKey(),{})[course.id];
  if(!raw)return null;
  const path=learningPath(alignedProgress(raw,course),course);
  if(path.done!==path.max)return null;
  const user=getSession();
  const record={id:'VA-'+randomUUID().toUpperCase(),email:user.email,name:user.name,course:course.id,
    title:course.title,date:new Date().toISOString().slice(0,10)};
  readLocal('courseCertificates',[]).push(record);
  onCertificate(course.id);
  return record;
}

const signature=(body,key)=>createHmac('sha256',key).update('vetella-course-certificate-v1:'+body).digest();
export function certificateProof(record,key=process.env.WORKSPACE_SERVICE_KEY){
  const {id,name,course,title,date}=record;
  const body=Buffer.from(JSON.stringify({id,name,course,title,date})).toString('base64url');
  return body+'.'+signature(body,key).toString('base64url');
}
export function verifyCertificate(proof,key=process.env.WORKSPACE_SERVICE_KEY){
  if(!key || typeof proof!=='string' || proof.length>2400 || !/^[\w-]+\.[\w-]{43}$/.test(proof))return null;
  const [body,mac]=proof.split('.');
  const signed=Buffer.from(mac,'base64url');
  if(signed.length!==32 || !timingSafeEqual(signed,signature(body,key)))return null;
  try{return JSON.parse(Buffer.from(body,'base64url').toString('utf8'));}
  catch{return null;}
}
