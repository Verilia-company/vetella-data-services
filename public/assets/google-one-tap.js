// Public Web OAuth client configured for this app in Neon Auth.
const clientId='745842719004-8joqeuabnbpqmvd0rh7er2h43ho27sqo.apps.googleusercontent.com';
let started=false,active=false;
export function stopOneTap(){active=false;window.google?.accounts?.id?.cancel();}
export function startOneTap(auth,begin,onSuccess,onError){
 if(started||window.top!==window.self)return;
 started=true;active=true;
 const nonce=crypto.randomUUID()+crypto.randomUUID();
 const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.async=true;
 script.onload=()=>{
   if(!active||!window.google?.accounts?.id)return;
   const id=window.google.accounts.id;
   id.initialize({client_id:clientId,nonce,auto_select:false,context:'signin',
     callback:async({credential})=>{
       if(!active||!credential)return;
       try{
         // The hosted provider can finish through an OAuth redirect. Preserve the
         // chosen destination and use the selected Google subject only as a hint.
         const segment=credential.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
         const claims=JSON.parse(atob(segment));
         if(!claims.email)throw Error('Select your Google account to continue.');
         const callbackURL=begin(claims.email);
         if(!callbackURL)return;
         const r=await auth.signIn.social({provider:'google',callbackURL,loginHint:claims.sub,idToken:{token:credential,nonce}});
         if(r.error)throw Error(r.error.message);
         if(!r.data?.url)await onSuccess(callbackURL);
       }catch(error){onError(error);}
     }});
   id.prompt();
 };
 document.head.append(script);
}
