import {readDraft,writeDraft} from "./tab-drafts.js";
import {auth} from './studio-cloud.js';
import {googleButton} from './google-button.js';
import {stopOneTap} from './google-one-tap.js';
const emailField='<label>Email address<input name="email" type="email" maxlength="254" required autocomplete="email"></label>';
const nameField='<label>Full name<input name="name" autocomplete="name" maxlength="80" required></label>';
const codeField='<label>Email code<input name="otp" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label>';
const passwordField=fresh=>'<label>'+(fresh?'New password':'Password')+'<input name="password" type="password" '+(fresh?'minlength="8" ':'')+'maxlength="128" required autocomplete="'+(fresh?'new-password':'current-password')+'"></label>';
const link=(mode,label)=>'<button class="alternate" type="button" data-mode="'+mode+'">'+label+'</button>';
const fields=(mode,html,button)=>'<form data-email-form="'+mode+'">'+html+'<button class="button primary">'+button+'</button></form>';
const needsVerification=error=>error.code==='EMAIL_NOT_VERIFIED' ||
  /^(?:email (?:is )?not verified|email verification required|please verify your email(?: address)?)[.!]?$/i.test(error.message.trim());
const checked=result=>{if(result.error)throw Object.assign(Error(result.error.message||'Unable to complete that request.'),{code:result.error.code,status:result.error.status});return result.data;};
export function emailAuth(controls,show,status,resume,callbackURL){
 const message=e=>e.status===429?'Too many requests. Wait a few minutes before requesting another code.':e.message;
 let pending=false;
 function busy(value){
   pending=value;
   controls.inert=value;
   for(const button of controls.querySelectorAll('button'))button.disabled=value;
 }
 const key=['auth-fields'],previous=readDraft(key);
 let email=previous?.email||'',name=previous?.name||'',mode='signin';
 function persist(){
   email=controls.querySelector('[data-email-form] [name=email]')?.value??email;
   name=controls.querySelector('[data-email-form] [name=name]')?.value??name;
   writeDraft(key,{email,name,mode});
 }
 controls.addEventListener('input',e=>{if(e.target.closest('[data-email-form]'))persist();});
 function render(view,address){
   if(address)email=address;
   mode=view;
   if(view!=='signin')stopOneTap();
   if(view==='signin'||view==='signup'){
     const join=view==='signup';
     show(join?'Create your Vetella account':'Sign in to Vetella',join?'Use Google or register with your email address.':'Access your Vetella workspace.',googleButton(join)+
       '<div class="auth-divider">or</div>'+fields(view,(join?nameField:'')+emailField+passwordField(join),join?'Create account':'Sign in with email')+
       '<div class="auth-links">'+(join?link('signin','Already have an account? Sign in'):link('forgot','Forgot password?')+link('signup','Create an account')+link('request-code','Verify my email'))+'</div>');
   }else if(view==='request-code'){
     show('Request a verification code','Enter the email address you used to create your account.',fields(view,emailField,'Send verification code')+link('signin','Back to sign in'));
   }else if(view==='forgot'){
     show('Reset your password','Enter your account email to request a recovery code.',fields(view,emailField,'Send recovery code')+link('signin','Back to sign in'));
   }else if(view==='verify'){
     show('Verify your email','Enter the six-digit verification code for '+email+'.',fields(view,codeField,'Verify email')+link('resend','Resend code')+link('request-code','Change email address')+
       '<p>Check spam or junk for accounts@notify.vetelladata.com. Use the newest code. If you use Google, you can continue with the same email address.</p>'+googleButton(false)+link('signin','Back to sign in'));
   }else{
     show('Choose a new password','Enter the recovery code sent to '+email+' and a new password.',fields('reset',codeField+passwordField(true),'Reset password')+link('forgot','Request another code')+link('signin','Back to sign in'));
   }
   const input=controls.querySelector('[name=email]');if(input)input.value=email;
   const fullName=controls.querySelector('[name=name]');if(fullName)fullName.value=name;
   persist();
 }
 controls.addEventListener('click',async event=>{
   const button=event.target.closest('[data-mode]');if(!button||pending)return;
   email=controls.querySelector('[name=email]')?.value.trim()||email;
   const view=button.dataset.mode;
   if(view!=='resend'){render(view);return;}
   busy(true);
   try{checked(await auth.emailOtp.sendVerificationOtp({email,type:'email-verification'}));status.textContent='If your email still needs verification, a new code should arrive shortly. Check spam or junk too.';}
   catch(e){status.textContent=message(e);}finally{busy(false);}
 });
 controls.addEventListener('submit',async event=>{
   const form=event.target;if(!form.dataset.emailForm)return;
   event.preventDefault();if(pending)return;stopOneTap();const data=Object.fromEntries(new FormData(form));
   if(data.email)email=data.email.trim().toLowerCase();busy(true);status.textContent='';
   try{
     switch(form.dataset.emailForm){
     case 'signin':
       checked(await auth.signIn.email({email,password:data.password,rememberMe:true,callbackURL}));
       await resume();break;
     case 'signup':
       checked(await auth.signUp.email({name:data.name.trim(),email,password:data.password,callbackURL}));render('verify');break;
     case 'request-code':
       checked(await auth.emailOtp.sendVerificationOtp({email,type:'email-verification'}));
       render('verify');
       status.textContent='If your email still needs verification, a code should arrive shortly. Check spam or junk too.';
       break;
     case 'verify':
       checked(await auth.emailOtp.verifyEmail({email,otp:data.otp}));render('signin');await resume();if(controls.querySelector('[data-email-form="signin"]'))status.textContent='Email verified. Sign in to continue.';break;
     case 'forgot':
       checked(await auth.emailOtp.sendVerificationOtp({email,type:'forget-password'}));render('reset');break;
     case 'reset':
       checked(await auth.emailOtp.resetPassword({email,otp:data.otp,password:data.password}));render('signin');status.textContent='Password updated. Sign in with your new password.';break;
     }
   }catch(e){
     if(form.dataset.emailForm==='signin' && needsVerification(e)){
       render('verify');
       status.textContent='Check your inbox and spam folder. If no code arrives, select Resend code or continue with Google.';
     }
     else status.textContent=message(e);
   }finally{busy(false);}
 });
 return {render,mode:()=>mode};
}
