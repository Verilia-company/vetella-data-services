import {workspaceSession,beginGoogle} from "./google-session.js";
import { auth } from "./studio-cloud.js";
import { refreshWorkspace } from "./workspace-cloud.js";
import { authPath, currentPage, destination } from "./auth-route.js";
import { offerWorkspaceInstall } from "./workspace-install.js";
import { api, signIn as googleSignIn, endSession } from "./workspace-cloud.js";
import { getSession, readLocal } from "./contributor-state.js";
import { consumePushOpen, offerBrowserPush, syncBrowserPush, watchBrowserPush } from "./workspace-push.js";

const projectLink=location.pathname==='/workspace/tasks' && new URLSearchParams(location.search).get('item')==='true-face-2026';
async function showBrief(render){
 const response=await fetch('/api/workspace?project=true-face-2026',{cache:'no-store'});
 if(!response.ok&&response.status!==404)throw Error('Project unavailable');
 const brief=response.ok?await response.json():null;
 document.title=(brief?.title||'Project unavailable')+' | Vetella';
 render({guestProject:{brief,join:authPath('/workspace/tasks?item=true-face-2026&start=1')}});
}
// Start before React mounts. Keep private data in memory for this document only.
// A signed-in person without a workspace yet; the voice page finishes their sign-up itself.
let newcomer=null;
async function prepare() {
  if(location.pathname==='/workspace/courses'){
    const target=destination(currentPage(),location.origin);
    if(target.startsWith('/workspace/courses/editor?')){
      location.replace(target);
      return "redirecting";
    }
  }
  const session = await workspaceSession(auth);
  if (session.error && session.error.status !== 401)
    throw Error("Session unavailable");
  if (session.error || !session.data?.user) {
    const landing=location.pathname==='/workspace/learning'?'/academy':location.pathname==='/workspace'?'/contributors':null;
    if(landing && !location.search && !location.hash){
      location.replace(landing);
      return 'redirecting';
    }
    return null;
  }
  const view = await refreshWorkspace(session,{openWorkspace:true});
  // Sending a signed-in non-admin back to sign-in here would loop (sign-in returns them to this page).
  if(view.user && location.pathname==='/workspace/courses' && view.user.role!=='admin' && !view.user.paused){
    location.replace(view.user.canSwitch?'/workspace/more':'/workspace');
    return 'redirecting';
  }
  if(view.user?.role==='new' && !view.user.paused)
    newcomer={session,name:view.user.name||session.data.user.name||'',email:session.data.user.email,image:session.data.user.image||''};
  if (
    !view.user ||
    view.user.paused ||
    !["admin", "client", "contributor"].includes(view.user.role)
  )
    return null;
  return session;
}
const ready = prepare().catch(() => undefined);

export async function openWorkspace(render) {
  const app = document.getElementById("contributor-app");
  app.renderWorkspace = render;
  const operations=location.pathname==="/workspace/operations";
  const checkin=location.pathname==="/workspace/checkin";
  const voice=location.pathname==="/workspace/voice",voices=location.pathname==="/workspace/voices";
  const dashboard = projectLink||operations||checkin||voice||voices?null:import("./contributor.js");
  const params=new URLSearchParams(location.search);
  // A check-in email link works without signing in; the link itself names the contributor.
  if(checkin&&params.get('link')){
    const {mountCheckin,linkCaller}=await import('./checkin.js');
    render({operationsMount:node=>node?mountCheckin(node,{call:linkCaller(params.get('link')),project:params.get('project'),
      signIn:authPath('/workspace/checkin'+(params.get('project')?'?project='+encodeURIComponent(params.get('project')):''))}):undefined});
    return;
  }
  const session=await ready;
  if (session === "redirecting") return;
  if (session === undefined) throw Error("Session unavailable");
  if (!session && projectLink && !getSession()?.paused) return showBrief(render);
  // The native speaker link: a landing page with Google sign-up for visitors, the recording steps once signed in.
  if(voice){
    const {mountVoice}=await import('./voice.js');
    const lang=params.get('lang');
    const start='/workspace/voice?start=1'+(lang?'&lang='+encodeURIComponent(lang):'');
    const signIn=authPath(start);
    // Opens Google's account picker at once; the callback finishes on the account page, which then asks for contact details.
    const google=()=>googleSignIn(beginGoogle(destination(start,location.origin)));
    document.title='Native speakers wanted | Vetella';
    const switchAccount=async()=>{await endSession().catch(()=>{});location.replace('/workspace/voice'+(lang?'?lang='+encodeURIComponent(lang):''));};
    const onboard=input=>api('onboard',{...input,role:'contributor',project:'voice'},newcomer.session);
    render({operationsMount:node=>node?mountVoice(node,{call:input=>api('voice',input),signIn,google,lang,guest:!session,
      newcomer:!session&&newcomer?{name:newcomer.name,email:newcomer.email,image:newcomer.image}:null,onboard,switchAccount}):undefined});
    return;
  }
  if (!session) return location.replace(authPath(currentPage()));
  // Contributors without a phone number must add one before using any workspace page.
  if (getSession()?.needsPhone) void import("./phone-prompt.js").then(m=>m.askForPhone());
  if(checkin){
    const {mountCheckin}=await import('./checkin.js');
    render({operationsMount:node=>node?mountCheckin(node,{call:input=>api('checkin',input),project:params.get('project')}):undefined});
    return;
  }
  if(voices){
    const {mountVoiceReview}=await import('./voice-review.js');
    document.title='Voice talent | Vetella';
    render({operationsMount:node=>node?mountVoiceReview(node,input=>api('voice',input)):undefined});
    return;
  }
  if(operations){
    const {mountOperations}=await import('./project-operations.js');
    render({operationsMount:node=>node?mountOperations(node,input=>api('project-ops',input),{account:session.data.user.email}):undefined});
    return;
  }
  const {openDashboard}=await (dashboard??import("./contributor.js"));
  openDashboard();
  const project=projectLink && getSession()?.role==="contributor";
  if(!project)offerWorkspaceInstall(session.data.session?.id);
  startBrowserPush(project);
  if(getSession()?.role==='admin'){
    let last=0;
    const check=()=>{
      if(getSession()?.role!=='admin'||Date.now()-last<9*60000)return;
      last=Date.now();
      void api('project-reminders').catch(()=>{});
    };
    check();
    setInterval(check,10*60000);
    window.addEventListener('focus',check);
  }
}

// Notifications: open the notice a push was tapped for, keep this device saved, and ask once the workspace is showing.
function startBrowserPush(project) {
  const user = getSession();
  if (!user?.email) return;
  consumePushOpen(api);
  watchBrowserPush(api, user.email);
  if(project && !readLocal('vetella-test-tasks',[]).find(t=>t.id==='true-face-2026')?.external?.ready)return;
  void syncBrowserPush(api, user.email).catch(() => {});
  if(project)return;
  setTimeout(() => {
    if(user.role==="contributor" && location.pathname==="/workspace/tasks" && new URLSearchParams(location.search).get("item")==="true-face-2026")return;
    void offerBrowserPush(api, user.email, user.role === "admin" ? "admin" : "start").catch(() => {});
  },2500);
}
