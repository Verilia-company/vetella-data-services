import {enableSharing,shareButton} from './share-link.js';
import {authPath,currentPage} from './auth-route.js';
import {api,refreshWorkspace} from './workspace-cloud.js';
import {courses, owns, money, suspended} from './commerce.js';
import {getSession} from './contributor-state.js';
import {refreshEditions,revisions,metaFor} from './curriculum.js';
import {coursePage,coursePath,esc} from './course-view.mjs';

const params=new URLSearchParams(location.search);
const host=document.querySelector('#course-host');
const staticRoot=document.querySelector('[data-academy-course]');
const id=host?(host.dataset.course||params.get('course')):staticRoot?.dataset.academyCourse;
let initialCourse;
try {
  const view=await refreshWorkspace(undefined,id && params.get('preview')!=='draft'?{course:id}:{});
  initialCourse=view.course;
} catch(e){
  const target=document.querySelector('main');target.textContent='The academy could not connect. Refresh to retry.';throw e;
}
const user=getSession();

let verifiedPreview=false;
if(params.get('preview')==='draft' && user?.role==='admin') {
  await refreshEditions(true);verifiedPreview=true;
}
const authored=revisions();
const admin=user?.role==='admin';
const draft=verifiedPreview && params.get('preview')==='draft' && authored[id]?.draft;
const catalog=courses(Boolean(draft));
const course=catalog.find(c=>c.id===id);
const root=host??staticRoot;
const signInUrl=authPath(currentPage());
enableSharing(document);
function checkout() {
  const purchased=owns(user?.email,id);
  const unavailable=user?.paused || suspended(user?.email) || !course?.published && !purchased || !course || course.draftOnly;
  if(unavailable) {
    root.innerHTML='<section class="enrol-panel"><a href="/academy">← All courses</a><h1>Course unavailable</h1><p>'+ (suspended(user?.email)?'Your contributor account is paused.':'This course is currently closed to enrolment.')+'</p></section>';
    return;
  }
  const summary=course.summary??'';
  let currentQuote={amount:course.price,code:''};
  root.innerHTML='<section class="enrol-panel"><a href="/academy">← All courses</a><p class="eyebrow">'+esc(course.category)+'</p>'+
    '<h1>'+esc(course.title)+'</h1><p>'+esc(summary)+'</p><dl class="enrol-facts"><div><dt>Lessons</dt><dd>'+course.lessons+'</dd></div>'+
    '<div><dt>Video sessions</dt><dd>'+course.videos+'</dd></div><div><dt>Study time</dt><dd>'+course.minutes+' min</dd></div></dl>'+
    '<div class="enrol-price"><span>One-time course access</span><strong>'+money(course.price)+'</strong></div>'+
    '<p>Includes written lessons, the practical assignment and all course assessments.</p>'+
    (user?.role==='contributor'?'<details class="discount-entry"><summary>Have a discount code?</summary><form data-discount><label>Discount code<input name="code" maxlength="24"></label><button class="button outline">Apply code</button></form></details><p data-total></p><button type="button" class="button primary" data-buy>Place order · '+money(course.price)+'</button>':
      (user?.role==='client'?'<p>Course purchases use a contributor account.</p><a class="button primary" href="'+signInUrl+'">Switch workspace account</a>':'<a class="button primary" href="'+signInUrl+'">Sign in to enrol</a>'))+
    '<p class="enrol-note">We confirm payment before opening paid course access.</p><p role="status"></p>'+
    (course.published?shareButton('course',course.title,coursePath(id)):'')+'</section>';
  root.querySelector('[data-discount]')?.addEventListener('submit',async event=>{
    event.preventDefault();
    const status=root.querySelector('[role=status]');
    try {
      currentQuote=await api('quote',{id,code:event.target.elements.code.value});
      root.querySelector('[data-total]').textContent=currentQuote.code ? currentQuote.code+' applied · Save '+money(currentQuote.saving) : '';
      root.querySelector('[data-buy]').textContent='Place order · '+money(currentQuote.amount);
      status.textContent='Total updated.';
    } catch(error) {status.textContent=error.message;}
  });
  root.querySelector('[data-buy]')?.addEventListener('click',async event=>{
    const button=event.currentTarget;
    try {
      button.disabled=true;
      const receipt=await api('order',{id,amount:currentQuote.amount,code:currentQuote.code});
      const paid=receipt.status==='paid';
      root.innerHTML='<section class="enrol-panel"><h1>'+(paid?'Your course is ready':'Order received')+'</h1><p>'+esc(course.title)+'</p><p>Order '+esc(receipt.id.slice(0,8).toUpperCase())+' · '+money(receipt.amount)+'</p>'+
        (paid?'<a class="button primary" href="'+coursePath(id)+'">Start learning</a>':'<p>Contact Vetella with your order reference for payment instructions. Access opens when our team confirms receipt.</p><a class="button primary" href="/contact">Contact Vetella</a>')+' <a href="/workspace/purchases">View orders</a></section>';
    } catch(error) {button.disabled=false;root.querySelector('[role=status]').textContent=error.message;}
  });
}

function catalogueCards() {
  const grid=document.querySelector('[data-academy-catalog] .cards');
  for(const item of courses()){
    let card=document.querySelector('[data-course-card="'+item.id+'"]');
    if(!item.published || item.draftOnly) {card?.remove();continue;}
    const dynamic=item;
    if(!card && grid && dynamic) {
      card=document.createElement('article');card.className='course-card';card.dataset.courseCard=item.id;
      card.innerHTML='<p class="eyebrow"></p><h2></h2><p></p><p class="course-facts"></p><span class="course-state"></span><a class="button outline">Open course</a>';
      grid.append(card);
    }
    if(!card)continue;
    card.dataset.access=item.price?'paid':'free';
    const link=card.querySelector('a');
    if(dynamic) {
      card.querySelector('h2').textContent=item.title;
      card.querySelector('.eyebrow').textContent=item.category;
      card.querySelector('h2 + p').textContent=item.summary;
      card.querySelector('.course-facts').textContent=item.lessons+' lessons · '+item.videos+' video sessions · '+item.minutes+' min';
      link.href=coursePath(item.id);
    }
    card.parentElement.append(card);
    const label=document.createElement('strong');
    label.className='academy-price';label.textContent=owns(user?.email,item.id)?'Purchased':item.price?money(item.price):'Free';
    link.before(label);
    const actions=document.createElement('div');
    actions.className='actions';
    link.before(actions);
    actions.append(link);
    actions.insertAdjacentHTML('beforeend',shareButton('course',item.title,coursePath(item.id)));
  }
}
async function start() {
  if(host && !id){
    host.innerHTML='<section class="enrol-panel"><h1>Choose a course</h1><p>Open a course from the Academy to see its lessons and assignments.</p><a class="button primary" href="/academy">Browse courses</a></section>';
    return;
  }
  if(!root) {
    catalogueCards();
  } else {
    const canRead=draft || course && !course.draftOnly && !user?.paused && !suspended(user?.email) &&
      (admin || owns(user?.email,id) || course.published && !course.price);
    if(!canRead) {checkout();return;}
    const doc=draft || initialCourse || await api('document',{id});
    if(doc) {
      const shell=document.createElement('div');
      shell.innerHTML=coursePage(doc);
      if(!draft && course.published)
        shell.querySelector('#course-intro .course-facts').insertAdjacentHTML('afterend',shareButton('course',course.title,coursePath(id)));
      root.replaceWith(shell);
      shell.querySelector('[data-practice-download]')?.addEventListener('click',async()=>{
        const {downloadCSV}=await import('./workspace-data.js');
        downloadCSV(id+'-practice.csv',doc.practice.header,doc.practice.rows);
      });
      document.title=doc.title+' | Vetella Academy';
      if(draft) {
        shell.dataset.draftPreview=id;
        const banner=document.createElement('div');banner.className='studio-preview';
        banner.innerHTML='<strong>Draft preview</strong> <a href="/course-studio?course='+encodeURIComponent(id)+'">Back to editor</a>';
        shell.prepend(banner);
      }
    }
  }
  await import('./academy.js');
  if(location.hash && root) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
}
start().catch(()=>{
  const target=root?.isConnected?root:document.querySelector('main');
  target.innerHTML='<section class="enrol-panel"><h1>Course could not load</h1><p>Refresh to try again.</p><a href="/academy">Back to courses</a></section>';
});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
window.addEventListener('storage',e=>{
  if(['vetella-curriculum-v1','vetella-course-settings','vetella-course-orders','vetella-paused-users'].includes(e.key)) location.reload();
});
