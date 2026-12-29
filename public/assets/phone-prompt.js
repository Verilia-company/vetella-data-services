// Asks a contributor without a phone number for one before they use the workspace.
// The window has no close button and Escape does not dismiss it; saving the number closes it.
import {change,signOut} from "./workspace-cloud.js";
import {getSession} from "./contributor-state.js";

const styles=`
.vp-phone{border:none;padding:0;border-radius:20px;max-width:min(440px,calc(100vw - 24px));width:100%;color:#10213f;font:16px/1.5 Inter,system-ui,sans-serif;box-shadow:0 24px 60px #0a1a3a40}
.vp-phone::backdrop{background:#0b1730cc}
.vp-phone form{display:grid;gap:14px;padding:22px}
.vp-phone h2{margin:0;font-size:22px;letter-spacing:-.02em}
.vp-phone p{margin:0;color:#46597a}
.vp-phone label{display:grid;gap:6px;font-weight:650}
.vp-phone [hidden]{display:none}
.vp-phone input[type=tel]{font:inherit;font-weight:400;border:1px solid #cbd7e7;border-radius:12px;padding:12px}
.vp-phone .check{display:flex;gap:10px;align-items:flex-start;font-weight:400}
.vp-phone .check input{margin-top:5px;width:18px;height:18px}
.vp-phone button{font:inherit;font-weight:700;border:none;border-radius:12px;padding:13px;background:#1b4fd8;color:#fff;cursor:pointer}
.vp-phone button:disabled{opacity:.6}
.vp-phone [role=alert]{color:#a12a2a;font-size:14px}
.vp-phone small{color:#5b6b85;font-size:13px}
.vp-phone .out{background:none;color:#1b4fd8;padding:0;font-weight:600;font-size:13px}
`;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');

export function askForPhone(){
  if(document.querySelector('dialog.vp-phone'))return;
  const user=getSession();
  const style=document.createElement('style');style.textContent=styles;
  const dialog=document.createElement('dialog');
  dialog.className='vp-phone';
  dialog.setAttribute('aria-labelledby','vp-phone-title');
  dialog.innerHTML='<form novalidate><h2 id="vp-phone-title">Add your WhatsApp number</h2>'+
    '<p>Vetella pays you by mobile money, and your project team uses WhatsApp to help you finish your work. If you get paid on a different number, you can add both. You can continue once they’re saved.</p>'+
    '<label>WhatsApp number with country code<input name="phone" type="tel" autocomplete="tel" inputmode="tel" required maxlength="26" placeholder="+256 700 123456"></label>'+
    '<label class="check"><input type="checkbox" name="whatsapp" checked>This number is on WhatsApp</label>'+
    '<label class="check"><input type="checkbox" name="payments" checked>Use this same number for my mobile money payments</label>'+
    '<label class="momo" hidden>Mobile money number with country code<input name="momo" type="tel" inputmode="tel" maxlength="26" placeholder="+256 770 123456"><small>The number Vetella sends your payments to.</small></label>'+
    '<div role="alert"></div><button type="submit">Save and continue</button>'+
    '<small>Signed in as '+esc(user?.email)+' · <button type="button" class="out">Sign out</button></small></form>';
  document.head.append(style);
  document.body.append(dialog);
  // Escape and the browser back gesture must not close it.
  dialog.addEventListener('cancel',e=>e.preventDefault());
  const form=dialog.querySelector('form'),alert=dialog.querySelector('[role=alert]'),save=form.querySelector('button[type=submit]');
  dialog.querySelector('.out').addEventListener('click',()=>signOut().catch(e=>{alert.textContent=e.message;}));
  // A different mobile money number gets its own field.
  const momo=form.querySelector('.momo');
  const toggle=()=>{momo.hidden=form.payments.checked;form.momo.required=!form.payments.checked;};
  form.payments.addEventListener('change',()=>{toggle();if(!momo.hidden)form.momo.focus();});
  // Start from the numbers already on the profile; a different saved payout number stays unless changed.
  const draft=user?.phoneDraft||{},bare=v=>String(v||'').replace(/[\s()-]/g,'');
  form.phone.value=draft.phone||'';
  if(bare(draft.mobileMoney)&&bare(draft.mobileMoney)!==bare(draft.phone)){form.payments.checked=false;form.momo.value=draft.mobileMoney;toggle();}
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    const phone=form.phone.value.trim();
    const plus=v=>/^\+/.test(v.replace(/[\s()-]/g,''));
    if(!plus(phone)){alert.textContent='Start with your country code, for example +256.';form.phone.focus();return;}
    const mobileMoney=form.payments.checked?undefined:form.momo.value.trim();
    if(mobileMoney!==undefined&&!plus(mobileMoney)){alert.textContent='Enter your mobile money number with its country code, for example +256.';form.momo.focus();return;}
    save.disabled=true;alert.textContent='';
    try{
      await change('phone-save',{phone,whatsapp:form.whatsapp.checked,payments:form.payments.checked,mobileMoney});
      dialog.close();dialog.remove();style.remove();
    }catch(error){alert.textContent=error.message||'Could not save. Please try again.';save.disabled=false;}
  });
  dialog.showModal();
  form.phone.focus();
}
