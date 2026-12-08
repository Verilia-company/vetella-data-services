import './theme.js';
import {auth} from './studio-cloud.js';
import {refreshWorkspace} from './workspace-cloud.js';
import {authPath,currentPage} from './auth-route.js';

import {offerWorkspaceInstall} from './workspace-install.js';

const app=document.querySelector('#contributor-app');
// Start loading the dashboard while Neon checks the session.
const dashboard=import('./contributor.js').then(module=>({module}),error=>({error}));
try {
  const session=await auth.getSession();
  if(session.error && session.error.status!==401)throw Error(session.error.message || 'Could not check your session.');
  if(!session.data?.user || session.error){
    location.replace(authPath(currentPage()));
  }else{
    const [{module,error},view]=await Promise.all([dashboard,refreshWorkspace(session)]);
    if(error)throw error;
    module.openDashboard();
    if(view.user && !view.user.paused && view.user.role!=='new')offerWorkspaceInstall(session.data.session?.id);
  }
}catch(error){
  app.innerHTML='<section class="workspace-login"><h1>Workspace unavailable</h1><p role="status"></p><button class="button outline">Retry</button></section>';
  app.querySelector('p').textContent=error.message;
  app.querySelector('button').onclick=()=>location.reload();
}
