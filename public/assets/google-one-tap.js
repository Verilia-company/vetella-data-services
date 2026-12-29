import {randomId} from './google-session.js';
// Public Web OAuth client configured for this app in Neon Auth.
const clientId='745842719004-8joqeuabnbpqmvd0rh7er2h43ho27sqo.apps.googleusercontent.com';
let started=false,active=false;
export function stopOneTap(){active=false;window.google?.accounts?.id?.cancel();}
export function startOneTap(auth,begin,onSuccess,onError){
 if(started||window.top!==window.self||typeof auth.signIn?.social!=='function')return;
 started=true;active=true;
 const nonce=randomId()+randomId();
 const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.async=true;
 script.onload=()=>{
   if(!active||!window.google?.accounts?.id)return;
   const id=window.google.accounts.id;
   try{
   id.initialize({client_id:clientId,nonce,auto_select:false,context:'signin',
     callback:async({credential})=>{
       if(!active||!credential)return;
       try{
         // The email is only a correlation hint. Neon verifies the credential.
         const segment=credential.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
         const claims=JSON.parse(atob(segment));
         if(!claims.email)throw Error('Select your Google account to continue.');
         const callbackURL=begin(claims.email);
         if(!callbackURL)return;
         const r=await auth.signIn.social({provider:'google',disableRedirect:true,idToken:{token:credential,nonce}});
         if(r.error)throw Error('One Tap could not confirm the account.');
         await onSuccess(callbackURL,r.data?.user?.id);
       }catch(error){onError(error);}
     }});
   Promise.resolve(id.prompt()).catch(()=>{active=false;});
   }catch{active=false;}
 };
 document.head.append(script);
}
