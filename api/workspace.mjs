import {operationInput} from '../server/project-operations.mjs';
import {direct} from '../server/direct.mjs';
import {publicBrief} from '../server/external-project.mjs';
import {reminders,sendReminders} from '../server/project-reminders.mjs';
import {pushReporter} from '../server/web-push.mjs';
import {manage} from '../server/agent.mjs';
import {sync} from '../server/project-card.mjs';
import {waitUntil,getCache} from '@vercel/functions';
import {recordAttempt,payment,configured} from '../server/iotec.mjs';
import {slots} from '../public/assets/promotion-rules.js';
import {courses} from '../public/assets/commerce.js';
import {recordActivity,activityEvent,report} from '../server/activity.mjs';
import {navigationPath} from '../public/assets/navigation-path.js';
import {pushConfig,pushEndpoint,subscriptionKeys,deliverPush,queuePush,flushChatAlerts} from '../server/web-push.mjs';
import {respond,groqEnabled,guideAnswer} from '../server/track-guide.mjs';
import {chatFile} from '../server/chat-files.mjs';
import {sendAdminInvitationEmail,sendCommittedNotificationEmails,sendProjectInvitationEmail} from '../server/notification-email.mjs';
const inviteErrors={
  'invite:email':'Enter a valid email address.',
  'invite:profile':'Finish setting up your Vetella profile as a contributor or client, then accept the invitation.',
  'invite:closed':'This invitation is no longer open. Refresh to see the latest status.',
  'invite:ineligible':'This person can’t take a project role. Their account must be verified and active, and you can’t invite yourself.',
  'invite:member':'This person already has that role on this project.',
  'invite:project':'This project has ended, so it can’t take new team members.',
  'invite:wait':'This invitation was emailed in the last 10 minutes. Please wait before resending it.'
};
import {markNotifications,notificationInbox,recordNotifications} from '../server/notifications.mjs';
import {createHmac} from 'node:crypto';
import {stateFor as loadState,withState,flatten,changes} from '../server/state.mjs';
import {perform} from '../server/actions.mjs';
import {database,endpoint} from '../server/workspace-db.mjs';
import {scheduleGuide} from '../server/guide-worker.mjs';
import {scheduleFollowUp} from '../server/payment-followup-run.mjs';
import {checkinRequest,runOpsAlerts,verifyCheckinLink} from '../server/ops-checkins.mjs';
import {voiceAction,purgeVoices} from '../server/voice.mjs';
const stateFor=load=>loadState(load,true);
const development=process.env.WORKSPACE_ENV==='development';
function parsed(raw){
  if(typeof raw!=='string')return raw;
  if(raw.length>3800000||!raw.includes('"checkin"'))return null;
  try{return JSON.parse(raw);}catch{return null;}
}
async function checkin(body,token,res){
  const input=body?.input;
  if(!input||typeof input!=='object'||Array.isArray(input)||JSON.stringify(body).length>3800000)return res.status(400).json({error:'Check the check-in. Attach fewer or smaller files.'});
  let email=null;
  if(input.link!=null){
    email=verifyCheckinLink(input.link);
    if(!email)return res.status(401).json({error:'This check-in link has expired. Open the latest check-in email or sign in.',expired:true});
  }else if(!token)return res.status(401).json({error:'Sign in to update your progress.'});
  let request;
  try{request=checkinRequest(input);}catch(e){return res.status(400).json({error:e.message});}
  try{
    const result=await database('workspace_checkin',email?null:token,{link_email:email,request});
    // Alert the follow-up admin at once instead of waiting for the next background run.
    if(request.op==='save')waitUntil(runOpsAlerts().catch(()=>console.warn('Ops alerts unavailable')));
    return res.status(200).json(result);
  }catch(e){
    if(e.dbCode==='42501')return res.status(403).json({error:'This account has no project to update.'});
    return res.status(e.status===400?400:503).json({error:e.status===400?e.message:'Please retry.'});
  }
}
export default async function handler(req,res){
  if(process.env.VERCEL_ENV==="preview")return res.status(403).json({error:"Design preview only."});
 res.setHeader('Cache-Control','private, no-store');res.setHeader('Vary','Authorization');
 if(req.method==='GET' && req.query?.project==='true-face-2026'){
   try{
     const brief=publicBrief(await database('true_face_brief',null,{}));
     return res.status(brief?200:404).json(brief??{error:'Project unavailable.'});
   }catch{return res.status(503).json({error:'Please retry.'});}
 }
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'POST required.'});}
 if(!process.env.WORKSPACE_SERVICE_KEY)return res.status(503).json({error:'Workspace service is unavailable.'});
 // Unfinished payments are followed up in the background, throttled across all servers.
 if(process.env.VERCEL==='1' && process.env.VERCEL_ENV==='production'){scheduleFollowUp(waitUntil);scheduleGuide(waitUntil);}
 const token=req.headers.authorization;
 const validToken=typeof token==='string'&&/^Bearer [A-Za-z0-9_.-]{16,12000}$/.test(token);
 // Progress check-ins open from a signed email link without signing in, or from the workspace when signed in.
 if(parsed(req.body)?.action==='checkin')return checkin(parsed(req.body),validToken?token:null,res);
 if(!validToken)return res.status(401).json({error:'A valid session is required.'});
 try{
 const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
 if(!body||JSON.stringify(body).length>(body.action==='discussion-post'?2850000:150000)||typeof body.action!=='string'||!body.input||Array.isArray(body.input)||typeof body.input!=='object')return res.status(400).json({error:'Invalid request.'});
 if(body.action==='voice'){
   // Native speaker voice profiles: the browser uploads the recording straight to storage through a signed link.
   try{
     const result=await voiceAction(body.input,request=>database('workspace_voice',token,{request}));
     if(['save','remove'].includes(body.input.op))waitUntil(purgeVoices(database).catch(()=>console.warn('Voice cleanup unavailable')));
     return res.status(200).json(result);
   }catch(e){
     const status=e.dbCode==='42501'?403:[400,503].includes(e.status)?e.status:503;
     return res.status(status).json({error:status===403?'Sign in again to continue.':status===400?e.message:e.message?.startsWith('Voice recording is not available')?e.message:'Please retry.'});
   }
 }
 if(body.action==='project-ops'){
   const payload=operationInput(body.input);
   try{
     if(payload.op.startsWith('plex-'))return res.status(200).json(await database('workspace_trainplex',token,{payload}));
     const result=await database('workspace_operations',token,{payload});
     // Tell the admin about new people, a thank-you or a check-in now, not at the next background run.
     if(['assign','assign-many','cheer'].includes(payload.op))waitUntil(runOpsAlerts().catch(()=>console.warn('Ops alerts unavailable')));
     if(result.posted){
       queuePush(waitUntil,database,token,['discussion:'+result.posted]);
       waitUntil(flushChatAlerts(database,token));
     }
     if(result.invite){
       // The invitation has committed, so send its email now and report whether it went out.
       const delivery=await sendProjectInvitationEmail(result.invite);
       if(delivery.error)console.error('Project invitation email failed',delivery.error);
       return res.status(200).json({project:result.project,emailed:!delivery.error,
         notice:delivery.error?'Invitation saved, but the email could not be sent. Use Resend in Pending invitations.':
           'Invitation emailed to '+result.invite.name+'. They’ll get access once they accept.'});
     }
     if(['edit','create'].includes(payload.op))waitUntil(database('workspace_load',token,{}).then(load=>sync(getCache(),load.rows)).catch(()=>{}));
     return res.status(200).json(result);
   }catch(e){
     if(e.dbKey&&inviteErrors[e.dbKey])return res.status(409).json({error:inviteErrors[e.dbKey]});
     if(e.dbCode==='42501')return res.status(403).json({error:'This account does not have access to that project or assignment.'});
     if(payload.op.startsWith('plex-')){
       if(e.dbCode==='23505')return res.status(409).json({error:'That TrainPlex number or contributor is already on the list. Refresh and check the existing entry.'});
       if(e.dbCode==='40001')return res.status(409).json({error:'Someone else just updated this. Refresh and check your edits.'});
       if(e.dbCode==='P0001')return res.status(400).json({error:'Check the contributor match and report date. Older reports cannot replace newer ones.'});
     }
     if(e.dbCode==='23505')return res.status(409).json({error:payload.op==='book'?'This receipt reference was already recorded.':'This success has already been credited.'});
     if(e.dbCode==='P0001'&&['quote','book','release','settle','lead'].includes(payload.op))
       return res.status(409).json({error:'The balance, lead or allocation changed. Refresh Earnings and review it again.'});
     if(e.dbCode==='P0001')return res.status(409).json({error:payload.op==='grant'?'Choose a verified, active member without platform admin access or an outstanding invitation.':'This action is unavailable. Refresh and check the latest assignment or outcome.'});
     throw e;
   }
 }
 if(body.action==='setup-step'){
   const step=body.input.step;
   if(!['basics','consent'].includes(step))return res.status(400).json({error:'Invalid stage.'});
   await database('workspace_guide_step',token,{stage_name:step,period_days:null});
   return res.status(200).json({ok:true});
 }
 if(body.action==='guide-private'){
   const {track,text}=body.input;
   if(!['community','language','annotation','evaluation','video'].includes(track)||typeof text!=='string'||!text.trim()||text.length>400)
     return res.status(400).json({error:'Please ask a short question.'});
   const {data,user}=stateFor(await database('workspace_load',token,{}));
   if(user?.role!=='contributor'||user.paused||track!=='community'&&!data.trackMembers.some(m=>m.email===user.email&&m.track===track))
     return res.status(403).json({error:'Join the track first.'});
   if(!await database('workspace_guide_step',token,{stage_name:'private',period_days:null}))
     return res.status(429).json({error:'Wait 10 seconds between questions. You can ask up to 12 private questions per day.'});
   const answer=await guideAnswer({task:track==='community'?'@community':'@track:'+track,text:'@groq '+text,shareWithGroq:true});
   return res.status(200).json({answer});
 }
 if(body.action==='agent'){
   if(req.headers.origin && req.headers.origin!=='https://vetelladata.com' && !development)return res.status(403).json({error:'Use the Vetella workspace.'});
   return res.status(200).json(await manage(body.input,(op,args)=>database('vetella_agent',token,{op,args})));
 }
 if(['admin-directory','promote-user','delivery-log'].includes(body.action)){
   const {user}=stateFor(await database('workspace_load',token,{}));
   if(user?.role!=='admin'||user.paused)return res.status(403).json({error:'Active administrator access required.'});
   if(body.action==='delivery-log')return res.status(200).json(await database('workspace_mail_history',token,{cursor_at:body.input.before||null}));
   if(!user.opsOwner)return res.status(403).json({error:'Only the CEO can grant access.'});
   const promote=body.action==='promote-user';
   const {email,id,confirmation}=body.input;
   if(promote&&(!id||typeof id!=='string'||!email||typeof email!=='string'||email===user.email||email!==confirmation))
     return res.status(400).json({error:'Confirm the exact account email.'});
   try{
     return res.status(200).json(await database('workspace_promotions',token,{target_email:promote?email:null,target_id:promote?id:null}));
   }catch(error){
     if(error.dbCode==='P0001')return res.status(409).json({error:'Account is no longer eligible. Refresh the user list.'});
     throw error;
   }
 }
 if(body.action==='admin-invite'){
   const address=typeof body.input.address==='string'?body.input.address.trim().toLowerCase():'';
   if(address.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))return res.status(400).json({error:'Enter a valid email address.'});
   const inviteResponse=await fetch(endpoint+'studio_invite',{method:'POST',headers:{Authorization:token,'Content-Type':'application/json'},
     body:JSON.stringify({address}),signal:AbortSignal.timeout(15000)});
   const invitation=await inviteResponse.json();
   if(!inviteResponse.ok){
     const denied=inviteResponse.status===401||inviteResponse.status===403||invitation.code==='42501';
     return res.status(denied?403:503).json({error:denied?'Only an accepted administrator can send invitations.':'Could not create the administrator invitation.'});
   }
   if(invitation==='already_admin')return res.status(200).json({status:'already_admin'});
   const delivery=await sendAdminInvitationEmail(address);
   if(delivery.error){
     console.error('Administrator invitation email failed',delivery.error);
     return res.status(503).json({error:delivery.error==='email_not_configured'?
       'The invitation is created, but email delivery is not configured.':'The invitation is created, but its email could not be sent. Retry to send it again.'});
   }
   return res.status(200).json({status:'sent'});
 }
 if(body.action==='browser-push'){
   const {operation,endpoint,keys}=body.input;
   const vapid=pushConfig();
   if(!['status','enable','disable','test'].includes(operation))return res.status(400).json({error:'Choose a browser notification action.'});
   if(!vapid && operation==='status')return res.status(200).json({configured:false,enabled:false});
   if(!vapid && operation!=='disable')return res.status(503).json({error:'Browser notifications are unavailable.'});
   const normalized=pushEndpoint(endpoint);
   const validKeys=operation==='enable'?subscriptionKeys(keys):null;
   if(((endpoint!=null || operation!=='status')&&!normalized) || (operation==='enable'&&!validKeys))
     return res.status(400).json({error:'This browser’s push subscription is unsupported or invalid.'});
   const device=await database('workspace_push_device',token,{
     operation,device_endpoint:normalized,device_keys:validKeys
   });
   if(operation==='status')return res.status(200).json({...device,configured:true,publicKey:vapid.publicKey});
   if(operation!=='test')return res.status(200).json(device);
   if(device.status==='wait')return res.status(429).json({error:'Wait 30 seconds before sending another test.'});
   if(device.status!=='ready')return res.status(409).json({error:'Enable browser notifications first.'});
   const delivery=await deliverPush({id:crypto.randomUUID(),subscription:device.subscription,test:true},{vapid});
   if(delivery==='expired'){
     await database('workspace_push_report',token,{retired_ids:[device.deviceId],sent_count:0,failed_count:0,opened_count:0});
     return res.status(410).json({error:'This subscription expired. Enable notifications again.'});
   }
   if(delivery!=='sent')return res.status(503).json({error:'The browser push service could not accept this test.'});
   return res.status(200).json({ok:true});
 }
 if(body.action==='delete-account'){
   const target=typeof body.input.email==='string'?body.input.email.trim().toLowerCase():'';
   const confirm=typeof body.input.confirm==='string'?body.input.confirm.trim().toLowerCase():'';
   if(!target||target.length>254||!confirm||confirm.length>254)return res.status(400).json({error:'Type the account email to confirm.'});
   const result=await database('workspace_delete_account',token,{target_email:target,confirm_email:confirm});
   console.info('Account deleted by an administrator',JSON.stringify(result));
   return res.status(200).json(result);
 }
 if(body.action==='member-awards'){
   const {user,data}=loadState(await database('workspace_load',token,{}));
   if(user?.role!=='admin'||user.paused)return res.status(403).json({error:'Admin access required.'});
   const awards=data.courseCertificates.filter(c=>c.email===body.input.member).map(({title,date})=>({title,date}));
   return res.status(200).json({awards});
 }
 if(body.action==='direct'){
   const load=await database('workspace_load',token,{});
   return res.status(200).json(direct(loadState(load),load.rows,body.input).result);
 }
 if(body.action==='notifications'){
   const state=stateFor(await database('workspace_load',token,{}));
   return res.status(200).json(withState(state,()=>notificationInbox(state)));
 }
 if(body.action==='navigation-event'){
   const {id,sequence,path,standalone}=body.input;
   if(typeof id!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)||
      !Number.isInteger(sequence)||sequence<1||sequence>1000||typeof standalone!=='boolean'||
      (path===null?standalone:navigationPath(path)!==path))
     return res.status(400).json({error:'Invalid navigation event.'});
   await database('workspace_record_navigation',token,{navigation_id:id,visit_number:sequence,page_path:path,standalone_mode:standalone});
   return res.status(200).json({ok:true});
 }
 if(body.action==='analytics' || body.action==='analytics-sessions'){
   const {days,email,offset}=body.input;
   if(![1,7,30,90].includes(days))return res.status(400).json({error:'Select a reporting period.'});
   const state=stateFor(await database('workspace_load',token,{}));
   if(state.user?.role!=='admin'||state.user.paused)return res.status(403).json({error:'Administrator access required.'});
   if(body.action==='analytics-sessions'){
     if(typeof email!=='string'||!Number.isInteger(offset)||offset<0||
        !state.data['vetella-test-profiles'].some(p=>p.email===email&&p.role==='contributor'))
       return res.status(400).json({error:'Select a contributor and session page.'});
     const sessions=await database('workspace_navigation_report',token,{period_days:days,contributor_email:email,session_offset:offset});
     return res.status(200).json(sessions);
   }
   const [raw,pwa,push,setup]=await Promise.all([
     database('workspace_activity',token,{activity_name:null,period_days:days}),
     database('workspace_navigation_report',token,{period_days:days,contributor_email:null,session_offset:0}),
     database('workspace_push_summary',token,{period_days:days}).catch(()=>null),
     database('workspace_guide_step',token,{stage_name:'report',period_days:days}).catch(()=>null)
   ]);
   return res.status(200).json({...report(state.data,{...raw,pwa,push},days),setup});
 }
 if(body.action==='promotion-event'){
   const {event,slot,id}=body.input;
   if(!['viewed','clicked','dismissed'].includes(event)||typeof slot!=='string'||!Object.hasOwn(slots,slot)||typeof id!=='string')
     return res.status(400).json({error:'Invalid event.'});
   const state=stateFor(await database('workspace_load',token,{}));
   if(withState(state,()=>courses().some(c=>c.id===id&&c.published&&!c.draftOnly)))
     recordActivity(database,token,state,'course promotion '+event,{placement:slot,course:id});
   return res.status(200).json({ok:true});
 }
 if(body.action==='studio-read'){
   const state=stateFor(await database('workspace_load',token,{}));
   return res.status(200).json(perform(state,'studio-read',{}));
 }
 if(body.action==='project-reminders'){
   const load=await database('workspace_load',token,{});
   const state=stateFor(load);
   if(state.user?.role!=='admin'||state.user.paused)return res.status(403).json({error:'Admin access required.'});
   const changes=reminders(state);
   if(changes.length){
     await database('workspace_commit',token,{expected:load.revision,changes,fingerprint:null});
     const vapid=pushConfig();
     waitUntil((async()=>{
       const stats={sent:0,failed:0,retired:[]};
       await sendReminders(changes,{
         targets:ids=>vapid?database('workspace_push_targets',token,{notice_ids:ids}):[],
         push:async device=>{
           const result=await deliverPush(device,{vapid});
           if(result==='expired')stats.retired.push(device.deviceId);
           else stats[result]++;
           return result;
         },
         email:rows=>sendCommittedNotificationEmails(rows)
       });
       if(stats.sent||stats.failed||stats.retired.length)await pushReporter(database,token)(stats);
     })().catch(()=>console.warn('Project reminder delivery incomplete')));
   }
   return res.status(200).json({queued:changes.length});
 }
 if(body.action==='snapshot'){
   const stage=body.input.identityOnly===true?'signin':body.input.openWorkspace===true?'open':null;
   const load=await database('workspace_load',token,{}).catch(error=>{
     if(stage)console.warn('auth.workspace_request_failed',stage,error.status??503);
     throw error;
   });
   const state=stateFor(load);
   if(stage&&!state.user)console.warn('auth.workspace_identity_missing',stage);
   if(body.input.openWorkspace===true)recordActivity(database,token,state,"workspace opened");
   if(state.user && !body.input.identityOnly && body.input.openWorkspace===true)waitUntil(sync(getCache(),load.rows).catch(()=>{}));
   // Sign-in only needs the verified identity and onboarding status.
   return res.status(200).json(body.input.identityOnly===true?{user:state.user}:{...withState(state,()=>perform(state,"snapshot",body.input)),mobileMoney:configured()});
 }
 if(body.action==='chats'){
   try {
     const rooms=await database('workspace_chats',token,{include_tasks:process.env.WORKSPACE_DISCUSSIONS==='enabled'});
     if(!Array.isArray(rooms)) throw Object.assign(Error('Invalid chat response'),{status:503});
     return res.status(200).json(rooms);
   } catch(error) {
     console.warn('Chat previews failed',error.status??503,error.dbCode??error.name);
     throw error;
   }
 }
 if(body.action==='discussion' || body.action==='discussion-post' || body.action==='chat-file'){
   // Community and Track forums are shared rooms that work without task discussions.
   const community=body.input.task==='@community'||/^@track:(language|video|annotation|evaluation)$/.test(body.input.task??'');
   if(!community && process.env.WORKSPACE_DISCUSSIONS!=='enabled')return res.status(503).json({error:'Task discussions are unavailable.'});
   const {task,before,parent,text,visibility}=body.input;
   const post=body.action==='discussion-post';
   const download=body.action==='chat-file';
   if(post && task==='true-face-2026' && body.input.file!=null)return res.status(400).json({error:'Use Train Plex only. Do not send project files here.'});
   const upload=post && body.input.file!=null?chatFile(body.input.file):null;
   if(download && (!body.input.id || !validMessageId(body.input.id)))return res.status(400).json({error:'Invalid message.'});
   if(community && post && visibility!=='shared')
     return res.status(400).json({error:'Community and track forum messages are shared. Use a task discussion for private messages.'});
   function validMessageId(value){return typeof value==='string' && /^[1-9][0-9]{0,17}$/.test(value);}
   const validId=value=>value==null || validMessageId(value);
   if(typeof task!=='string' || !task || task.length>160 || !validId(before) || !validId(parent) ||
      (post && (typeof text!=='string' || (!text.trim() && !upload) || [...text.trim()].length>2000 || !['shared','private'].includes(visibility))))
     return res.status(400).json({error:'Check the message and discussion details.'});
   const result=await database('workspace_media',token,{
     upload,download_id:download?body.input.id:null,
     task_id:task,before_id:post?null:before??null,post_body:post?(text.trim()||upload.name):null,
     reply_to:post?parent??null:null,private_thread:post && visibility==='private'
   });
   if(post && validMessageId(result.posted)){
     queuePush(waitUntil,database,token,['discussion:'+result.posted]);
     waitUntil(flushChatAlerts(database,token));
   }
   if(post && validMessageId(result.posted) &&
      result.messages?.some(m=>m.id===result.posted && m.mine && !m.private && !m.admin && !m.file))
     waitUntil(respond(body.input,result.posted,(name,args)=>database(name,token,args),result.messages)
       .then(posted=>posted && flushChatAlerts(database,token))
       .catch(()=>console.warn('Track guide reply unavailable')));
   if(community && !download)result.groq=groqEnabled();
   return res.status(200).json(result);
 }
 if(body.action==='notification-read' && body.input.push===true)
   waitUntil(database('workspace_push_report',token,{retired_ids:[],sent_count:0,failed_count:0,opened_count:1})
     .catch(()=>console.warn('Push open could not be counted.')));
 if(body.action==='onboard'&&body.input.project==='true-face-2026'){
   const brief=publicBrief(await database('true_face_brief',null,{}));
   if(!brief||brief.unavailable)throw Error(brief?.unavailable||'Project unavailable.');
 }
 let rejected;
 for(let attempt=0;attempt<3;attempt++){
 const load=await database('workspace_load',token,{}),state=stateFor(load),before=flatten(structuredClone(state.data));
 if(rejected){
   const row=state.data['vetella-course-orders'].find(o=>o.email===state.user?.email && o.id===body.input.id && o.iotecAttempt===rejected && o.status==='pending');
   if(!row)return res.status(200).json({status:'unknown'});
   delete row.iotecAttempt;
   recordAttempt(row,'rejected','Mobile Money request was not accepted');
 }
 const chat=body.action==='direct-send'?direct(state,load.rows,body.input,true):null;
 const result=chat?chat.result:rejected?{status:'failed',kind:'rejected',reason:''}:['payment-start','payment-check'].includes(body.action)?
   await withState(state,()=>payment(state,body.action,body.input)):
   withState(state,()=>body.action==='notification-read'?
   markNotifications(state,body.input.id):perform(state,body.action,body.input));
 let diff=chat?chat.writes:changes(before,flatten(state.data));
 if(!chat && diff.length && body.action!=='notification-read'){
   withState(state,()=>recordNotifications(state,diff,before,body.action));
   diff=changes(before,flatten(state.data));
 }
 if(diff.length){
 const ip=String(req.headers['x-vercel-forwarded-for']??req.socket?.remoteAddress??'unknown').split(',')[0];
 const fingerprint=body.action==='enquiry'?createHmac('sha256',process.env.WORKSPACE_SERVICE_KEY).update(ip).digest('hex'):null;
 try{await database('workspace_commit',token,{expected:load.revision,changes:diff,fingerprint});}
 catch(e){if(e.status===409 && attempt<2)continue;throw e;}
 if(diff.some(([kind,,,row])=>kind==='trackMember' && row))waitUntil(flushChatAlerts(database,token));
 if(diff.some(([k])=>k==='task'))await sync(getCache(),diff).catch(()=>{});
 if(body.action==='payment-start' && result.send){
   try{
     const reply=await result.send();
     if(reply.rejected){
       rejected=result.reservation;
       attempt=-1;
       continue;
     }
   }catch{
     // A network timeout may still mean the prompt reached the payer. Never send twice.
     return res.status(200).json({status:'unknown'});
   }
   return res.status(200).json({status:'pending'});
 }
 if(body.action==='study-reminder'){
   const sent=await sendCommittedNotificationEmails(diff).catch(()=>[]);
   result.emailAccepted=Boolean(sent[0]?.emailId);
   return res.status(200).json(result);
 }
 const delivery=sendCommittedNotificationEmails(diff,{
   saleRecipients:()=>database('workspace_sale_recipients',token,{})
 }).then(results=>{
   for(const item of results)if(item.error)console.error('Workspace notification email failed',item.id,item.error);
 }).catch(()=>console.error('Workspace notification email delivery could not complete.'));
 const noticeIds=diff.filter(([kind,,,notice])=>kind==='notification'&&notice).map(([,id])=>id);
 queuePush(waitUntil,database,token,noticeIds);
 if(process.env.VERCEL_ENV==='production')waitUntil(delivery);
 else await delivery;
 }
 if(diff.length||body.action==="referral-link")recordActivity(database,token,state,activityEvent(body.action,result));
 return res.status(200).json(result??{ok:true});
 }
 }catch(e){return res.status(e.status??400).json({error:e.status||!(e instanceof TypeError)?e.message:'Invalid input or temporarily unavailable service.'});}
}
