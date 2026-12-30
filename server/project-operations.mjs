import {trainplexInput} from './trainplex.mjs';
// The database resolves the actor from the verified session. Only forward
// allow-listed request fields. Never forward caller roles or account IDs as actor.
export function operationInput(input){
 const {op}=input;
 if(typeof op==='string'&&op.startsWith('plex-'))return trainplexInput(input);
 const clean={op};
 const invalid=(message='Check your project details.')=>{throw Object.assign(Error(message),{status:400});};
 function field(key,max,required=true){
   const v=input[key]??'';
   if(typeof v!=='string'||v.length>max||(required&&!v.trim()))invalid();
   return clean[key]=v.trim();
 }
 function id(key){
   if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(field(key,36)))invalid();
 }
 if(op==='index'||op==='figures')return clean;
 // The invitee answers by invitation ID; the database checks it belongs to them.
 if(op==='accept'||op==='decline'){id('invite');return clean;}
 if(op!=='create'&&!/^[\w-]+$/.test(field('project',160)))invalid();
 switch(op){
   case 'intent':case 'read':case 'balance':break;
   case 'lead':id('member');break;
   case 'quote':case 'book':case 'release':
     if(op==='release'||(op==='quote'&&input.receipt))id('receipt');
     else if(field('reference',100).length<3)invalid('Enter the client payment reference.');
     if(op!=='quote'&&!/^[a-f0-9]{32}$/.test(field('version',32)))invalid('Preview this allocation again.');
     break;
   case 'settle':
     id('receipt');id('member');
     if(!['lead','follow'].includes(field('category',10))||field('reference',100).length<3)invalid('Enter the completed payout reference.');
     break;
   // Roles are offered by invitation to a member chosen from the search results.
   case 'candidates':
     if(field('query',254,false).length<2)invalid('Type at least two letters of a name or email.');
     break;
   case 'invite':
     // A member chosen from the search results, or an email that has no account yet.
     if(input.member)id('member');
     else if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(field('email',254).toLowerCase()))invalid('Enter a valid email address.');
     else clean.email=clean.email.toLowerCase();
     if(!['project','follow'].includes(field('role',10)))invalid();
     break;
   case 'resend':case 'cancel-invite':id('invite');break;
   case 'assign':id('agent');id('member');break;
   case 'revoke':id('member');break;
   case 'points':
     if(!/^[1-9]\d{0,4}$/.test(field('points',5))||+clean.points>10000)invalid('Use whole points.');
     // Success points are not a second cash entitlement.
     clean.ugx='';
     break;
   case 'review':
     if(!/^[1-9]\d{0,17}$/.test(field('report',18))||!['Confirmed','Declined'].includes(field('decision',12)))invalid();
     break;
   case 'moderate':
     if(!/^[1-9]\d{0,17}$/.test(field('message',18)))invalid();
     break;
   case 'thread':case 'post':
     if(input.channel==='personal')clean.channel='personal';
     else if(input.member)id('member');
     if(op==='post')field('note',2000);
     break;
   // A follow-up admin opened a way to reach the contributor; the database records it for feedback.
   // A check-in screenshot; the database checks this admin may see that contributor.
   case 'checkin-file':
     if(!/^[1-9][0-9]{0,17}$/.test(field('file',18)))invalid();
     break;
   case 'touch':
     id('member');
     if(!['Call','WhatsApp','Email'].includes(field('channel',10)))invalid();
     break;
   case 'report':
     id('member');field('outcome',30);
     if(field('note',1200).length<3)invalid('Include a short note.');
     if(field('next',32,false)&&!Number.isFinite(Date.parse(clean.next)))invalid();
     break;
   case 'create':case 'edit':{
     field('title',100);field('description',300);field('instructions',4000);field('skill',80);
     const url=field('url',1600,false);
     if(url&&url!=='/resources/annotation-checklist'&&!/^https:\/\/[^\s]+$/i.test(url))invalid('Use an HTTPS resource link.');
     const day=field('deadline',10,false);
     if(day&&(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day))invalid('Choose a valid deadline.');
     if(op==='create'){
       if(field('currency',3)!=='USD'||!/^\d{1,8}(\.\d{1,2})?$/.test(field('reward',11)))invalid('Enter the contributor reward in USD, with up to two decimal places.');
     }else{
       if(input.updated!=null)field('updated',60);
       if(!['draft','published'].includes(field('status',12)))invalid();
     }
     break;
   }
   default:invalid();
 }
 return clean;
}
