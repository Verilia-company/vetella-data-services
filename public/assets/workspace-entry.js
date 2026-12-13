import {workspaceSession} from "./google-session.js";
import { auth } from "./studio-cloud.js";
import { refreshWorkspace } from "./workspace-cloud.js";
import { authPath, currentPage } from "./auth-route.js";
import { offerWorkspaceInstall } from "./workspace-install.js";

// Start before React mounts. Keep private data in memory for this document only.
async function prepare() {
  const session = await workspaceSession(auth);
  if (session.error && session.error.status !== 401)
    throw Error("Session unavailable");
  if (session.error || !session.data?.user) return null;
  const view = await refreshWorkspace(session,{openWorkspace:true});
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
  const dashboard = import("./contributor.js");
  const [session, { openDashboard }] = await Promise.all([ready, dashboard]);
  if (session === undefined) throw Error("Session unavailable");
  if (!session) return location.replace(authPath(currentPage()));
  openDashboard();
  offerWorkspaceInstall(session.data.session?.id);
}
