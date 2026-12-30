import {releaseBrowserPush,showAppBadge} from './workspace-push.js';
import {clearGoogle} from './google-session.js';
import {forgetSessionDrafts} from "./tab-drafts.js";
import {auth} from './studio-cloud.js';
import {dataApiToken,signedInSnapshot} from './data-api-session.js';
import {hydrate} from './contributor-state.js';
async function token(session) {
  session ??= await auth.getSession();
  if(session.error) throw Error(session.error.message || 'Sign-in service unavailable.');
  if(!session.data?.user) {
    const result=await auth.getAnonymousToken();
    if(!result.data?.token) throw Error('Could not connect. Refresh to retry.');
    return result.data.token;
  }
  return dataApiToken(auth,session);
}
export async function api(action,input={},session) {
  const read = action==='chat-file' || action==='chats' || action==='discussion';
  if (!read) return request(action,input,session);
  const current=session??await auth.getSession();
  if(!current.data?.user?.id)throw Object.assign(Error('Sign in again.'),{status:401});
  try{return await request(action,input,current);}
  catch(error){
    if(error.status!==401)throw error;
    const fresh=await auth.getSession({fetchOptions:{headers:{'X-Force-Fetch':'true'},cache:'no-store'}});
    if(fresh.error||fresh.data?.user?.id!==current.data.user.id)throw error;
    return request(action,input,fresh);
  }
}
async function request(action,input,session) {
  const response=await fetch('/api/workspace',{method:'POST',cache:'no-store',keepalive:action==='study-event'||action==='promotion-event'||action==='price-view'||action==='price-seen'||action==='navigation-event',
    headers:{Authorization:'Bearer '+await token(session),'Content-Type':'application/json'},
    body:JSON.stringify({action,input})});
  let result;
  try {result=await response.json();} catch {throw Error('The workspace service is unavailable. Please retry.');}
  if(!response.ok) throw Object.assign(Error(result.error || 'Request failed. Please retry.'),{status:response.status});
  return result;
}
export async function workspaceSnapshot(session,options={}){
  session ??= await auth.getSession();
  return signedInSnapshot(auth,session,current=>api('snapshot',options,current));
}
export async function refreshWorkspace(session,options){const view=await workspaceSnapshot(session,options);hydrate(view);if(view?.user)showAppBadge(view.data?.notificationUnread??0);return view;}
// The action has committed once api() resolves. A failed reload afterwards must not report it as failed,
// or the person repeats it (duplicate tasks or submissions); retry the reload once instead.
export async function change(action,input={}){
  const result=await api(action,input);
  try{await refreshWorkspace();}
  catch{await new Promise(r=>setTimeout(r,1500));await refreshWorkspace().catch(e=>console.warn('Workspace reload failed after a saved change',e?.message));}
  return result;
}
export async function signIn(callbackURL){
  const r=await auth.signIn.social({provider:'google',callbackURL,disableRedirect:true});
  if(r.error||!r.data?.url)throw Error('Unable to reach Google. Please try again.');
  const url=new URL(r.data.url);
  if(url.protocol!=='https:')throw Error('Unable to reach Google.');
  if(url.hostname==='accounts.google.com')url.searchParams.set('prompt','select_account');
  location.replace(url.href);
}
export async function endSession(){
  await Promise.race([releaseBrowserPush(api).catch(()=>{}),new Promise(resolve=>setTimeout(resolve,2000))]);
  return auth.signOut();
}
export const signOut=async()=>{const r=await endSession();if(r.error)throw Error(r.error.message);clearGoogle();forgetSessionDrafts();location.replace('/auth');};

