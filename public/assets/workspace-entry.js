import { auth } from "./studio-cloud.js";
import { refreshWorkspace } from "./workspace-cloud.js";
import { authPath, currentPage } from "./auth-route.js";
import { offerWorkspaceInstall } from "./workspace-install.js";

export async function openWorkspace(render) {
  const app = document.getElementById("contributor-app");
  app.renderWorkspace = render;
  const session = await auth.getSession();
  if (session.error && session.error.status !== 401)
    throw Error("Session unavailable");
  if (session.error || !session.data?.user)
    return location.replace(authPath(currentPage()));
  const [{ openDashboard }, view] = await Promise.all([
    import("./contributor.js"),
    refreshWorkspace(session),
  ]);
  if (
    !view.user ||
    view.user.paused ||
    !["admin", "client", "contributor"].includes(view.user.role)
  )
    return location.replace(authPath(currentPage()));
  openDashboard();
  offerWorkspaceInstall(session.data.session?.id);
}
