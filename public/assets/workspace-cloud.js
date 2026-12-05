import {auth} from './studio-cloud.js';
import {hydrate} from './contributor-state.js';
async function token(session) {
  session ??= await auth.getSession();
  if(session.error) throw Error(session.error.message || 'Sign-in service unavailable.');
  if(!session.data?.user) {
    const result=await auth.getAnonymousToken();
    if(!result.data?.token) throw Error('Could not connect. Refresh to retry.');
    return result.data.token;
  }
  let jwt=session.data.session?.token;
  if(jwt?.split('.').length!==3) jwt=(await auth.token()).data?.token;
  if(!jwt) throw Error('Your session expired. Sign in again.');
  return jwt;
}
export async function api(action,input={},session) {
  const response=await fetch('/api/workspace',{method:'POST',cache:'no-store',
    headers:{Authorization:'Bearer '+await token(session),'Content-Type':'application/json'},
    body:JSON.stringify({action,input})});
  let result;
  try {result=await response.json();} catch {throw Error('The workspace service is unavailable. Please retry.');}
  if(!response.ok) throw Error(result.error || 'Request failed. Please retry.');
  return result;
}
export async function refreshWorkspace(session){const view=await api('snapshot',{},session);hydrate(view);return view;}
export async function change(action,input={}){const result=await api(action,input);await refreshWorkspace();return result;}
export const signIn=async(callbackURL)=>{const r=await auth.signIn.social({provider:'google',callbackURL});if(r.error)throw Error(r.error.message);};
export const signOut=async()=>{const r=await auth.signOut();if(r.error)throw Error(r.error.message);location.replace('/auth');};
