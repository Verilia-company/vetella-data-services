import {beginGoogle,googleAttempt,finishGoogle,freshSession,clearGoogle} from './google-session.js';
import {googleButton} from './google-button.js';
import {bindDraft,clearFormDraft,readDraft,writeDraft,forgetDraft,forgetSessionDrafts} from "./tab-drafts.js";
import {consentFields} from './workspace-consent.js';
import {auth,rpc} from './studio-cloud.js';
import {api,endSession,signIn,workspaceSnapshot} from './workspace-cloud.js';
import {openBrowserPush,pushMarkup,registrationPush} from './workspace-push.js';
import {emailAuth} from './email-auth.js';
import {startOneTap,stopOneTap} from './google-one-tap.js';
import {authPath,destination} from './auth-route.js';
import {countries,languages,specialties,choices,validPhone,meaningful} from './profile-options.js';
import {regions} from './profile-regions.js';
import {esc} from './workspace-ui.js';
const params=new URLSearchParams(location.search);
const next=destination(params.get('next'),location.origin);
const target=new URL(next,location.origin);
const projectStart=target.pathname==='/workspace/tasks'&&target.searchParams.get('item')==='true-face-2026'&&target.searchParams.get('start')==='1';
// The native speaker link asks only for contact details, then opens the voice recording page.
const voiceStart=target.pathname==='/workspace/voice'&&target.searchParams.get('start')==='1';
const quickProject=projectStart?'true-face-2026':voiceStart?'voice':null;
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
  pick('region','Region or district',[],'address-level1')+
  '<label hidden>Region or district<input name="manualRegion" autocomplete="address-level1" maxlength="80"></label>'+
  '<label>City or town<input name="city" required autocomplete="address-level2" maxlength="80"></label>'+
  '<label>Phone with country code<input name="phone" type="tel" autocomplete="tel" required maxlength="26" placeholder="+256 700 123456"></label>'+
  pick('contact','Preferred contact',choices.contact)+pick('availability','Availability',choices.availability)+
  pick('languages','Primary working language',languages)+pick('proficiency','Language proficiency',choices.proficiency)+
  '<details data-extra><summary style="cursor:pointer;padding:10px 0">+ Other languages (optional)</summary><small>Include languages you use at home or with friends. You can learn on the job.</small>'+
  [1,2].map(n=>'<div>'+pick('extraLanguage'+n,'Another language '+n,languages)+pick('extraLevel'+n,'How well do you speak it?',choices.proficiency)+'</div>').join('')+'</details>'+
  pick('skill','Primary specialty',specialties)+pick('level','Skill level',choices.level)+
  pick('paid','Have you done paid work in this specialty?',choices.paid)+
  '<small>You can add more languages and skills in your profile.</small></div>'+
  '<button type="button" class="button primary" data-next>Continue →</button></div>'+
  '<div data-consent hidden><button type="button" class="alternate" data-back>← Back</button>'+consentFields()+
  '<button type="submit" class="button primary">'+button+'</button></div></form>';
}
let generation=0,owner='',googleBusy=false,retryGoogle=false;
let callback=location.pathname==='/auth/callback';
function begin(email){
 if(googleBusy)return;
 googleBusy=true;generation++;stopOneTap();
 controls.inert=true;
 status.textContent='Confirming your Google account…';
 return beginGoogle(next,email);
}
function interrupted(error){
 generation++;
 stopOneTap();
 googleBusy=false;
 // Never redeem a failed or expired verifier again when retrying.
 if(callback)history.replaceState(history.state,'',authPath(next));
 callback=false;
 retryGoogle=true;
 email.render('signin');
 status.textContent=error?.name==='SecurityError'||error?.name==='QuotaExceededError'
   ?'Allow site storage or open Vetella in Safari or Chrome, then try again.'
   :'Google sign-in didn’t finish. Try again in the same tab, or sign in with email below.';
}
const stepKey=()=>['onboarding-step',owner];
function show(heading,text,html){
 controls.inert=false;
 title.textContent=heading;description.textContent=text;controls.innerHTML=html;status.textContent='';document.title=heading+' | Vetella';
 const form=controls.querySelector('[data-onboard]');
 if(form){
   const roleField=form.elements.namedItem('role'),fields=form.querySelector('[data-contributor-fields]');
   const {country,region,manualRegion}=form.elements;
   const populate=()=>{
     const options=regions(country.value);
     region.replaceChildren(new Option('Select…',''),...options.map(v=>new Option(v,v)));
     region.parentElement.hidden=!!country.value&&!options.length;
     manualRegion.parentElement.hidden=!region.parentElement.hidden;
     manualRegion.value='';
   };
   populate();
   bindDraft(form,['onboarding',owner],el=>{if(el===region)populate();});
   const sync=()=>{
     const contributor=!roleField||roleField.value==='contributor';
     fields.hidden=!contributor;
     form.querySelector('[data-optional-analytics]').hidden=!contributor;
    fields.querySelectorAll('input,select').forEach(input=>{input.disabled=!contributor||input.parentElement.hidden;input.required=!input.disabled&&!input.closest('[data-extra]');});
   };
   const extras=form.querySelector('[data-extra]');
   function checkLanguages(){
     const seen=new Set([form.elements.languages.value]);
     for(const n of [1,2]){
       const lang=form.elements['extraLanguage'+n],level=form.elements['extraLevel'+n];
       level.required=!!lang.value&&!level.disabled;
       lang.required=!!level.value&&!lang.disabled;
       lang.setCustomValidity(lang.value&&seen.has(lang.value)?'Choose each language once.':'');
       if(lang.value)seen.add(lang.value);
     }
   }
   if([1,2].some(n=>form.elements['extraLanguage'+n].value||form.elements['extraLevel'+n].value))extras.open=true;
   extras.addEventListener('invalid',()=>extras.open=true,true);
   const basics=form.querySelector('[data-basics]'),terms=form.querySelector('[data-consent]');
   const validate=()=>{
     checkLanguages();
     const phone=form.elements.phone;
     phone.setCustomValidity(phone.value&&!validPhone(phone.value.replace(/[\s()-]/g,''))?'Include the country code, for example +256700123456.':'');
     for(const key of ['name','city','manualRegion']){
       const field=form.elements.namedItem(key);
       field.setCustomValidity(field.value&&!meaningful(field.value)?'Enter a valid name.':'');
     }
   };
   form.addEventListener('input',validate);
   validate();
   const step=next=>{
     validate();
     if(next&&!Array.from(basics.querySelectorAll('input,select')).every(field=>field.reportValidity()))return;
     if(roleField.value==='contributor')void api('setup-step',{step:next?'consent':'basics'}).catch(()=>{});
     writeDraft(stepKey(),next);
     basics.hidden=next;terms.hidden=!next;
     terms.querySelectorAll('input').forEach(field=>field.disabled=!next);
     form.querySelector('[data-step]').textContent=next?'2 of 2 · Consent':'1 of 2 · Basics';
     form.querySelector('progress').value=next?2:1;
     if(next)form.scrollIntoView({block:'start'});
   };
   country.addEventListener('change',()=>{populate();form.elements.city.value='';sync();});
   roleField?.addEventListener('change',sync);sync();step(readDraft(stepKey())===true && Array.from(basics.querySelectorAll("input,select")).every(el=>el.checkValidity()));
   form.querySelector('[data-next]').onclick=()=>step(true);
   form.querySelector('[data-back]').onclick=()=>step(false);
 }
}
const email=emailAuth(controls,show,status,resume,new URL(authPath(next),location.origin).href);
function login(){
 if(!controls.querySelector('[data-email-form]')){
   const previous=readDraft(['auth-fields']);
   email.render(['signin','signup','forgot','verify','reset'].includes(previous?.mode)?previous.mode:projectStart||voiceStart||joining||referral?'signup':'signin');
 }
 if(email.mode()==='signin')startOneTap(auth,begin,async (url,expectedId)=>{
   const attempt=googleAttempt(new URL(url).searchParams);
   const confirmed=await finishGoogle(auth,attempt,expectedId);
   googleBusy=false;
   await resume(confirmed).catch(()=>{
     show('Open your workspace','You’re signed in. Please retry loading your workspace.','<button type="button" class="button primary" data-retry>Try again</button>'+alternate);
   });
 },interrupted);
}
function failure(error){status.textContent=error.message||'Could not connect. Please try again.';}
async function resume(confirmed){
 const current=++generation;
 let session;
 if(callback){
   show('Opening your workspace…','Confirming your Google account…','');
   try{session=await finishGoogle(auth,googleAttempt(params));}
   catch(error){interrupted(error);return;}
   callback=false;
   history.replaceState(history.state,'',authPath(next));
 }else session=confirmed??await freshSession(auth);
 if(current!==generation)return;
 if(session.error&&session.error.status!==401)throw Error(session.error.message||'Sign-in service unavailable.');
 if(!session.data?.user){login();if(params.has('error'))status.textContent='Sign-in was interrupted. You can try again.';return;}
 owner=session.data.user.id||session.data.user.email;
 show('Opening your workspace…','You’re signed in. We’re loading your account.','');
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
 if(!user){email.render('request-code',session.data.user.email);return;}
 if(user.paused){show('Account paused','Contact Vetella to review access to '+user.email+'.','<a href="/contact">Contact Vetella</a>'+alternate);return;}
 if(['/workspace/courses','/workspace/courses/editor'].includes(target.pathname)){
   if(user.canSwitch && user.role!=='admin'){location.replace('/workspace/more');return;}
   let access;
   try{access=await rpc('studio_access');}
   catch{
     show('Open your workspace','Please retry loading your course access.','<button type="button" class="button primary" data-retry>Try again</button>'+alternate);
     return;
   }
   if(access==='admin'){location.replace(next);return;}
   if(access==='invited'){show('Accept your invitation','You have been invited to manage courses as '+user.email+'.','<button class="button primary" data-accept>Accept invitation</button>'+alternate);return;}
   show('Administrator access required','Ask a Vetella administrator to invite '+user.email+' to manage courses.','<a href="/workspace">Open my workspace</a>'+alternate);return;
 }
 if(quickProject && user.role==='client'){
   show('Use a contributor account','You’re signed in with a client account.',alternate);return;
 }
 if(voiceStart && user.role==='new'){location.replace(next);return;}
 if(quickProject && user.role==='new'){
   const voice=quickProject==='voice';
   show(voice?'Your contact details':'Join True Face',voice?'We use these to contact you when your voice matches a client project. Next, you’ll build your language profile and record a short reading.':'Confirm your details to open the project documents. You can finish your full profile later.',
     '<form data-project-start><label>Full name<input name="name" value="'+esc(user.name||session.data.user.name||'')+'" required autocomplete="name" maxlength="80"></label>'+
     '<label>Country of residence<select name="country" required autocomplete="country-name"><option value="">Choose your country</option>'+Object.keys(countries).map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('')+'</select></label>'+
     '<label>'+(voice?'WhatsApp or phone number, with country code':'Phone with country code')+'<input name="phone" type="tel" autocomplete="tel" required maxlength="26" placeholder="+256 700 123456"><small>'+(voice?'We’ll call or WhatsApp you on this number if a client needs your voice.':'The project team uses this to help you finish your submission.')+'</small></label>'+
     consentFields()+'<button class="button primary" type="submit">'+(voice?'Continue to my language profile →':'Review project documents →')+'</button></form>'+alternate);
   void api('setup-step',{step:'basics'}).catch(()=>{});
   return;
 }
 if(referral && user.role==='new'){
   show('Join the referred task','Complete your contributor profile to open the task and check its eligibility requirements.',
     onboardingForm({name:user.name,roleChoice:false,button:'Open the task'})+
     '<a href="'+authPath(referralTarget(target.searchParams.get('item')??''))+'">Continue without referral</a>'+alternate);
   return;
 }
 if(joining){
   if(user.role==='new'){
     show('Finish your contributor profile','Add your location, contact details, availability and experience to apply for tasks.',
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
       if(retryGoogle||callback||owner||params.get('choose')==='google'){
         const previous=await freshSession(auth);
         if(previous.data?.user){
           const result=await endSession();
           if(result.error&&result.error.status!==401)throw Error('Please retry.');
           forgetSessionDrafts();
         }
       }
       await signIn(url);
     }catch(error){interrupted(error);}
   }
   if(button.hasAttribute('data-switch')){stopOneTap();clearGoogle();window.google?.accounts?.id?.disableAutoSelect();const r=await endSession();if(r.error&&r.error.status!==401)throw Error(r.error.message);forgetSessionDrafts();location.replace(authPath(next));}
   if(button.hasAttribute('data-accept')){await rpc('studio_accept');await resume();}
   if(button.hasAttribute('data-retry'))await resume();
 }catch(e){failure(e);}finally{button.disabled=false;}
});
function promptAfterOnboarding(session) {
 return new Promise(resolve=>{
   show('You’re all set','Turn on notifications for updates from your Vetella workspace.',
     pushMarkup()+'<button type="button" class="button outline" data-onward>Continue to Vetella</button>');
   controls.querySelector('[data-onward]').addEventListener('click',resolve,{once:true});
   void openBrowserPush(controls.querySelector('[data-browser-push]'),(action,input)=>api(action,input,session),resolve);
 });
}

controls.addEventListener('submit',async event=>{
 if(quickProject&&event.target.hasAttribute('data-project-start')){
   event.preventDefault();
   const form=event.target,button=form.querySelector('button[type=submit]');
   if(button.disabled)return;
   button.disabled=true;status.textContent='';
   try{
     const input=Object.fromEntries(new FormData(form));
     if(!meaningful(input.name))throw Error('Enter your full name.');
     const current=await freshSession(auth);
     if(!owner||current.data?.user?.id!==owner){interrupted();return;}
     await api('onboard',{...input,role:'contributor',project:quickProject},current);
     location.replace(next);
   }catch(e){failure(e);button.disabled=false;status.scrollIntoView({block:'center'});}
   return;
 }
 if(!event.target.hasAttribute('data-onboard'))return;
 event.preventDefault();const form=event.target,button=form.querySelector('[type=submit]');if(!form.querySelector('[data-basics]').hidden){form.querySelector('[data-next]').click();return;}button.disabled=true;
 let session,input;
 try{input=Object.fromEntries(new FormData(form));session=await freshSession(auth);
 if(session.error||!owner||session.data?.user?.id!==owner){interrupted();button.disabled=false;return;}
 if(input.role==='contributor'){
   input.otherLanguages=[1,2].map(n=>({name:input['extraLanguage'+n],proficiency:input['extraLevel'+n]})).filter(x=>x.name);
 }
 if(input.manualRegion)input.region=input.manualRegion;
 await api('onboard',input,session);
 if(input.role==='contributor')writeDraft(['guide-intro',session.data.user.email.toLowerCase()],true);
 clearFormDraft(form);forgetDraft(stepKey());
 }catch(e){form.querySelector('[data-back]').click();failure(e);status.scrollIntoView({block:'center'});button.disabled=false;return;}
 const contributorWelcome=input.role==='contributor' &&
   (joining || target.pathname==='/workspace' && !target.search && !target.hash);
 if(input.role==='contributor'){
   await registrationPush((action,fields)=>api(action,fields,session),session.data.user.email).catch(()=>{});
 }else await promptAfterOnboarding(session);
 if(referral)location.replace(next);
 else if(contributorWelcome)location.replace('/workspace?welcome=contributor');
 else await resume().catch(error=>{
   show('Open your workspace',error.message,'<button class="button primary" type="button" data-retry>Try again</button>');
 });
});
if(params.get('choose')==='google'&&!callback){
 show('Choose your Google account','Continue with the account you want to use for Vetella.',googleButton(false)+alternate);
}else resume().catch(()=>{
 show('Couldn’t connect','Check your connection and try again.','<button class="button primary" type="button" data-retry>Try again</button>'+alternate);
});
window.addEventListener('pageshow',event=>{
 if(event.persisted && googleBusy)location.reload();
});
