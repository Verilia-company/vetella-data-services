import {authPath,currentPage} from './auth-route.js';
import {refreshEditions} from './curriculum.js';
import {readAcademy} from './academy-load.js';
import {auth} from './studio-cloud.js';
export async function enterStudio(app) {
  const session=await readAcademy(async()=>{
    const result=await auth.getSession();
    if(result.error&&result.error.status!==401)throw Error('Session unavailable');
    return result;
  });
  if(session.data?.user){
    const access=await readAcademy(()=>refreshEditions(true,session));
    if(access==='admin')return session.data.user.id||session.data.user.email;
    if(access==='switch'){
      app.innerHTML='<h1>Course editor</h1><p>Switch to your administrator workspace to manage courses.</p><a class="button primary" href="/workspace/more">Switch workspace</a>';
      return false;
    }
  }
  location.replace(authPath(currentPage()));return false;
}
