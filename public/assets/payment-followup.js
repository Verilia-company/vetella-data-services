// Unfinished course payments: at most three reminders, a call flag for larger orders, then the order closes.
export const reminderHours=[1,24,72];
export const closeHours=96;
export const callAmount=30000;
const hour=3600e3;

// When the order closes: four days after it was placed, and never sooner than a day after the final notice.
export function closesAt(order){
  const placed=Date.parse(order.date)+closeHours*hour;
  const notice=order.followUp?.final?Date.parse(order.followUp.final)+24*hour:placed;
  return Math.max(placed,notice);
}

// The next step for a pending order, or nothing. Orders older than one stage skip to the latest due reminder.
export function nextStep(order,now=Date.now()){
  if(order.status!=='pending'||!(order.amount>0)||order.iotecAttempt)return;
  const sent=order.followUp?.reminders??0,age=now-Date.parse(order.date);
  if(!Number.isFinite(age))return;
  if(sent>=reminderHours.length)return now>=closesAt(order)?{close:true}:undefined;
  const stage=reminderHours.filter(h=>age>=h*hour).length;
  return stage>sent?{stage}:undefined;
}

// Where an unfinished order stands, for the admin order list.
export function followUpStage(order){
  if(order.status==='expired')return 'Closed unpaid';
  if(order.status!=='pending')return '';
  const parts=[order.iotecAttempt?'Prompt sent, no answer yet':order.lastFailure?'Last attempt failed: '+order.lastFailure.reason:
    order.paymentTimes?.length?'Prompt not completed':'Payment not started'];
  const sent=order.followUp?.reminders??0;
  if(sent)parts.push(sent+' of '+reminderHours.length+' reminders sent');
  return parts.join(' · ');
}
export const needsCall=(order,now=Date.now())=>order.status==='pending'&&order.amount>=callAmount&&now-Date.parse(order.date)>=24*hour;

