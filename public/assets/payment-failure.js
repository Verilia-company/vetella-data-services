// Why a Mobile Money payment failed, in a few fixed groups, from the provider's own wording.
const groups=[
  ['balance',/insufficient|not enough|low balance|balance (is )?(too )?low|funds/i],
  ['pin',/\bpin\b|wrong (password|secret)|authenti[cz]ation failed/i],
  ['limit',/limit|exceed|maximum|threshold/i],
  ['number',/not registered|invalid (msisdn|number|account|phone|subscriber)|unknown (subscriber|number)|account (not found|inactive|blocked|suspended)|no such/i],
  ['timeout',/time ?out|timed out|expired|no response|not approved|not confirmed|ussd/i],
  ['declined',/cancel|declin|reject|denied|refus/i]
];
export const failureKinds={
  balance:'Low balance',timeout:'Prompt not approved in time',pin:'Wrong PIN',declined:'Cancelled on phone',
  limit:'Over Mobile Money limit',number:'Number can’t pay',rejected:'Request not accepted',other:'Other'
};
export function failureKind(reason){
  const text=String(reason??'');
  return groups.find(([,pattern])=>pattern.test(text))?.[0]??'other';
}

const money=n=>'UGX '+Number(n).toLocaleString('en');
// What the buyer sees after a failed attempt.
export function failureAdvice(kind,amount,reason=''){
  switch(kind){
  case 'balance':return 'Your Mobile Money balance was too low for '+money(amount)+'. Top up, then try again.';
  case 'timeout':return 'The prompt expired before it was approved. Try again, and enter your PIN as soon as the prompt appears.';
  case 'pin':return 'The Mobile Money PIN was not accepted. Try again with the PIN for this number.';
  case 'declined':return 'The payment was cancelled on the phone. Try again when you’re ready.';
  case 'limit':return 'This amount is over the Mobile Money limit for this number. Try another number, or ask your network to raise the limit.';
  case 'number':return 'This number couldn’t receive a Mobile Money prompt. Check that it’s registered for MTN or Airtel Money.';
  case 'rejected':return 'Mobile Money didn’t accept the request. Check the number and try again.';
  default:return 'The payment did not go through'+(reason?' ('+reason+')':'')+'. Check your balance and try again.';
  }
}

// Every recorded failure, including orders from before attempts were kept, which have only their last failure.
export function failedAttempts(orders){
  return orders.flatMap(o=>o.paymentAttempts?.length
    ? o.paymentAttempts.filter(a=>a.result!=='paid').map(a=>({...a,order:o.id}))
    : o.lastFailure?[{at:o.lastFailure.date,result:'failed',reason:o.lastFailure.reason,kind:failureKind(o.lastFailure.reason),order:o.id}]:[]);
}
export function failureSummary(orders,days=30,now=Date.now()){
  const counts=new Map();
  for(const attempt of failedAttempts(orders)){
    if(now-Date.parse(attempt.at)>days*864e5)continue;
    const kind=attempt.kind in failureKinds?attempt.kind:'other';
    counts.set(kind,(counts.get(kind)??0)+1);
  }
  return [...counts].sort((a,b)=>b[1]-a[1]).map(([kind,count])=>({kind,label:failureKinds[kind],count}));
}
