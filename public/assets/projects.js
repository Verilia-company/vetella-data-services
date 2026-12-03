import {getSession,readLocal,writeLocal} from './contributor-state.js';
import {suspended} from './commerce.js';

const key='vetella-projects-v1';
export const projectStates=['Brief received','Scoping','Scope for approval','In production','Delivery for review','Completed'];
const records=()=>readLocal(key,[]);
const timestamp=()=>new Date().toISOString();
function actor(){
  const user=getSession();
  if(!['client','admin'].includes(user?.role) || suspended(user.email))throw Error('Sign in with an active client or administrator account.');
  return user;
}
export function projects() {
  const user=actor();
  return records().filter(p=>user.role==='admin' || p.owner===user.email);
}
const words=(v,min,max)=>typeof v==='string' && v.trim().length>=min && v.trim().length<=max;
export function createProject({title,organisation,workstream,scope,timeline}){
  const u=actor();
  if(u.role!=='client') throw Error('A client account is required to submit a project.');
  if(!words(title,3,100)||!words(organisation,2,100)||!words(workstream,2,100)||!words(scope,20,5000))
    throw Error('Add a project name, organisation, workstream and at least 20 characters describing the brief.');
  const date=timestamp(),id=crypto.randomUUID();
  const item={id,title:title.trim(),organisation:organisation.trim(),workstream:workstream.trim(),scope:scope.trim(),timeline:(timeline??'').trim().slice(0,100),
    owner:u.email,status:'Brief received',date,updated:date,revision:1,history:[{date,by:'Client',label:'Brief submitted'}]};
  writeLocal(key,[item,...records()]);
  return id;
}
export const transitions={
 'Brief received':{admin:[['Scoping','Start scoping']]},
 'Scoping':{admin:[['Scope for approval','Send scope for approval']]},
 'Scope for approval':{client:[['In production','Approve scope'],['Scoping','Request scope changes']]},
 'In production':{admin:[['Delivery for review','Release a delivery']]},
 'Delivery for review':{client:[['Completed','Accept delivery'],['In production','Request delivery changes']]},
 'Completed':{}
};
export function updateProject(id,revision,next,note,deliverable=''){
  const u=actor(),rows=records(),p=rows.find(p=>p.id===id && (u.role==='admin'||p.owner===u.email));
  if(!p || p.revision!==revision)throw Error('This project has changed. Reopen the current record.');
  if(p.status==='Completed') throw Error('This delivery has already been accepted.');
  const options=transitions[p.status]?.[u.role]??[];
  const action=options.find(([newState])=>newState===next);
  if(next && !action)throw Error('This action is unavailable at the current project stage.');
  if(!words(note,8,5000))throw Error('Enter at least eight characters explaining this update.');
  let url='';
  if(next==='Delivery for review' && deliverable){
    try {const parsed=new URL(deliverable); if(parsed.protocol!=='https:'||parsed.username||parsed.password)throw Error(); url=parsed.href;}
    catch{throw Error('Provide a complete HTTPS link for the delivery.');}
  }
  const date=timestamp();
  p.history.push({date,by:u.role==='admin'?'Vetella operations':'Client',label:action?.[1]??'Project update',note:note.trim(),url});
  p.status=next||p.status;p.updated=date;p.revision++;
  writeLocal(key,rows);
}
