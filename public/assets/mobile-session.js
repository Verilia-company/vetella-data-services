import { auth } from "./studio-cloud.js";
import { refreshWorkspace } from "./workspace-cloud.js";
import { authPath, currentPage } from "./auth-route.js";
import { mobileView } from "./mobile-view.js";

import { workspaceLanding } from "./workspace-landing.js";
import { offerWorkspaceInstall } from "./workspace-install.js";

export async function load() {
  const session = await auth.getSession();
  if (session.error && session.error.status !== 401)
    throw Error("Unable to check your session.");
  if (session.error || !session.data?.user)
    return location.replace(authPath(currentPage()));
  const { user } = await refreshWorkspace(session);
  if (!user || user.paused || user.role === "new")
    return location.replace(authPath(currentPage()));
  const destination = workspaceLanding(user.role, location.search, location.hash);
  if (destination) return location.replace(destination);
  if (user.role !== "contributor") return location.replace("/contributor-portal");
  offerWorkspaceInstall(session.data.session?.id);
  return mobileView(user);
}
