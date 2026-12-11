import {consentFields} from './workspace-consent.js';
import {auth,rpc} from './studio-cloud.js';
import {api,signIn,workspaceSnapshot} from './workspace-cloud.js';
import {emailAuth} from './email-auth.js';
import {startOneTap,stopOneTap} from './google-one-tap.js';
import {authPath,destination} from './auth-route.js';
import {skillTypes} from './workspace-data.js';
import {esc} from './workspace-ui.js';
const params=new URLSearchParams(location.search);
const next=destination(params.get('next'),location.origin);
const target=new URL(next,location.origin);
const referral=target.pathname==='/workspace/tasks'?target.searchParams.get('ref'):null;
const referralTarget=task=>'/workspace/tasks?'+new URLSearchParams({item:task});
const joining=target.pathname==='/workspace' && target.searchParams.get('join')==='contributor';
const controls=document.querySelector('#auth-controls'),status=document.querySelector('.auth-status');
const title=document.querySelector('#auth-title'),description=document.querySelector('#auth-description');
const alternate='<button class="alternate" type="button" data-switch>Use another account</button>';
function onboardingForm({name='',role='contributor',roleChoice=true,button='Create workspace'}={}){
 const workspace=roleChoice?'<label>Workspace<select name="role"><option value="contributor"'+(role==='contributor'?' selected':'')+'>Contributor</option><option value="client"'+(role==='client'?' selected':'')+'>Client</option></select></label>':'<input type="hidden" name="role" value="contributor">';
 return '<form data-onboard><label>Full name<input name="name" value="'+esc(name)+'" autocomplete="name" required maxlength="80"></label>'+workspace+
  '<fieldset class="contributor-onboarding" data-contributor-fields><legend>Contributor profile</legend>'+
  '<label>Primary specialty<select name="skill"><option value="">Choose a specialty</option>'+skillTypes.map(skill=>'<option value="'+skill+'">'+skill+'</option>').join('')+'</select></label>'+
  '<label>Working languages<input name="languages" maxlength="160" placeholder="English, Luganda"></label>'+
  '<label>Availability<select name="availability"><option value="">Choose availability</option><option value="Open to work">Open to work</option><option value="Limited">Limited availability</option><option value="Unavailable">Unavailable</option></select></label>'+
  '<label>Country<input name="country" autocomplete="country-name" maxlength="80"></label>'+
  '<label>State / province / region<input name="region" autocomplete="address-level1" maxlength="100" placeholder="State, province, district or region"></label>'+
  '<fieldset class="payment-details"><legend>Payment details (optional)</legend>'+
  '<label>Mobile money number<input name="mobileMoneyNumber" data-optional type="tel" inputmode="tel" autocomplete="tel" maxlength="40"></label>'+
  '<label>Bank account name<input name="paymentAccountName" data-optional autocomplete="off" maxlength="100"></label>'+
  '<label>Bank account number<input name="paymentAccountNumber" data-optional inputmode="numeric" autocomplete="off" maxlength="60"></label>'+
  '</fieldset>'+
   '</fieldset>'+consentFields()+'<button class="button primary">'+button+'</button></form>';
}
let generation=0;
function show(heading,text,html){
 title.textContent=heading;description.textContent=text;controls.innerHTML=html;status.textContent='';document.title=heading+' | Vetella';
 const form=controls.querySelector('[data-onboard]');
 if(form){
   const roleField=form.elements.namedItem('role'),fields=form.querySelector('[data-contributor-fields]');
   const sync=()=>{
     const contributor=!roleField||roleField.value==='contributor';
     fields.hidden=!contributor;
    fields.querySelectorAll('input,select').forEach(input=>{input.disabled=!contributor;input.required=contributor&&!input.hasAttribute('data-optional');});
   };
   roleField?.addEventListener('change',sync);sync();
 }
}
const email=emailAuth(controls,show,status,resume,new URL(authPath(next),location.origin).href);
function login(){
 if(!controls.querySelector('[data-email-form]'))email.render('signin');
 if(email.mode()==='signin')startOneTap(auth,new URL(authPath(next),location.origin).href,resume,failure);
}
function failure(error){status.textContent=error.message||'Could not connect. Please try again.';}
async function resume(){
 const current=++generation;
 const session=await auth.getSession();
 if(current!==generation)return;
 if(session.error)throw Error(session.error.message||'Sign-in service unavailable.');
 if(!session.data?.user){login();if(params.has('error'))status.textContent='Sign-in was interrupted. You can try again.';return;}
 let user;
 try {({user}=await workspaceSnapshot(session,{identityOnly:true}));}
 catch(error){
   if(current!==generation)return;
   show('Could not open your workspace',error.message,'<button class="button primary" type="button" data-retry>Try again</button>'+alternate);
   return;
 }
 if(current!==generation)return;
 if(!user){show('Verify your email','Verify your email address before opening the workspace.',alternate);return;}
 if(user.paused){show('Account paused','Contact Vetella to review access to '+user.email+'.','<a href="/contact">Contact Vetella</a>'+alternate);return;}
 if(target.pathname==='/course-studio'){
   const access=await rpc('studio_access');
   if(access==='admin'){location.replace(next);return;}
   if(access==='invited'){show('Accept your invitation','You have been invited to manage courses as '+user.email+'.','<button class="button primary" data-accept>Accept invitation</button>'+alternate);return;}
   show('Administrator access required','Ask a Vetella administrator to invite '+user.email+' to Course Studio.','<a href="/workspace">Open my workspace</a>'+alternate);return;
 }
 if(referral && user.role==='new'){
   show('Join the referred task','Complete your contributor profile to open the task and check its eligibility requirements.',
     onboardingForm({name:user.name,roleChoice:false,button:'Open the task'})+
     '<a href="'+authPath(referralTarget(target.searchParams.get('item')??''))+'">Continue without referral</a>'+alternate);
   return;
 }
 if(joining){
   if(user.role==='new'){
     show('Finish your contributor profile','Add your specialty, working languages, and availability to set up your workspace.',
       onboardingForm({name:user.name,roleChoice:false,button:'Create contributor profile'})+alternate);
   }else location.replace('/workspace');
   return;
 }
 if(user.role==='new'){
   const role=target.searchParams.get('area')==='client'?'client':'contributor';
   show('Create your workspace','Signed in as '+user.email+'. Choose how you’ll use Vetella.',onboardingForm({name:user.name,role})+alternate);return;
 }
 if(target.pathname.startsWith('/academy/') && user.role==='client'){
   show('Contributor account required','Courses use a contributor workspace. You are signed in as '+user.email+'.','<a href="/workspace">Open my client workspace</a>'+alternate);return;
 }
 location.replace(referral?referralTarget(target.searchParams.get('item')??''):next);
}
controls.addEventListener('click',async event=>{
 const button=event.target.closest('[data-login],[data-switch],[data-accept],[data-retry]');if(!button)return;
 button.disabled=true;status.textContent='';
 try{
   if(button.hasAttribute('data-login')){stopOneTap();generation++;await signIn(new URL(authPath(next),location.origin).href);}
   if(button.hasAttribute('data-switch')){const r=await auth.signOut();if(r.error)throw Error(r.error.message);location.replace(authPath(next));}
   if(button.hasAttribute('data-accept')){await rpc('studio_accept');await resume();}
   if(button.hasAttribute('data-retry'))await resume();
 }catch(e){failure(e);}finally{button.disabled=false;}
});
controls.addEventListener('submit',async event=>{
 if(!event.target.hasAttribute('data-onboard'))return;
 event.preventDefault();const form=event.target,button=form.querySelector('button');button.disabled=true;
 try{const input=Object.fromEntries(new FormData(form));if(referral)input.ref=referral;const result=await api('onboard',input);if(result?.task)location.replace(referralTarget(result.task));else if(input.role==='contributor' && (joining || target.pathname==='/workspace' && !target.search && !target.hash))location.replace('/workspace?welcome=contributor');else await resume();}catch(e){failure(e);}finally{button.disabled=false;}
});
email.render(joining||referral?'signup':'signin');
resume().catch(e=>{failure(e);controls.insertAdjacentHTML('beforeend','<button class="alternate" type="button" data-retry>Retry connection</button>');});
