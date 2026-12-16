import {api} from './workspace-cloud.js';
import {money,belowMinimum} from './commerce.js';
import {offerBrowserPush} from './workspace-push.js';
import {failureAdvice,failureKind} from './payment-failure.js';
import {getSession} from './contributor-state.js';

export function checkoutPayment(root,order,phone){
  const box=root.querySelector('[data-payment]');
  if(!box)return;
  const status=box.querySelector('[role=status]');
  const form=box.querySelector('form');
  const check=box.querySelector('[data-check]');
  let tries=0,timer,busy=false;
  async function run(start=false){
    if(busy||!box.isConnected)return;
    clearTimeout(timer);
    busy=true;
    form.hidden=true;
    form.style.display='none';
    check.disabled=true;
    check.hidden=false;
    status.textContent=start?'Requesting a Mobile Money prompt…':'Checking payment…';
    try{
      const result=await api(start?'payment-start':'payment-check',{id:order.id,...(start?{phone:form.elements.phone.value}:{})});
      if(result.status==='paid'){
        status.textContent='Payment received. Opening course…';
        location.reload();
        return;
      }
      if(result.status==='failed'||result.status==='idle'){
        status.textContent=result.status==='failed'?failureAdvice(result.kind??'other',order.amount,result.reason):'';
        form.hidden=false;
        form.style.display='';
        check.hidden=true;
        return;
      }
      status.textContent=result.status==='unknown'?'Waiting for ioTec. Please don’t pay again.':'Approve the prompt on your phone. Your course will open automatically once payment is confirmed.';
      if(start)void offerBrowserPush(api,getSession()?.email,'payment').catch(()=>{});
    }catch(error){
      status.textContent=error.message;
      if(start){
        if(error.status===400){form.hidden=false;form.style.display='';check.hidden=true;return;}
        timer=setTimeout(()=>run(),4500);return;
      }
    }finally{busy=false;check.disabled=false;}
    if(++tries<24)timer=setTimeout(()=>run(),5000);
    else status.textContent='Still unconfirmed. Check payment again or contact us before paying again.';
  }
  form.onsubmit=e=>{e.preventDefault();tries=0;run(true);};
  check.onclick=()=>{tries=0;run();};
  if(order.iotecAttempt)run();
  else if(phone){form.elements.phone.value=phone;run(true);}
  else if(order.lastFailure){
    const last=order.paymentAttempts?.at(-1);
    status.textContent=last&&last.result!=='paid'?failureAdvice(last.kind,order.amount,last.reason):failureAdvice(failureKind(order.lastFailure.reason),order.amount,order.lastFailure.reason);
  }
}
export const phoneField='<label data-phone>MTN or Airtel Money number<input required type="tel" name="phone" autocomplete="tel" placeholder="07XX XXX XXX" maxlength="20"></label>';
export function paymentPanel(order,enabled){
  if(belowMinimum(order.amount))return '<p>Mobile Money requires at least UGX 500. Release reserved points in Purchases to adjust your total.</p>';
  if(!enabled||order.currency!=='UGX')return '<p>Mobile Money is unavailable. Try again later.</p>';
  return '<div data-payment><form>'+phoneField+''+
    '<div class="payment-checklist"><p><strong>Before you pay</strong></p><ul>'+
    '<li>Have at least '+money(order.amount)+' on Mobile Money.</li>'+
    '<li>Keep your phone unlocked and nearby.</li>'+
    '<li>When the prompt appears, enter your PIN within about a minute.</li></ul></div>'+
    '<p>Approve the ioTec prompt on your phone only. Never share your PIN.</p>'+
    '<button class="button primary" type="submit">Pay '+money(order.amount)+' with ioTec</button></form>'+
    '<p role="status"></p><button type="button" class="button outline" data-check hidden>Check payment</button></div>';
}
