// Each checked step represents only the event named on its label.
export function journey(task,r,entry){
 const approved=entry?.status==='Approved',paid=!!entry?.paidAt,revision=entry?.status==='Revision requested';
 const steps=[
  ['Sign consent',r.signatures[0]],['Sign the work agreement',r.signatures[1]],
  ['Review the guidelines',r.guidelinesAt],['Watch the introduction',r.trainingPassedAt],
  ['Get the vendor code',r.codeAccessAt],['Open the app listing or use an existing app',r.storeAt||r.existingAppAt],
  ['Request review',entry&&!revision],['Verify vendor and approval',approved],['Record payment',paid]
 ].map(([label,value])=>({label,done:!!value}));
 const current=r.withdrawn?'Withdrawn':paid?'Paid':entry?.status||(
   r.signatures.length<2?'Signing documents':r.storeAt||r.existingAppAt?'Partner handoff':r.codeAccessAt?'Code accessed':r.trainingPassedAt?'Training complete':r.guidelinesAt?'Watching introduction':r.status==='Blocked'?'Blocked':'Registered');
 const next=paid?'View your earnings':approved?'Check your payout status':revision?'Read feedback and correct your submission':entry?'Check your review status':
   r.signatures.length<2?'Review the second document':steps.find(s=>!s.done)?.label;
 return {steps,current,next,progress:!!entry};
}
