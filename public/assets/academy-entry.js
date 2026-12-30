import {checkoutPayment,paymentPanel,phoneField} from './iotec-payment.js';
import {readAcademy,reconnect} from './academy-load.js';
import {api,workspaceSnapshot} from './workspace-cloud.js';
import {readDraft,writeDraft,forgetDraft} from "./tab-drafts.js";
import {mountPromotion} from './promotions.js';
import {offer,incoming,enableOffers,redemption,available} from './course-offer.js';
import {pointValue,coursePoints} from './learning-points.js';
import {enableSharing,shareButton} from './share-link.js';
import {authPath,currentPage} from './auth-route.js';
import {courses, owns, money, orders, suspended, belowMinimum, replaceableOrder} from './commerce.js';
import {hydrate,getSession,readLocal} from './contributor-state.js';
import {sponsorable,sponsorshipState,latestSponsorship} from './sponsorship.js';
import {observePrices} from './price-exposure.js';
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
function sponsorPanel() {
  if(user?.role!=='contributor' || !sponsorable(course))return '';
  const state=sponsorshipState(latestSponsorship(readLocal('sponsorships',[]),user.email,id),
    {orders:orders().filter(o=>o.email===user.email)});
  const list=course.listPrice??course.price;
  const when=time=>new Date(time).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
  if(state.status==='none')return '<div class="learn-offer sponsor-offer" data-sponsorship><strong>Can’t afford '+money(list)+'?</strong>'+
    '<span>Request a sponsorship to pay a lower price. Your offer lasts 24 hours, and you can request one sponsorship per course every 30 days.</span>'+
    '<button type="button" data-sponsor-request>Request sponsorship</button><small aria-live="polite"></small></div>';
  if(state.status==='expired')return '<div class="learn-offer sponsor-offer"><strong>Sponsorship offer expired</strong>'+
    '<span>Your offer ended on '+when(state.record.expires)+'. You can request a new sponsorship from '+when(state.retry)+'.</span></div>';
  if(state.status!=='offered' && state.status!=='accepted')return '';
  const r=state.record;
  const body=r.arm==='choose'?'<span>Choose what you can afford instead of '+money(list)+'.</span><form data-sponsor-accept><fieldset><legend>Your price</legend>'+
      r.options.map(n=>'<label><input type="radio" name="amount" value="'+n+'" required'+(r.amount===n?' checked':'')+'> '+money(n)+'</label>').join('')+
      '</fieldset><button>'+(r.amount?'Change amount':'Use this amount')+'</button></form>':
    r.arm==='name'?'<span>Enter what you can afford instead of '+money(list)+'.</span><form data-sponsor-accept><label>Amount in UGX'+
      '<input type="number" name="amount" min="1" step="1" inputmode="numeric" required value="'+(r.amount??'')+'"></label>'+
      '<button>'+(r.amount?'Update amount':'Use this amount')+'</button></form>':
    '<span>You qualify for a 50% sponsorship. Pay '+money(r.offer)+' instead of '+money(list)+'.</span>'+
      (r.amount?'<span>Sponsorship redeemed. Your price below is updated.</span>':
        '<form data-sponsor-accept><input type="hidden" name="amount" value="'+r.offer+'"><button>Redeem 50% sponsorship</button></form>');
  return '<div class="learn-offer sponsor-offer" data-sponsorship><strong>Sponsorship offer</strong>'+body+
    '<span class="sponsor-timer" data-sponsor-expires="'+esc(r.expires)+'"></span><small aria-live="polite"></small></div>';
}
function bindSponsorship() {
  const box=root.querySelector('[data-sponsorship]');
  if(!box)return;
  const status=box.querySelector('small[aria-live]');
  const timer=box.querySelector('[data-sponsor-expires]');
  if(timer){
    const end=Date.parse(timer.dataset.sponsorExpires);
    const tick=()=>{
      const left=end-Date.now();
      if(left<=0){clearInterval(clock);location.reload();return;}
      const hours=Math.floor(left/3600e3),minutes=Math.floor(left%3600e3/60e3);
      timer.textContent='Offer expires in '+(hours?hours+' h ':'')+minutes+' min';
    };
    const clock=setInterval(tick,30e3);
    tick();
  }
  box.querySelector('[data-sponsor-request]')?.addEventListener('click',async event=>{
    event.target.disabled=true;
    status.textContent='Preparing your offer…';
    try{await api('sponsorship-request',{id});location.reload();}
    catch(error){status.textContent=error.message;event.target.disabled=false;}
  });
  box.querySelector('[data-sponsor-accept]')?.addEventListener('submit',async event=>{
    event.preventDefault();
    const button=event.target.querySelector('button');
    button.disabled=true;
    try{
      await api('sponsorship-accept',{id,amount:Number(new FormData(event.target).get('amount'))});
      forgetDraft(['checkout',user?.email,id]);
      location.reload();
    }catch(error){status.textContent=error.message;button.disabled=false;}
  });
}
function checkout() {
  const purchased=owns(user?.email,id);
  const unavailable=user?.paused || suspended(user?.email) || !course?.published && !purchased || !course || course.draftOnly;
  if(unavailable) {
    root.innerHTML='<section class="enrol-panel"><a href="/academy">← All courses</a><h1>Course unavailable</h1><p>'+ (suspended(user?.email)?'Your contributor account is paused.':'This course is currently closed to enrolment.')+'</p></section>';
    return;
  }
  const pending=orders().find(o=>o.email===user?.email && o.course===id && o.status==='pending');
  const replace=replaceableOrder(pending)?pending.id:undefined;
  if(pending&&!replace){
    root.innerHTML='<section class="enrol-panel"><a href="/academy">← All courses</a><h1>'+esc(course.title)+'</h1><p>Awaiting payment confirmation · '+money(pending.amount)+
      (pending.points?' · '+pending.points+' points reserved':'')+'</p>'+paymentPanel(pending,view.mobileMoney)+'<a href="/workspace/purchases">View order</a>'+offer(course)+'</section>';
    checkoutPayment(root,pending);
    return;
  }
  if(course.experiment)api('price-view',{id,price:course.listPrice??course.price})
    .catch(()=>console.warn('Checkout view could not be recorded.'));
  const summary=course.summary??'';
  let currentQuote={amount:course.price,code:''};
  root.innerHTML='<section class="enrol-panel"><a href="/academy">← All courses</a><div class="academy-cover"><span>Vetella Academy</span></div><p class="eyebrow">'+esc(course.category)+'</p>'+
    '<h1>'+esc(course.title)+'</h1><p>'+esc(summary)+'</p><dl class="enrol-facts"><div><dt>Lessons</dt><dd>'+course.lessons+'</dd></div>'+
    '<div><dt>Video sessions</dt><dd>'+course.videos+'</dd></div><div><dt>Study time</dt><dd>'+course.minutes+' min</dd></div></dl>'+
    '<div class="enrol-price"><span>'+(course.unassigned?'Sign in for your price':course.sponsorship?'Sponsored price · one-time access':course.experiment?'Your price · one-time access':'One-time course access')+'</span><strong>'+(course.unassigned?course.testRange:money(course.price)+(course.sponsorship?' <s>'+money(course.listPrice)+'</s>':''))+'</strong></div>'+
    (course.experiment?'<p>We’re testing different course prices. Your price is linked to your account and may differ from another learner’s.</p>':'')+
    sponsorPanel()+
    '<p>Practise with a hands-on assignment. Complete the lessons and pass the assessments to earn a shareable certificate.</p>'+
    incoming(course,invite)+offer(course)+
    (user?.role==='contributor'?redemption(course.price)+(course.sponsorship?'':'<details class="discount-entry"><summary>Have a discount code?</summary><form data-discount><label>Discount code<input name="code" maxlength="24"></label><button class="button outline">Apply code</button></form></details>')+'<p data-total></p><div data-payment><form>'+phoneField+'<button type="submit" class="button primary" data-buy>Pay with Mobile Money</button></form></div>':
      (user?.role==='client'?'<p>Course purchases use a contributor account.</p><a class="button primary" href="'+signInUrl+'">Switch workspace account</a>':'<a class="button primary" href="'+signInUrl+'">Sign in to enrol</a>'))+
    '<p class="enrol-note">We confirm payment before opening paid course access.</p><p data-purchase-status role="status"></p>'+
    (course.published?shareButton('course',course.title,coursePath(id)):'')+'</section>';
  const points=root.querySelector('[data-use-points]'), buy=root.querySelector('[data-buy]');
  bindSponsorship();
  function update(){
    const n=Number(points?.value||0);
    const credit=Math.min(currentQuote.amount,n*pointValue);
    const due=currentQuote.amount-credit;
    const blocked=belowMinimum(due)||!!due&&!view.mobileMoney;
    const phone=buy.form.elements.phone;
    phone.disabled=!due||blocked;
    phone.closest('label').hidden=phone.disabled;
    buy.disabled=blocked||!!points&&!points.checkValidity();
    const note=root.querySelector('.enrol-note');
    note.textContent=!due?'Access opens immediately. No cash payment is needed.':
      belowMinimum(due)?'Mobile Money requires at least UGX 500. Adjust your points or discount, or cover the full price with points.':
      !view.mobileMoney?'Mobile Money is unavailable. Try again later.':
      'Approve the ioTec prompt on your phone. Your course opens automatically after payment.';
    root.querySelector('[data-total]').textContent=(currentQuote.code?currentQuote.code+' · Saved '+money(currentQuote.saving)+' · ':'')+
      (credit?'Credit '+money(credit)+' · ':'')+'Due '+money(currentQuote.amount-credit);
    buy.textContent=currentQuote.amount===credit?'Unlock course · '+n+' pts':'Pay '+money(due)+' with Mobile Money';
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
  buy?.form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(buy.disabled)return;
    const input=buy.form.elements.phone;
    const phone=input.value.replace(/[ ()-]/g,'');
    const status=root.querySelector('[data-purchase-status]');
    if(!input.disabled&&!/^(?:0|\+?256)7\d{8}$/.test(phone)){
      status.textContent='Enter a Ugandan Mobile Money number, for example 0771234567.';
      input.focus();
      return;
    }
    const n=Number(points?.value||0);
    const amount=Math.max(0,currentQuote.amount-n*pointValue);
    const panel=buy.closest('.enrol-panel');
    buy.disabled=true;
    panel.inert=true;
    status.textContent=amount?'Preparing payment…':'Opening course…';
    try{
      const receipt=await api('order',{id,replace,placement:params.get('placement'),points:n,amount,code:currentQuote.code,
        invite:root.querySelector('[data-accept-course]')?.checked?invite:undefined});
      forgetDraft(key);
      if(receipt.status==='paid'){location.reload();return;}
      if(receipt.amount!==amount||receipt.currency!=='UGX'||receipt.status!=='pending')
        throw Error('Your order changed. Refresh to review the total before paying.');
      const box=root.querySelector('[data-payment]');
      box.outerHTML=paymentPanel(receipt,view.mobileMoney);
      for(const el of panel.querySelectorAll('[data-discount],.discount-entry,[data-use-points],[data-use-max],[data-accept-course],.enrol-note'))el.hidden=true;
      status.textContent='';
      checkoutPayment(root,receipt,phone);
    }catch(error){buy.disabled=false;status.textContent=error.message;}
    finally{panel.inert=false;}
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
    label.className='academy-price';label.textContent=owns(user?.email,item.id)?'Purchased':item.unassigned||admin&&item.testRange?item.testRange:item.legacyAccess?'Enrolled':item.price?money(item.price):'Free';
    if(item.experiment&&!owns(user?.email,item.id))label.dataset.priceCourse=item.id;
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
    observePrices(document.querySelector('[data-academy-catalog]')??document.body,'catalogue');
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
        banner.innerHTML='<strong>Draft preview</strong> <a href="/workspace/courses/editor?course='+encodeURIComponent(id)+'">Back to editor</a>';
        shell.prepend(banner);
      }
    }
  }
  await import('./academy.js');
  if(location.hash && root){
    let anchor=location.hash.slice(1);
    try{anchor=decodeURIComponent(anchor);}catch{}
    document.getElementById(anchor)?.scrollIntoView();
  }
}
await start();
}
openAcademy().catch(unavailable);
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
window.addEventListener('storage',e=>{
  if(['vetella-curriculum-v1','vetella-course-settings','vetella-course-orders','vetella-paused-users'].includes(e.key)) location.reload();
});
