import {logEmail} from './mail-log.mjs';
import {createHash} from 'node:crypto';
import {academyMessage} from './academy-email.mjs';

const subjectByTitle=new Map([
  ['Task assigned','You have a new Vetella task'],
  ['Revision requested','Your Vetella submission needs a revision'],
  ['Payout recorded','Vetella recorded your payout'],
  ['Referral payout recorded','Vetella recorded your referral payout']
]);

function applicationMessage(notice,link){
  return {
    subject:'We received your Vetella task application',
    text:[
      'Thanks for applying for '+notice.detail+'. Your application is pending review. You can check its status in your workspace.',
      'Check your application\n'+link.href,
      'Complete any remaining profile details and keep your skills, languages and availability up to date.\nhttps://vetelladata.com/workspace/profile',
      'Explore Vetella Academy and take courses to build the skills you need for future tasks.\nhttps://vetelladata.com/academy',
      'Need help with your application, profile or courses? Visit the Help Centre.\nhttps://vetelladata.com/help',
      'Vetella AI Data Services'
    ].join('\n\n')
  };
}

export async function sendCommittedNotificationEmails(changes,{apiKey=process.env.RESEND_API_KEY,send=fetch,saleRecipients=async()=>[],pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}){
  const results=[];
  let sent=0;
  async function deliver(id,notice,email,message){
    const result=apiKey?await transmit(id,notice,email,message):{id,error:'email_not_configured'};
    await logEmail(email,message?.subject||subjectByTitle.get(notice.title)||notice.title,result);
    return result;
  }
  async function transmit(id,notice,email,message){
    if(sent++)await pause(550);
    const link=new URL(notice.link,'https://vetelladata.com');
    if(link.origin!=='https://vetelladata.com' || !link.pathname.startsWith('/workspace/'))return {id,error:'invalid_notification_link'};
    const body=JSON.stringify({
      from:'Vetella Data <notifications@notify.vetelladata.com>',
      to:[email],
      ...(message??(notice.recordKind==='task-application'?applicationMessage(notice,link):{
        subject:subjectByTitle.get(notice.title),
        text:notice.title+'\n\n'+notice.detail+'\n\nOpen your workspace\n'+link.href+'\n\nVetella AI Data Services'
      }))
    });
    for(let attempt=0;attempt<2;attempt++){
      try{
        const response=await send('https://api.resend.com/emails',{method:'POST',headers:{
          Authorization:'Bearer '+apiKey,'Content-Type':'application/json','Idempotency-Key':'vetella-notice/'+id
        },body,signal:AbortSignal.timeout(2500)});
        const result=await response.json();
        if(response.ok && result.id)return {id,emailId:result.id};
        const throttled=result.name==='rate_limit_exceeded';
        if(attempt===1 || (response.status<500 && result.name!=='concurrent_idempotent_requests' && !throttled))
          return {id,error:'resend_'+response.status};
        if(throttled)await new Promise(resolve=>setTimeout(resolve,1000));
      }catch{
        if(attempt===1)return {id,error:'resend_unreachable'};
      }
    }
  }
  for(const [kind,id,,notice] of changes){
    if(kind!=='notification'||!notice)continue;
    const chat=notice.recordKind==='direct'&&changes.find(([kind,key])=>kind==='directMessage'&&key===notice.recordId)?.[3];
    const message=chat?{
      subject:'New private message on Vetella',
      text:[chat.admin?'A Vetella administrator sent you a private message.':'You received a reply in your private Vetella chat.',
        chat.text.split('\n').map(line=>'> '+line).join('\n'),
        'Reply securely in Vetella\nhttps://vetelladata.com'+notice.link,
        'Replies to this email won’t appear in the chat.'].join('\n\n')
    }:notice.recordKind==='project-reminder'?{
      subject:notice.title,
      text:[notice.detail,'Open True Face\nhttps://vetelladata.com'+notice.link,
        'Participation is voluntary. To stop these reminders, open the project and turn off “Remind me if I pause this project”.',
        'Vetella AI Data Services'].join('\n\n')
    }:notice.recordKind==='guide-announcement'?{
      subject:notice.title,
      text:[notice.detail,'Join the conversation\nhttps://vetelladata.com'+notice.link,
        'You received this because you joined the track. To mute practice announcements, open Tracks and turn off “Receive practice announcements”.\nhttps://vetelladata.com/workspace/tracks',
        'Vetella Guide · Automated message'].join('\n\n')
    }:academyMessage(notice,changes);
    if(!message&&notice.recordKind!=='task-application'&&!subjectByTitle.has(notice.title))continue;
    if(notice.email){
      results.push(await deliver(id,notice,notice.email,message));
    }else if(notice.recordKind==='sale'&&message){
      try{
        const recipients=new Set(await saleRecipients());
        for(const email of recipients){
          const suffix=createHash('sha256').update(email).digest('hex').slice(0,24);
          results.push(await deliver(id+'-'+suffix,notice,email,message));
        }
      }catch{results.push({id,error:'sale_recipients_unavailable'});}
    }
  }
  return results;
}

export async function sendAdminInvitationEmail(email,options){
  const result=await inviteEmail(email,options);
  await logEmail(email,"You're invited to manage Vetella courses",result);
  return result;
}
async function inviteEmail(email,{apiKey=process.env.RESEND_API_KEY,send=fetch}={}){
  if(!apiKey)return {error:'email_not_configured'};
  const recipient=typeof email==='string'?email.trim().toLowerCase():'';
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)||recipient.length>254)return {error:'invalid_recipient'};
  const body=JSON.stringify({
    from:'Vetella Data <notifications@notify.vetelladata.com>',
    to:[recipient],
    subject:"You're invited to manage Vetella courses",
    text:'An administrator invited you to manage courses in the Vetella workspace. Sign in with '+recipient+' and accept your invitation at https://vetelladata.com/auth?next=%2Fworkspace%2Fcourses\n\nVetella AI Data Services'
  });
  try{
    const response=await send('https://api.resend.com/emails',{method:'POST',headers:{
      Authorization:'Bearer '+apiKey,'Content-Type':'application/json'
    },body,signal:AbortSignal.timeout(5000)});
    const result=await response.json();
    return response.ok&&result.id?{emailId:result.id}:{error:'resend_'+response.status};
  }catch{return {error:'resend_unreachable'};}
}


const roleTitle={project:'project admin',follow:'follow-up admin'};
// Invitation to a project role. Access starts only when the person accepts in the workspace.
export function projectInvitationMessage(invite){
  const link='https://vetelladata.com/auth?next='+encodeURIComponent('/workspace/operations?invite='+invite.id);
  const role=roleTitle[invite.role];
  return {
    subject:'You’re invited to join '+invite.title+' as a '+role,
    text:[
      invite.newcomer?'Hello,':'Hello '+invite.name+',',
      (invite.from||'Vetella')+' invited you to join '+invite.title+' as a '+role+'.',
      invite.role==='project'?'Project admins manage sign-ups, the follow-up team, project chat and settings for this project.':
        'Follow-up admins help the contributors assigned to them finish their work and report on their progress.',
      (invite.newcomer?'Create your Vetella account and accept the invitation\n':'Review and accept the invitation\n')+link,
      invite.newcomer?'Sign up with this email address ('+invite.email+') so the invitation finds you. If you weren’t expecting this, you can ignore this email.':
        'Sign in with this email address. If you weren’t expecting this, you can decline it in the workspace or ignore this email.',
      'Vetella AI Data Services'
    ].join('\n\n')
  };
}
export async function sendProjectInvitationEmail(invite,{apiKey=process.env.RESEND_API_KEY,send=fetch,log=logEmail}={}){
  const message=projectInvitationMessage(invite);
  let result;
  if(!apiKey)result={error:'email_not_configured'};
  else if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(invite.email||'')||invite.email.length>254)result={error:'invalid_recipient'};
  else try{
    const response=await send('https://api.resend.com/emails',{method:'POST',headers:{
      Authorization:'Bearer '+apiKey,'Content-Type':'application/json',
      // One email per send: a resend uses the new send time.
      'Idempotency-Key':'vetella-project-invite/'+invite.id+'/'+(invite.sent||'')
    },body:JSON.stringify({from:'Vetella Data <notifications@notify.vetelladata.com>',to:[invite.email],...message}),signal:AbortSignal.timeout(5000)});
    const body=await response.json();
    result=response.ok&&body.id?{emailId:body.id}:{error:'resend_'+response.status};
  }catch{result={error:'resend_unreachable'};}
  await log(invite.email,message.subject,result);
  return result;
}
