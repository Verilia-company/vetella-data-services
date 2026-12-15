import {preview} from './course-preview.js';
import {authPath,currentPage} from './auth-route.js';
import {money,orders} from './commerce.js';
import {getSession,readLocal} from './contributor-state.js';
import {coursePath,esc} from './course-view.mjs';
import {wallet,freePoints,paidPoints,coursePoints,pointValue} from './learning-points.js';

export const available=()=>wallet(getSession()?.email,readLocal('learningRewards',[]),orders()).available;
const icon='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C2 8 5 0 9 4l3 4c10 0 7-8 3-4z"/></svg>';
export function offer(item){
 const user=getSession(), member=user?.role==='contributor'&&!user.paused;
 const points=item.price?paidPoints(item.price):freePoints;
 if(!points)return '';
 const goal=coursePoints(item.price),left=Math.max(0,goal-available());
 const benefit=item.testRange?'Earn points on referred course payments':item.price?'Earn up to '+points+' pts per paid referral':'Earn '+points+' pts per certified learner';
 const copy=item.testRange?'Earn 20% of the amount paid as learning points. 1 pt = UGX 100.':item.price?(left?Math.ceil(left/points)+' full-price referrals to unlock this course · 1 pt = UGX 100':'Enough points to unlock this course'):'When they complete this free course and pass · 1 pt = UGX 100';
 return '<div class="learn-offer"><strong>'+icon+benefit+'</strong><span>'+esc(copy)+'</span>'+
  (member?'<button type="button" data-course-invite="'+esc(item.id)+'">Refer &amp; earn ↗</button><input hidden readonly type="url" aria-label="Personal course link"><small aria-live="polite"></small>':
   !user||user.role==='new'?'<a href="'+esc(authPath(coursePath(item.id)))+'">Sign in to refer ↗</a>':'')+'</div>';
}
export function incoming(course,invite){
 if(!invite||!course)return '';
 const clean=esc(coursePath(course.id));
 const user=getSession();
 const action=user?.role==='contributor'?
  course.price?'<label><input type="checkbox" data-accept-course checked> Credit this invitation on purchase</label>':'<button type="button" data-join-course>Accept invitation</button>':
  '<a href="'+esc(authPath(currentPage()))+'">Sign in to accept</a>';
 return '<div class="learn-offer" data-incoming><strong>'+icon+'Course invitation</strong><span>Your referrer can earn learning points for this course. Your price stays the same.</span>'+action+
  '<a href="'+clean+'">Continue without referral</a><small aria-live="polite"></small></div>';
}
export function enableOffers(id,invite){
 document.addEventListener('click',async e=>{
  const button=e.target.closest('[data-course-invite],[data-join-course]');
  if(!button||button.disabled)return;
  const box=button.closest('.learn-offer'),status=box.querySelector('small');
  button.disabled=true;
  try{
   const {api}=await import('./workspace-cloud.js');
   if(button.hasAttribute('data-join-course')){
    await api('join-free',{id,invite});
    history.replaceState(null,'',coursePath(id));
    box.textContent='Invitation accepted. Finish the course and pass its assessments to earn your certificate.';
    return;
   }
   const field=box.querySelector('input');
   if(!field.value){
     const {path}=await api('course-invite',{id:button.dataset.courseInvite});
     field.value=new URL(path,location.origin).href;
   }
   field.hidden=false;field.select();
   try{await navigator.clipboard.writeText(field.value);status.textContent='Referral link copied.'}
   catch{status.textContent='Copy your personal course link.'}
   const course=preview(button.dataset.courseInvite);
   if(!box.querySelector('[download]')){
    const flyer=document.createElement('a');
    flyer.href=course.image;
    flyer.download='Vetella-'+button.dataset.courseInvite+'.jpg';
    flyer.textContent='Download course flyer';
    box.append(flyer);
   }
   if(navigator.share && !box.querySelector('[data-send]')){
    const share=document.createElement('button');
    share.type='button';share.dataset.send='';share.textContent='Share invitation';
    share.onclick=()=>{
      const text=course.hook+'\n'+course.title+' · '+course.facts+'\n'+course.outcome+' Pass to earn a shareable certificate.\nView the course and accept my invitation:';
      navigator.share({url:field.value,title:course.title,text}).catch(()=>{});
    };
    box.append(share);
   }
  }catch(error){status.textContent=error.message}
  finally{button.disabled=false}
 });
}

export function redemption(price){
 const balance=available(),max=Math.min(balance,coursePoints(price));
 return '<div class="learn-offer"><strong>'+icon+'Learning wallet · '+balance+' pts</strong><span>'+money(balance*pointValue)+' in course credit · '+coursePoints(price)+' pts for full access</span>'+
 (max?'<label>Points to use <input type="number" min="0" step="1" inputmode="numeric" max="'+max+'" value="0" data-use-points></label><button type="button" data-use-max>Use '+max+' points</button>':'')+
 '<span>Earn 1 point per UGX 500 a referred learner pays. Discounts and redeemed points reduce the reward.</span></div>';
}
