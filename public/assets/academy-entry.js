import {checkoutPayment,paymentPanel} from './iotec-payment.js';
import {readAcademy,reconnect} from './academy-load.js';
import {api,workspaceSnapshot} from './workspace-cloud.js';
import {readDraft,writeDraft,forgetDraft} from "./tab-drafts.js";
import {mountPromotion} from './promotions.js';
import {offer,incoming,enableOffers,redemption,available} from './course-offer.js';
import {pointValue,coursePoints} from './learning-points.js';
import {enableSharing,shareButton} from './share-link.js';
import {authPath,currentPage} from './auth-route.js';
import {courses, owns, money, orders, suspended} from './commerce.js';
import {hydrate,getSession} from './contributor-state.js';
import {catalogIndex,refreshEditions,revisions,metaFor} from './curriculum.js';
import {coursePage,coursePath,esc} from './course-view.mjs';

const params=new URLSearchParams(location.search);
const host=document.querySelector('#course-host');
const staticRoot=document.querySelector('[data-academy-course]');
const id=host?(host.dataset.course||params.get('course')):staticRoot?.dataset.academyCourse;
// Search the public catalogue immediately, even during a cold start.
function setupFilters(catalogView){
  if(!catalogView)return ()=>{};
  let catalogue=catalogIndex();
  catalogView.querySelector('#academy-summary').closest('section').hidden=true;
  const filters = catalogView.querySelectorAll('[data-academy-filter]');
  const search = document.querySelector('#academy-search');
  const access = document.querySelector('#academy-access');
  const clear = document.querySelector('#academy-clear-filters');
  access.disabled=true;
  let filterKey;
  let category='All',changed=false;
  function filterCourses() {
    changed=true;
    if(filterKey)writeDraft(filterKey,{term:search.value,access:access.value,category});
    const term=search.value.trim().toLowerCase();
    let total=0;
    for(const card of catalogView.querySelectorAll('[data-course-card]')) {
      const meta=catalogue[card.dataset.courseCard];
      if(!meta)continue;
      const matches=(!term || [meta.title,meta.summary,meta.category].join(' ').toLowerCase().includes(term)) &&
        (category==='All'||meta.category===category) && (!access.value||card.dataset.access===access.value);
      card.hidden=!matches;
      if(matches)total++;
    }
    clear.hidden=!term && !access.value && category==='All';
    document.querySelector('#academy-filter-status').textContent=total?total+' courses shown':'No courses match these filters.';
    filters.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.academyFilter===category)));
  }
  filters.forEach(button=>button.addEventListener('click',()=>{category=button.dataset.academyFilter;filterCourses();}));
  search.addEventListener('input',filterCourses);
  access.addEventListener('change',filterCourses);
  clear.addEventListener('click',()=>{category='All';access.value='';search.value='';filterCourses();search.focus();});
  return online=>{
    catalogue=catalogIndex();
    access.disabled=!online;
    catalogView.querySelector('#academy-summary').closest('section').hidden=!online;
    filterKey=['academy-filters',getSession()?.email||'guest'];
    const saved=readDraft(filterKey);
    if(!changed && saved){
      search.value=saved.term;category=saved.category;
      if(online)access.value=saved.access;
    }
    if(!online)filterKey=null;
    filterCourses();
  };
}
const catalogView=document.querySelector('[data-academy-catalog]');
const syncFilters=setupFilters(catalogView);
const root=host??staticRoot;
function unavailable(){
  if(catalogView){
    syncFilters(false);
    const banner=document.createElement('div');
    banner.className='wrap actions';
    catalogView.querySelector('.page-hero').after(banner);
    reconnect(banner,'You can still browse courses. Reconnect for prices and saved progress.');
    return;
  }
  const item=Object.hasOwn(catalogIndex(),id)?catalogIndex()[id]:null;
  const panel=document.createElement('section');
  panel.className='enrol-panel';
  panel.innerHTML='<a href="/academy">← All courses</a><h1>'+esc(item?.title||'Vetella Academy')+'</h1>'+
    (item?'<p>'+esc(item.summary)+'</p><p>'+item.lessons+' lessons · '+item.minutes+' min</p>':'');
  reconnect(panel,'Reconnect to open this course.');
  (root?.isConnected?root:document.querySelector('main')).replaceChildren(panel);
}
async function openAcademy(){
const preview=params.get('preview')==='draft';
const view=await readAcademy(()=>workspaceSnapshot(undefined,id && !preview?{course:id}:{}));
hydrate(view);
const initialCourse=view.course;
const user=getSession();
let verifiedPreview=false;
if(preview && user?.role==='admin'){
  const access=await readAcademy(()=>refreshEditions(true));
  if(access!=='admin')throw Error('Preview unavailable');
  verifiedPreview=true;
}
const authored=revisions();
const admin=user?.role==='admin';
const draft=verifiedPreview && params.get('preview')==='draft' && authored[id]?.draft;
const catalog=courses(Boolean(draft));
const course=catalog.find(c=>c.id===id);
const signInUrl=authPath(currentPage());
enableSharing(document);
const invite=params.get('invite');
enableOffers(id,invite);
function checkout() {
  const purchased=owns(user?.email,id);
  const unavailable=user?.paused || suspended(user?.email) || !course?.published && !purchased || !course || course.draftOnly;
  if(unavailable) {
    root.innerHTML='<section class="enrol-panel"><a href="/academy">← All courses</a><h1>Course unavailable</h1><p>'+ (suspended(user?.email)?'Your contributor account is paused.':'This course is currently closed to enrolment.')+'</p></section>';
    return;
  }
  const pending=orders().find(o=>o.email===user?.email && o.course===id && o.status==='pending');
  if(pending){
    root.innerHTML='<section class="enrol-panel"><a href="/academy">← All courses</a><h1>'+esc(course.title)+'</h1><p>Awaiting payment confirmation · '+money(pending.amount)+
      (pending.points?' · '+pending.points+' points reserved':'')+'</p>'+paymentPanel(pending,view.mobileMoney)+'<a href="/workspace/purchases">View order</a>'+offer(course)+'</section>';
    checkoutPayment(root,pending);
    return;
  }
  const summary=course.summary??'';
  let currentQuote={amount:course.price,code:''};
  root.innerHTML='<section class="enrol-panel"><a href="/academy">← All courses</a><p class="eyebrow">'+esc(course.category)+'</p>'+
    '<h1>'+esc(course.title)+'</h1><p>'+esc(summary)+'</p><dl class="enrol-facts"><div><dt>Lessons</dt><dd>'+course.lessons+'</dd></div>'+
    '<div><dt>Video sessions</dt><dd>'+course.videos+'</dd></div><div><dt>Study time</dt><dd>'+course.minutes+' min</dd></div></dl>'+
    '<div class="enrol-price"><span>One-time course access</span><strong>'+money(course.price)+'</strong></div>'+
    '<p>Includes written lessons, the practical assignment and all course assessments.</p>'+
    incoming(course,invite)+offer(course)+
    (user?.role==='contributor'?redemption(course.price)+'<details class="discount-entry"><summary>Have a discount code?</summary><form data-discount><label>Discount code<input name="code" maxlength="24"></label><button class="button outline">Apply code</button></form></details><p data-total></p><button type="button" class="button primary" data-buy>Place order · '+money(course.price)+'</button>':
      (user?.role==='client'?'<p>Course purchases use a contributor account.</p><a class="button primary" href="'+signInUrl+'">Switch workspace account</a>':'<a class="button primary" href="'+signInUrl+'">Sign in to enrol</a>'))+
    '<p class="enrol-note">We confirm payment before opening paid course access.</p><p data-purchase-status role="status"></p>'+
    (course.published?shareButton('course',course.title,coursePath(id)):'')+'</section>';
  const points=root.querySelector('[data-use-points]'), buy=root.querySelector('[data-buy]');
  function update(){
    const n=Number(points?.value||0);
    const credit=Math.min(currentQuote.amount,n*pointValue);
    buy.disabled=!!points&&!points.checkValidity();
    const note=root.querySelector('.enrol-note');
    note.textContent=credit===currentQuote.amount?'Access opens immediately. No cash payment is needed.':'Cash payments need confirmation. Any points used are reserved until confirmation or cancellation.';
    root.querySelector('[data-total]').textContent=(currentQuote.code?currentQuote.code+' · Saved '+money(currentQuote.saving)+' · ':'')+
      (credit?'Credit '+money(credit)+' · ':'')+'Due '+money(currentQuote.amount-credit);
    buy.textContent=currentQuote.amount===credit?'Unlock course · '+n+' pts':'Place order · '+money(currentQuote.amount-credit);
  }
  const key=['checkout',user?.email,id];
  const code=root.querySelector('[name=code]');
  const saved=readDraft(key);
  if(saved&&buy){
    if(points)points.value=String(Math.min(Number(points.max),Number(saved.points)||0));
    if(code&&saved.code){
      code.value=saved.code;
      code.closest('details').open=true;
      root.querySelector('[data-purchase-status]').textContent='Apply the restored discount code to check its current value.';
    }
  }
  const backup=()=>writeDraft(key,{code:code?.value,points:points?.value});
  code?.addEventListener('input',backup);
  points?.addEventListener('input',()=>{update();backup();});
  root.querySelector('[data-use-max]')?.addEventListener('click',()=>{points.value=points.max;update();backup()});
  if(buy)update();
  root.querySelector('[data-discount]')?.addEventListener('submit',async event=>{
    event.preventDefault();
    const status=root.querySelector('[data-purchase-status]');
    try {
      currentQuote=await api('quote',{id,code:event.target.elements.code.value});
      if(points){
        points.max=String(Math.min(available(),coursePoints(currentQuote.amount)));
        points.value=String(Math.min(Number(points.value),Number(points.max)));
        root.querySelector('[data-use-max]').textContent='Use '+points.max+' points';
      }
      update();
      status.textContent='Total updated.';
    } catch(error) {status.textContent=error.message;}
  });
  root.querySelector('[data-buy]')?.addEventListener('click',async event=>{
    const button=event.currentTarget;
    try {
      button.disabled=true;
      const n=Number(points?.value||0);
      const receipt=await api('order',{id,placement:params.get('placement'),points:n,amount:Math.max(0,currentQuote.amount-n*pointValue),code:currentQuote.code,
        invite:root.querySelector('[data-accept-course]')?.checked?invite:undefined});
      forgetDraft(key);
      const paid=receipt.status==='paid';
      root.innerHTML='<section class="enrol-panel"><h1>'+(paid?'Your course is ready':'Order received')+'</h1><p>'+esc(course.title)+'</p><p>Order '+esc(receipt.id.slice(0,8).toUpperCase())+' · '+money(receipt.amount)+(receipt.points?' + '+receipt.points+' pts':'')+'</p>'+
        (paid?'<a class="button primary" href="'+coursePath(id)+'">Start learning</a>':paymentPanel(receipt,view.mobileMoney))+' <a href="/workspace/purchases">View orders</a></section>';
      if(!paid)checkoutPayment(root,receipt);
    } catch(error) {button.disabled=false;root.querySelector('[data-purchase-status]').textContent=error.message;}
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
    card.insertAdjacentHTML('beforeend',offer(item));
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
    syncFilters(true);
    const hero=document.querySelector('[data-academy-catalog] .page-hero');
    if(hero){
      const slot=document.createElement('div');
      slot.className='wrap';hero.after(slot);mountPromotion(slot,'catalogue');
    }
  } else {
    const canRead=draft || course && !course.draftOnly && !user?.paused && !suspended(user?.email) &&
      (admin || owns(user?.email,id) || course.published && !course.price);
    if(!canRead) {checkout();return;}
    const doc=draft || initialCourse || await readAcademy(()=>api('document',{id}));
    if(doc) {
      const shell=document.createElement('div');
      shell.innerHTML=coursePage(doc);
      if(!draft && course.published)
        shell.querySelector('#course-intro .course-facts').insertAdjacentHTML('afterend',incoming(course,invite)+offer(course)+shareButton('course',course.title,coursePath(id)));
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
await start();
}
openAcademy().catch(unavailable);
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
window.addEventListener('storage',e=>{
  if(['vetella-curriculum-v1','vetella-course-settings','vetella-course-orders','vetella-paused-users'].includes(e.key)) location.reload();
});
