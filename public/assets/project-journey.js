// Each checked step represents only the event named on its label.
export function journey(task,r,entry){
 const approved=entry?.status==='Approved',paid=!!entry?.paidAt,revision=entry?.status==='Revision requested';
 const steps=[
  ['Sign consent',r.signatures[0]],['Sign the work agreement',r.signatures[1]],
  ['Review the guidelines',r.guidelinesAt],
  ['Get Train Plex or use your installed app',r.storeAt||r.existingAppAt],['Get the vendor code',r.codeAccessAt],
  ['Request review',entry&&!revision],['Verify vendor and approval',approved],['Record payment',paid]
 ].map(([label,value])=>({label,done:!!value}));
 const current=r.withdrawn?'Withdrawn':paid?'Paid':r.helpTopic?'Blocked':entry?.status||(
   r.signatures.length<2?'Signing documents':r.storeAt||r.existingAppAt?'Partner handoff':r.codeAccessAt?'Code accessed':r.guidelinesAt?'Guidelines reviewed':r.status==='Blocked'?'Blocked':'Registered');
 const next=paid?'View your earnings':r.helpTopic?'Help requested':approved?'Check your payout status':revision?'Read feedback and correct your submission':entry?'Check your review status':
   r.signatures.length<2?'Review the second document':steps.find(s=>!s.done)?.label;
 return {steps,current,next,progress:!!entry};
}
