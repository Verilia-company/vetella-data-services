export const defaultTaskCurrency='USD';
// Work is priced in US dollars. An older amount recorded in shillings keeps its label, so it is never shown as dollars.
export const taskCurrency=record=>record?.currency==='USD'||!(record?.reward>0||record?.billingAmount>0)?'USD':'UGX';
const currencyFormats={
  USD:new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}),
  UGX:new Intl.NumberFormat('en-US',{style:'currency',currency:'UGX',currencyDisplay:'code'})
};
export const taskMoney=(value,currency)=>currencyFormats[currency].format(value);
export const minorAmount=value=>Math.round(value*100);

export function byTaskCurrency(rows,fallback=defaultTaskCurrency) {
  const groups=new Map();
  for(const row of rows){
    const currency=taskCurrency(row);
    if(!groups.has(currency))groups.set(currency,[]);
    groups.get(currency).push(row);
  }
  return groups.size?[...groups].sort(([a],[b])=>a===b?0:a===defaultTaskCurrency?-1:1):[[fallback,[]]];
}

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
    const share=minorAmount(row.reward??0);
    result.shares+=share;
    result[row.paidAt?'paid':'due']+=share;
    if(row.billingAmount==null){result.unpriced++;continue;}
    const billing=minorAmount(row.billingAmount);
    result.billing+=billing;
    result.retained+=billing-share;
  }
  return {...result,billing:result.billing/100,shares:result.shares/100,paid:result.paid/100,due:result.due/100,retained:result.retained/100};
}

export function approvedBilling(item,rows) {
  if(item.billingTerms==null)return null;
  const {basis,rate}=item.billingTerms;
  const alreadyBilled=rows.some(row=>row.task===item.task && row.status==='Approved' &&
    row.billingAmount!=null && (basis==='task' || (basis==='contributor' && row.email===item.email)));
  return alreadyBilled?0:rate;
}
