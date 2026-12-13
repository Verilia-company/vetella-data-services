import {bindDraft,clearFormDraft} from "./tab-drafts.js";
import {authPath,currentPage} from './auth-route.js';
import {signOut} from './workspace-cloud.js';
import {auth,rpc} from './studio-cloud.js';
import {esc} from './course-view.mjs';
export async function enterStudio(app) {
  const session=await auth.getSession();
  if(session.error) throw Error(session.error.message || 'Sign-in service unavailable. Refresh to retry.');
  if(session.data?.user && await rpc('studio_access')==='admin')return session.data.user.id||session.data.user.email;
  location.replace(authPath(currentPage()));return false;
}

export function management(app,courses,owner) {
  const home=location.origin+'/course-studio';
  app.innerHTML='<div class="studio-top"><h1>Course Studio</h1><a href="/workspace">Operations</a><a class="button primary" href="/course-studio?new=1">Create course</a></div>'+
    '<section class="studio-panel"><h2>Courses</h2><ul>'+Object.entries(courses).map(([id,c])=>'<li><a href="/course-studio?course='+encodeURIComponent(id)+'">'+esc(c.title)+'</a></li>').join('')+'</ul></section>'+
    '<section class="studio-panel"><h2>Invite an administrator</h2><form><label>Google account email<input name="address" type="email" required maxlength="254"></label><button class="button primary">Create invitation</button></form><p role="status"></p><a data-share hidden>Send invitation by email</a></section>'+
    '<button class="button outline" data-logout>Sign out</button>';
  const form=app.querySelector('form'),status=app.querySelector('[role=status]'),share=app.querySelector('[data-share]');
  bindDraft(form,['studio-invite',owner]);
  form.onsubmit=async event=>{
    event.preventDefault();
    const email=form.elements.address.value.trim(),button=form.querySelector('button');
    button.disabled=true;share.hidden=true;
    try {
      const result=await rpc('studio_invite',{address:email});
      clearFormDraft(form);
      if(result==='already_admin')status.textContent=email+' is already an administrator.';
      else {
        status.textContent='Invitation ready for '+email+'. Share the sign-in link with them.';
        share.href='mailto:'+encodeURIComponent(email)+'?subject='+encodeURIComponent('Vetella Course Studio invitation')+'&body='+encodeURIComponent('You are invited to administer Vetella Course Studio. Sign in with '+email+' and accept your invitation at '+home);
        share.hidden=false;
      }
    }catch(e){status.textContent=e.message;}finally{button.disabled=false;}
  };
  app.querySelector('[data-logout]').onclick=async()=>{try{await signOut();}catch(e){status.textContent=e.message;}};
}
