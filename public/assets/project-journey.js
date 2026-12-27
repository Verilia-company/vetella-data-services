// Vetella records signatures, review requests, decisions and payouts.
// The video and partner app checkpoints are reported by contributors.
export function journey(task,record,entry){
  const stages=(task.external.stages??[]).filter(s=>s!=='Blocked');
  const signed=record.signatures.length===2;
  const submitted=!!entry;
  const approved=entry?.status==='Approved';
  const blocked=record.status==='Blocked'&&!approved;
  const revision=entry?.status==='Revision requested';
  const index=stages.indexOf(blocked?record.beforeBlock:record.status);
  const steps=[
    {label:'Sign both documents',done:signed},
    {label:'Watch the introduction',done:!!record.videoConfirmedAt,reported:true},
    ...stages.map((label,i)=>({label,done:submitted||i<=index,reported:true})),
    {label:'Request review',done:submitted},
    {label:'Get approval',done:approved},
    {label:'Payout recorded',done:!!entry?.paidAt}
  ];
  const nextStage=stages[index+1];
  const current=record.withdrawn?'Withdrawn':entry?.paidAt?'Paid':blocked?'Blocked':entry?.status||
    (!signed?'Signing documents':index>=0?stages[index]:record.videoConfirmedAt?'Introduction watched':'Registered');
  const next=!signed?'Review the second document':blocked?'Get help with your project':
    entry?.paidAt?'View your earnings':approved?'Check your payout status':revision?'Read feedback and correct your submission':
    submitted?'Check your review status':!record.videoConfirmedAt&&index<0?'Watch the introduction':
    nextStage?({
      'App installed':'Install Train Plex',
      'Vendor code entered':'Enter the Vetella vendor code in Train Plex to qualify for payment',
      'Verification and consent complete':'Review the privacy terms and verify your account',
      'Taking selfies and poses':'Start your selfies and poses',
      'Selecting historical photos':'Select your historical photos',
      'Ready to submit':'Check your full photo set'
    }[nextStage]||nextStage):'Submit in Train Plex and request review';
  return {steps,current,next,progress:!!entry||blocked||index>=0};
}
