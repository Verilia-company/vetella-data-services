import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {database} from './workspace-db.mjs';
import {logEmail} from './mail-log.mjs';
import {deliverPush,pushConfig,pushReporter} from './web-push.mjs';

// Progress check-ins (twice a day for contributors on an active project) and alerts for follow-up admins.
// The database decides who is due and records each round or alert before it is sent, so nothing goes twice.
const from='Vetella Data <notifications@notify.vetelladata.com>';
const site='https://vetelladata.com';
export const progressSteps=['Not started','Registering','Working on it','Almost done','Finished','Submitted'];
export const helpTopics=['Signing documents','Using the app','Uploading or submitting','Payment','Something else'];
const linkDays=4;

// A check-in link opens the page without signing in. It names one email address, is signed with a key
// derived from the service key, and expires after four days.
const linkKey=(secret=process.env.WORKSPACE_SERVICE_KEY)=>{
  if(!secret)throw Error('Workspace service is unavailable.');
  return createHash('sha256').update('vetella-checkin-link\n'+secret).digest();
};
export function signCheckinLink(email,{now=Date.now(),secret}={}){
  const body=Buffer.from(JSON.stringify({e:String(email).toLowerCase(),x:Math.floor(now/1000)+linkDays*86400})).toString('base64url');
  return body+'.'+createHmac('sha256',linkKey(secret)).update(body).digest('base64url');
}
export function verifyCheckinLink(token,{now=Date.now(),secret}={}){
  if(typeof token!=='string'||token.length>400||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(token))return null;
  const [body,signature]=token.split('.');
  const expected=createHmac('sha256',linkKey(secret)).update(body).digest();
  const given=Buffer.from(signature,'base64url');
  if(given.length!==expected.length||!timingSafeEqual(given,expected))return null;
  try{
    const {e,x}=JSON.parse(Buffer.from(body,'base64url').toString());
    return typeof e==='string'&&e.includes('@')&&e.length<=320&&Number.isInteger(x)&&x*1000>now?e:null;
  }catch{return null;}
}
export const checkinUrl=(email,project,options)=>site+'/workspace/checkin?'+new URLSearchParams({project,link:signCheckinLink(email,options)});

const fileTypes={'image/jpeg':'ffd8ff','image/png':'89504e47','image/webp':'52494646','application/pdf':'25504446'};
const bad=message=>Object.assign(Error(message),{status:400});
// Checks what a contributor sends before it reaches the database. Photos are made smaller in the browser first.
export function checkinRequest(input){
  if(input?.op==='context')return {op:'context'};
  if(input?.op!=='save')throw bad('Check the check-in.');
  const {project,progress,help,topic,note,frequency,files=[]}=input;
  if(typeof project!=='string'||!/^[a-z0-9-]{1,160}$/.test(project))throw bad('Choose a project.');
  if(!progressSteps.includes(progress))throw bad('Choose how far you have got.');
  if(typeof help!=='boolean'||(help&&!helpTopics.includes(topic)))throw bad('Tell us what you need help with.');
  if(note!=null&&(typeof note!=='string'||[...note.trim()].length>1500))throw bad('Use up to 1,500 characters.');
  if(help&&topic==='Something else'&&!note?.trim())throw bad('Tell us what you need help with.');
  if(frequency!=null&&!['twice','daily'].includes(frequency))throw bad('Choose how often we ask.');
  if(!Array.isArray(files)||files.length>3)throw bad('Attach up to 3 screenshots or PDFs.');
  let total=0;
  const checked=files.map(file=>{
    const {name,mime,data}=file??{};
    if(typeof name!=='string'||!name.trim()||name.length>120||/[\\/\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(name)||
       !Object.hasOwn(fileTypes,mime)||typeof data!=='string'||!data||data.length>2097152)throw bad('Attach screenshots or PDFs up to 1.5 MB each.');
    const bytes=Buffer.from(data,'base64');
    if(bytes.toString('base64')!==data||bytes.length>1572864||!bytes.subarray(0,4).toString('hex').startsWith(fileTypes[mime])||
       (mime==='image/webp'&&bytes.toString('ascii',8,12)!=='WEBP'))throw bad('Attach screenshots or PDFs up to 1.5 MB each.');
    total+=bytes.length;
    return {name:name.trim(),mime,data};
  });
  if(total>2621440)throw bad('Attachments are too large. Send fewer or smaller files.');
  return {op:'save',project,progress,help,topic:help?topic:null,note:note?.trim()||null,frequency:frequency??null,files:checked};
}

async function sendBatch(messages,key,{apiKey,send,log}){
  if(!messages.length)return [];
  let results;
  if(!apiKey)results=messages.map(()=>({error:'email_not_configured'}));
  else try{
    const response=await send('https://api.resend.com/emails/batch',{method:'POST',headers:{
      Authorization:'Bearer '+apiKey,'Content-Type':'application/json',
      'Idempotency-Key':key+'/'+createHash('sha256').update(messages.map(m=>m.to[0]+m.subject).join(',')).digest('hex').slice(0,32)
    },body:JSON.stringify(messages),signal:AbortSignal.timeout(15000)});
    const body=await response.json().catch(()=>({}));
    results=messages.map((_,n)=>response.ok&&body.data?.[n]?.id?{emailId:body.data[n].id}:{error:'resend_'+response.status});
  }catch{results=messages.map(()=>({error:'resend_unreachable'}));}
  await Promise.all(messages.map((m,n)=>log(m.to[0],m.subject,results[n])));
  return results;
}
const defaults=()=>({db:database,apiKey:process.env.RESEND_API_KEY,send:fetch,log:logEmail,vapid:pushConfig(),push:deliverPush});

export function checkinMessage({name,title,round,email,task},options){
  const first=(name||'').trim().split(/\s+/)[0]||'there';
  return {
    subject:round===2?'How is '+title+' going this afternoon?':'Quick check-in: how far are you with '+title+'?',
    text:[
      'Hello '+first+',',
      'How far have you got with '+title+'? It takes under a minute to tell us. If anything is stopping you, say so and your follow-up admin will contact you.',
      'Update your progress\n'+checkinUrl(email,task,options),
      'You can add up to 3 screenshots of an error. For True Face, never send face photos or ID documents.',
      'You can choose to hear from us once a day on that page.',
      'Vetella AI Data Services'
    ].join('\n\n')
  };
}

// Twice a day: push first, email only when no device took the push.
export async function runCheckins(options={}){
  const {db,vapid,push,...mail}={...defaults(),...options};
  const due=await db('workspace_checkin_claim',null,{});
  if(!Array.isArray(due)||!due.length)return {push:0,email:0};
  const retired=[],channels=new Array(due.length);
  let sent=0,failed=0;
  await Promise.all(due.map(async(item,n)=>{
    if(!vapid)return;
    for(const device of item.devices??[]){
      const result=await push({id:'checkin:'+item.task+':'+item.round,subscription:device,tab:'tasks',chatOnly:true,
        title:item.round===2?'How is it going?':'Quick progress check-in',
        detail:'How far are you with '+item.title+'? Tap to update. Need help? Say so here.',
        link:'/workspace/checkin?project='+encodeURIComponent(item.task)},{vapid});
      if(result==='sent'){sent++;channels[n]='push';}
      else if(result==='expired')retired.push(device.id);
      else failed++;
    }
  }));
  if(sent+failed+retired.length)await pushReporter(db,null)({retired,sent,failed}).catch(()=>{});
  const emailed=due.map((item,n)=>channels[n]?null:n).filter(n=>n!=null);
  const messages=emailed.map(n=>({from,to:[due[n].email],...checkinMessage(due[n])}));
  const results=await sendBatch(messages,'vetella-checkin',mail);
  emailed.forEach((n,i)=>{channels[n]=results[i].error?'failed':'email';});
  await db('workspace_checkin_report',null,{results:due.map((d,n)=>({task:d.task,member:d.member,round:d.round,channel:channels[n]}))});
  return {push:channels.filter(c=>c==='push').length,email:channels.filter(c=>c==='email').length,failed:channels.filter(c=>c==='failed').length};
}

export function alertMessage({name,alerts}){
  const lines=alerts.map(a=>'• '+a.title+(a.detail?'\n  '+a.detail:'')+'\n  '+site+a.link);
  return {
    subject:alerts.length===1?alerts[0].title:alerts.length+' contributors need your follow-up',
    text:['Hello '+((name||'').trim().split(/\s+/)[0]||'there')+',',
      'These need you and have not been handled in project operations yet:',lines.join('\n\n'),
      'Open project operations to call, WhatsApp or message them, then log your feedback.','Vetella AI Data Services'].join('\n\n')
  };
}

// Follow-up admin alerts: push at once; urgent ones are emailed when no push arrived or nobody acted in time.
export async function runOpsAlerts(options={}){
  const {db,vapid,push:deliver,...mail}={...defaults(),...options};
  const {push=[],email=[]}=await db('workspace_ops_alerts',null,{})??{};
  const reached=new Set(),tried=new Set(),retired=[];
  let sent=0,failed=0;
  for(let i=0;i<push.length;i+=16)await Promise.all(push.slice(i,i+16).map(async target=>{
    tried.add(target.alert);
    if(!vapid)return;
    const result=await deliver({...target,tab:'direct',chatOnly:true},{vapid});
    if(result==='sent'){sent++;reached.add(target.alert);}
    else if(result==='expired')retired.push(target.deviceId);
    else failed++;
  }));
  if(sent+failed+retired.length)await pushReporter(db,null)({retired,sent,failed}).catch(()=>{});
  const messages=email.map(admin=>({from,to:[admin.email],...alertMessage(admin)}));
  const results=await sendBatch(messages,'vetella-ops-alert',mail);
  const unsent=email.flatMap((admin,n)=>results[n].error?admin.alerts.map(a=>a.id):[]);
  const missed=[...tried].filter(id=>!reached.has(id));
  if(tried.size||unsent.length)await db('workspace_ops_alerts_report',null,{reached:[...reached],missed,unsent});
  return {pushed:reached.size,missed:missed.length,emailed:messages.length-results.filter(r=>r.error).length};
}

const digestWords={help:'asked for help',due:'has a follow-up due today',feedback:'needs your feedback after a contact',
  quiet:'has not been active for 3+ days',assigned:'was assigned to you',success:'submitted or was approved',moved:'moved to another admin'};
const digestTitles={praise:'Well done:',news:'Team news:'};
export function digestMessage({name,items}){
  const order=['praise','help','due','feedback','quiet','assigned','success','news','moved'];
  const open=items.filter(i=>!digestTitles[i.kind]).length;
  const groups=order.map(kind=>[kind,items.filter(i=>i.kind===kind)]).filter(([,list])=>list.length);
  return {
    subject:open?'Your follow-ups for today · '+open+' to look at':'Your follow-up team update',
    text:['Good morning '+((name||'').trim().split(/\s+/)[0]||'there')+',',
      ...groups.map(([kind,list])=>(digestTitles[kind]??list.length+' '+digestWords[kind]+':')+'\n'+list.slice(0,15).map(i=>'• '+i.who+'\n  '+site+i.link).join('\n')+(list.length>15?'\n…and '+(list.length-15)+' more':'')),
      'Open project operations: '+site+'/workspace/operations','Vetella AI Data Services'].join('\n\n')
  };
}

// One summary email each morning (08:00–12:00 EAT) per follow-up admin with something open.
export async function runOpsDigest(options={}){
  const {db,...mail}={...defaults(),...options};
  const due=await db('workspace_ops_digest_claim',null,{});
  if(!Array.isArray(due)||!due.length)return {sent:0};
  const results=await sendBatch(due.map(admin=>({from,to:[admin.email],...digestMessage(admin)})),'vetella-ops-digest',mail);
  return {sent:results.filter(r=>!r.error).length};
}

export async function runOpsJobs(options){
  const note=name=>error=>console.warn(name+' did not complete',error.status??'',error.dbCode??error.message);
  const [alerts,checkins,digest]=await Promise.all([runOpsAlerts(options).catch(note('Ops alerts')),
    runCheckins(options).catch(note('Check-ins')),runOpsDigest(options).catch(note('Ops digest'))]);
  return {alerts,checkins,digest};
}
