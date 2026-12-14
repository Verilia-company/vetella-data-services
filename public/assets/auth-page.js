import {beginGoogle,googleAttempt,finishGoogle,freshSession,clearGoogle} from './google-session.js';
import {googleButton} from './google-button.js';
import {bindDraft,clearFormDraft,readDraft,writeDraft,forgetDraft,forgetSessionDrafts} from "./tab-drafts.js";
import {consentFields} from './workspace-consent.js';
import {auth,rpc} from './studio-cloud.js';
import {api,signIn,workspaceSnapshot} from './workspace-cloud.js';
import {emailAuth} from './email-auth.js';
import {startOneTap,stopOneTap} from './google-one-tap.js';
import {authPath,destination} from './auth-route.js';
import {countries,languages,specialties} from './profile-options.js';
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
 const pick=(key,label,options,auto='off')=>'<label>'+label+'<select required name="'+key+'" autocomplete="'+auto+'"><option value="">Select…</option>'+options.map(v=>'<option>'+esc(v)+'</option>').join('')+'</select></label>';
 return '<form data-onboard><div class="setup-meter"><span data-step>1 of 2 · Basics</span><progress max="2" value="1"></progress></div>'+
  '<div data-basics><label>Full name<input name="name" value="'+esc(name)+'" autocomplete="name" required maxlength="80"></label>'+workspace+
  '<div data-contributor-fields>'+pick('country','Country of residence',Object.keys(countries),'country-name')+
  pick('languages','Primary working language',languages)+pick('skill','Primary specialty',specialties)+
  '<small>You can add more languages and skills in your profile.</small></div>'+
  '<button type="button" class="button primary" data-next>Continue →</button></div>'+
  '<div data-consent hidden><button type="button" class="alternate" data-back>← Back</button>'+consentFields()+
  '<button type="submit" class="button primary">'+button+'</button></div></form>';
}
let generation=0,owner='',googleBusy=false;
let callback=location.pathname==='/auth/callback';
function begin(email){
 if(googleBusy)return;
 googleBusy=true;generation++;stopOneTap();
 controls.inert=true;
 return beginGoogle(next,email);
}
function interrupted(){
 googleBusy=false;
 // Never redeem a failed or expired verifier again when retrying.
 if(callback)history.replaceState(history.state,'','/auth/callback?'+new URLSearchParams({next}));
 show('Choose your Google account','We couldn’t confirm the account. No workspace was opened.',googleButton(false)+alternate);
}
const stepKey=()=>['onboarding-step',owner];
function show(heading,text,html){
 controls.inert=false;
 title.textContent=heading;description.textContent=text;controls.innerHTML=html;status.textContent='';document.title=heading+' | Vetella';
 const form=controls.querySelector('[data-onboard]');
 if(form){
   const roleField=form.elements.namedItem('role'),fields=form.querySelector('[data-contributor-fields]');
   bindDraft(form,['onboarding',owner]);
   const sync=()=>{
     const contributor=!roleField||roleField.value==='contributor';
     fields.hidden=!contributor;
     form.querySelector('[data-optional-analytics]').hidden=!contributor;
    fields.querySelectorAll('input,select').forEach(input=>{input.disabled=!contributor;input.required=contributor&&!input.hasAttribute('data-optional');});
   };
   const basics=form.querySelector('[data-basics]'),terms=form.querySelector('[data-consent]');
   const step=next=>{
     if(next&&!Array.from(basics.querySelectorAll('input,select')).every(field=>field.reportValidity()))return;
     writeDraft(stepKey(),next);
     basics.hidden=next;terms.hidden=!next;
     terms.querySelectorAll('input').forEach(field=>field.disabled=!next);
     form.querySelector('[data-step]').textContent=next?'2 of 2 · Consent':'1 of 2 · Basics';
     form.querySelector('progress').value=next?2:1;
     if(next)form.scrollIntoView({block:'start'});
   };
   roleField?.addEventListener('change',sync);sync();step(readDraft(stepKey())===true);
   form.querySelector('[data-next]').onclick=()=>step(true);
   form.querySelector('[data-back]').onclick=()=>step(false);
 }
}
const email=emailAuth(controls,show,status,resume,new URL(authPath(next),location.origin).href);
function login(){
 if(!controls.querySelector('[data-email-form]')){
   const previous=readDraft(['auth-fields']);
   email.render(['signin','signup','forgot','verify','reset'].includes(previous?.mode)?previous.mode:joining||referral?'signup':'signin');
 }
 if(email.mode()==='signin')startOneTap(auth,begin,url=>location.replace(url),interrupted);
}
function failure(error){status.textContent=error.message||'Could not connect. Please try again.';}
async function resume(){
 const current=++generation;
 let session;
 if(callback){
   try{session=await finishGoogle(auth,googleAttempt(params));}
   catch{interrupted();return;}
   callback=false;
 }else session=await freshSession(auth);
 if(current!==generation)return;
 if(session.error&&session.error.status!==401)throw Error(session.error.message||'Sign-in service unavailable.');
 if(!session.data?.user){login();if(params.has('error'))status.textContent='Sign-in was interrupted. You can try again.';return;}
 owner=session.data.user.id||session.data.user.email;
 forgetDraft(['auth-fields']);
 let user;
 try {({user}=await workspaceSnapshot(session,{identityOnly:true}));}
 catch(error){
   if(current!==generation)return;
   show('Could not open your workspace',error.message,'<button class="button primary" type="button" data-retry>Try again</button>'+alternate);
   return;
 }
 if(current!==generation)return;
 if(user?.role==='new'&&location.pathname!=='/onboarding')
   history.replaceState(history.state,'','/onboarding?'+new URLSearchParams({next}));
 if(!user){show('Verify your email','Verify your email address before opening the workspace.',alternate);return;}
 if(user.paused){show('Account paused','Contact Vetella to review access to '+user.email+'.','<a href="/contact">Contact Vetella</a>'+alternate);return;}
 if(['/workspace/courses','/workspace/courses/editor'].includes(target.pathname)){
   if(user.canSwitch && user.role!=='admin'){location.replace('/workspace/more');return;}
   const access=await rpc('studio_access');
   if(access==='admin'){location.replace(next);return;}
   if(access==='invited'){show('Accept your invitation','You have been invited to manage courses as '+user.email+'.','<button class="button primary" data-accept>Accept invitation</button>'+alternate);return;}
   show('Administrator access required','Ask a Vetella administrator to invite '+user.email+' to manage courses.','<a href="/workspace">Open my workspace</a>'+alternate);return;
 }
 if(referral && user.role==='new'){
   show('Join the referred task','Complete your contributor profile to open the task and check its eligibility requirements.',
     onboardingForm({name:user.name,roleChoice:false,button:'Open the task'})+
     '<a href="'+authPath(referralTarget(target.searchParams.get('item')??''))+'">Continue without referral</a>'+alternate);
   return;
 }
 if(joining){
   if(user.role==='new'){
     show('Finish your contributor profile','Choose your country, language and specialty. You can finish the rest later.',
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
 location.replace(next);
}
controls.addEventListener('click',async event=>{
 const button=event.target.closest('[data-login],[data-switch],[data-accept],[data-retry]');if(!button)return;
 button.disabled=true;status.textContent='';
 try{
   if(button.hasAttribute('data-login')){
     try{
       const url=begin('');
       if(!url)return;
       if(callback||owner||params.get('choose')==='google'){
         const previous=await freshSession(auth);
         if(previous.data?.user){
           const result=await auth.signOut();
           if(result.error&&result.error.status!==401)throw Error('Please retry.');
           forgetSessionDrafts();
         }
       }
       await signIn(url);
     }catch{interrupted();}
   }
   if(button.hasAttribute('data-switch')){stopOneTap();clearGoogle();window.google?.accounts?.id?.disableAutoSelect();const r=await auth.signOut();if(r.error)throw Error(r.error.message);forgetSessionDrafts();location.replace(authPath(next));}
   if(button.hasAttribute('data-accept')){await rpc('studio_accept');await resume();}
   if(button.hasAttribute('data-retry'))await resume();
 }catch(e){failure(e);}finally{button.disabled=false;}
});
controls.addEventListener('submit',async event=>{
 if(!event.target.hasAttribute('data-onboard'))return;
 event.preventDefault();const form=event.target,button=form.querySelector('[type=submit]');if(!form.querySelector('[data-basics]').hidden){form.querySelector('[data-next]').click();return;}button.disabled=true;
 try{const input=Object.fromEntries(new FormData(form));const session=await freshSession(auth);
 if(session.error||!owner||session.data?.user?.id!==owner){interrupted();return;}
 await api('onboard',input,session);clearFormDraft(form);forgetDraft(stepKey());if(referral)location.replace(next);else if(input.role==='contributor' && (joining || target.pathname==='/workspace' && !target.search && !target.hash))location.replace('/workspace?welcome=contributor');else await resume();}catch(e){failure(e);}finally{button.disabled=false;}
});
if(params.get('choose')==='google'&&!callback){
 show('Choose your Google account','Continue with the account you want to use for Vetella.',googleButton(false));
}else resume().catch(()=>{
 show('Couldn’t connect','Check your connection and try again.','<button class="button primary" type="button" data-retry>Try again</button>'+alternate);
});
window.addEventListener('pageshow',event=>{
 if(event.persisted && googleBusy)location.reload();
});
