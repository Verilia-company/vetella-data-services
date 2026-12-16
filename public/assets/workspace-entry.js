import {workspaceSession} from "./google-session.js";
import { auth } from "./studio-cloud.js";
import { refreshWorkspace } from "./workspace-cloud.js";
import { authPath, currentPage, destination } from "./auth-route.js";
import { offerWorkspaceInstall } from "./workspace-install.js";
import { api } from "./workspace-cloud.js";
import { getSession } from "./contributor-state.js";
import { consumePushOpen, offerBrowserPush, syncBrowserPush, watchBrowserPush } from "./workspace-push.js";

// Start before React mounts. Keep private data in memory for this document only.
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
  if (
    !view.user ||
    (location.pathname==='/workspace/courses' && view.user.role!=='admin') ||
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
  const dashboard = import("./contributor.js");
  const [session, { openDashboard }] = await Promise.all([ready, dashboard]);
  if (session === "redirecting") return;
  if (session === undefined) throw Error("Session unavailable");
  if (!session) return location.replace(authPath(currentPage()));
  openDashboard();
  offerWorkspaceInstall(session.data.session?.id);
  startBrowserPush();
}

// Notifications: open the notice a push was tapped for, keep this device saved, and ask once the workspace is showing.
function startBrowserPush() {
  const user = getSession();
  if (!user?.email) return;
  consumePushOpen(api);
  watchBrowserPush(api, user.email);
  void syncBrowserPush(api, user.email).catch(() => {});
  setTimeout(() => void offerBrowserPush(api, user.email, user.role === "admin" ? "admin" : "start").catch(() => {}), 2500);
}
