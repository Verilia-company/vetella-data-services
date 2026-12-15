import {coursePath,esc} from '../public/assets/course-view.mjs';

const origin='https://vetelladata.com';
const formatDate=new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Kampala',dateStyle:'medium',timeStyle:'short'});
const labels={
  receipt:['Your Vetella payment receipt','Start learning'],
  sale:['New Vetella Academy sale','View order'],
  'payment-failed':['Your Mobile Money payment did not complete','Review payment'],
  'course-refund':['Vetella recorded your course refund','View purchases'],
  'learning-reward':['You earned Vetella learning points','View points'],
  certificate:['Your Vetella Academy certificate is ready','View certificate'],
  'course-access':['Your Vetella course is ready','Start learning']
};

export function academyMessage(notice,changes){
  const kind=notice.recordKind;
  if(!Object.hasOwn(labels,kind))return;
  if(kind==='learning-reward' && notice.title!=='Learning points earned')return;
  const [subject,cta]=labels[kind];
  const [,,,row]=changes.find(([type,id])=>id===notice.recordId &&
    type===(kind==='certificate'?'certificate':kind==='learning-reward'?'learningReward':'order'))??[];
  if(!row)return;
  let href=new URL(notice.link,origin).href;
  const lines=[row.title||'Vetella Academy'];
  if(kind==='receipt'||kind==='course-access'||kind==='payment-failed'){
    const course=new URL(coursePath(row.course),origin);
    if(course.origin===origin && course.pathname.startsWith('/academy/'))href=course.href;
  }
  if(kind==='certificate')lines.push('Congratulations on completing your course. Your certificate is ready to download and share.',row.id);
  else if(kind==='learning-reward')lines.push('Your referral earned you '+row.points+(row.points===1?' point.':' points.')+' Use your points towards another course.');
  else if(kind==='course-access')lines.push('You now have access to this course. No cash payment was needed.');
  else{
    const amount='UGX '+Number(row.amount).toLocaleString('en');
    if(kind==='payment-failed')lines.push('Payment of '+amount+' was unsuccessful. If you were debited, contact us before trying again.');
    else if(kind==='course-refund')lines.push(row.amount?'Refund recorded · '+amount:'Course order reversed.','Access through this purchase has ended.');
    else lines.push('Amount paid · '+amount);
    if(row.points)lines.push('Learning points · '+row.points);
    lines.push('Order · '+row.id.slice(0,8).toUpperCase());
    if(kind==='receipt' && row.paymentReference)lines.push('Transaction reference · '+row.paymentReference);
    lines.push(formatDate.format(new Date(notice.date))+' EAT');
  }
  const thanks=kind==='receipt'?'Thank you for learning with Vetella. Start your first lesson and put your new skills into practice.':'';
  const catalogue=origin+'/academy';
  const text=[subject,...lines,...(thanks?[thanks]:[]),cta,href,
    ...(thanks?['Explore more Vetella Academy courses',catalogue]:[]),'Vetella Academy'].join('\n\n');
  const html='<div style="background:#f4f7fc;padding:24px 12px;font:16px/1.5 Arial,sans-serif;color:#132447">'+
    '<div style="max-width:500px;margin:auto;background:white;padding:24px;border-radius:20px">'+
    '<img src="'+origin+'/assets/workspace-192.png" width="44" height="44" alt="Vetella" style="vertical-align:middle;border-radius:10px"> <strong>Vetella Academy</strong>'+
    '<h1 style="font-size:24px;line-height:1.25">'+esc(subject)+'</h1>'+
    lines.map((line,i)=>'<p style="overflow-wrap:anywhere;margin:10px 0;font-weight:'+(i?'400':'700')+'">'+esc(line)+'</p>').join('')+
    (thanks?'<p>'+thanks+'</p>':'')+
    '<a style="display:inline-block;margin:16px 0;padding:12px 20px;border-radius:12px;background:#2849bc;color:white;text-decoration:none;font-weight:bold" href="'+esc(href)+'">'+esc(cta)+'</a>'+
    (thanks?'<p>Keep building your skills. <a href="'+catalogue+'">Explore more Academy courses</a>.</p>':'')+
    '<p style="font-size:13px;color:#495d79">Need help? <a href="'+origin+'/contact">Contact Vetella</a></p></div></div>';
  return {subject,text,html};
}
