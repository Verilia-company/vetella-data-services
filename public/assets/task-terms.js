export const billingOptions=[
  ['submission','Per approved submission'],
  ['contributor','Once per contributor'],
  ['task','Once per task']
];

export function submissionLimit(task) {
  return task?.submissionLimit??1;
}

export function submissionWindow(task,now=new Date()) {
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Kampala',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  if(task.submissionsOpen && today<task.submissionsOpen)return 'Submissions open on '+task.submissionsOpen+'.';
  if(task.submissionsClose && today>task.submissionsClose)return 'The submission window closed on '+task.submissionsClose+'.';
  return '';
}

export function taskFinancials(rows) {
  const result={billing:0,shares:0,paid:0,due:0,retained:0,unpriced:0};
  for(const row of rows){
    if(row.status!=='Approved')continue;
    const share=row.reward??0;
    result.shares+=share;
    result[row.paidAt?'paid':'due']+=share;
    if(row.billingAmount==null){result.unpriced++;continue;}
    result.billing+=row.billingAmount;
    result.retained+=row.billingAmount-share;
  }
  return result;
}

export function approvedBilling(item,rows) {
  if(item.billingTerms==null)return null;
  const {basis,rate}=item.billingTerms;
  const alreadyBilled=rows.some(row=>row.task===item.task && row.status==='Approved' &&
    row.billingAmount!=null && (basis==='task' || (basis==='contributor' && row.email===item.email)));
  return alreadyBilled?0:rate;
}
