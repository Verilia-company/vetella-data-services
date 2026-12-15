import {trackPublicNavigation} from './workspace-navigation.js';
import {bindDraft} from "./tab-drafts.js";
import './theme.js';
import {bindSupport} from './support.js';
bindSupport(document.querySelector('[data-support]'),async (action,input)=>{
  const {api}=await import('./workspace-cloud.js');
  return api(action,input);
});

trackPublicNavigation();

const filters = document.querySelectorAll('.catalog-controls [data-filter]');
filters.forEach(button => button.addEventListener('click', () => {
  filters.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
  const category = button.dataset.filter;
  const cards = document.querySelectorAll('[data-category]');
  let shown = 0;
  cards.forEach(card => {
    card.hidden = category !== 'All' && card.dataset.category !== category;
    if (!card.hidden) shown += 1;
  });
  document.querySelector('.filter-status').textContent = shown + ' services shown';
}));

const form = document.querySelector('#brief-form');
if (form) {
  const service = form.elements.service;
  const requested = new URLSearchParams(location.search).get('service');
  if ([...service.options].some(option => option.value === requested)) service.value = requested;
  bindDraft(form,['contact']);
  const status = form.querySelector('.form-status');
  const text = () => {
    const values = new FormData(form);
    return [
      'Organisation: ' + values.get('organisation').trim(),
      'Work email: ' + values.get('email').trim(),
      'Workstream: ' + (service.value ? service.selectedOptions[0].textContent : 'To discuss'),
      'Target timeline: ' + (values.get('timeline').trim() || 'To discuss'),
      '',
      values.get('scope').trim()
    ].join('\n');
  };
  form.addEventListener('submit',async event=>{
    event.preventDefault();const button=form.querySelector('[type=submit]');button.disabled=true;
    try{const {api}=await import('./workspace-cloud.js');const receipt=await api('enquiry',Object.fromEntries(new FormData(form)));form.reset();status.textContent='Brief received. Reference '+receipt.id.slice(0,8).toUpperCase()+'.';}
    catch(error){status.textContent=error.message;}finally{button.disabled=false;}
  });
  form.querySelector('[data-portal-brief]')?.addEventListener('click',()=>{
    if(!form.reportValidity())return;
    const values=Object.fromEntries(new FormData(form));
    try {
      sessionStorage.setItem('vetella-client-brief-draft',JSON.stringify({...values,email:values.email.trim().toLowerCase(),workstream:service.value?service.selectedOptions[0].textContent:'Other'}));
      location.assign('/workspace/projects?area=client');
    } catch {status.textContent='The workspace could not save this draft. You can download a copy.';}
  });
  form.querySelector('[data-download]').addEventListener('click', () => {
    if (!form.reportValidity()) return;
    const url = URL.createObjectURL(new Blob([text()], {type:'text/plain;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Vetella-project-brief.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = 'Your project brief is ready to download.';
  });
}

const menu = document.querySelector('.services-menu');
if (menu) {
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) menu.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.open) {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  });
}

const guide = document.querySelector('.project-guide');
if (guide) {
  const launcher = guide.querySelector('.guide-launch');
  const panel = guide.querySelector('.guide-panel');
  const close = guide.querySelector('.guide-close');
  const answer = guide.querySelector('.guide-answer');
  const responses = {
    collect:['Start by specifying the data type, volume, permitted sources and quality requirements.','/services','Browse collection services'],
    label:['Bring representative samples, boundary cases and your expected labels or evaluation rubric.','/services/annotation','Review annotation capabilities'],
    public:['Our proposed six-week bilingual pilot has milestones, review measures and a downloadable brief.','/partnerships/ict-pilot','Review the ICT pilot'],
    join:['Review the screening process and choose the individual contributor or delivery partner route.','/partner','Explore partnerships']
  };
  function toggle(open) {
    panel.hidden = !open;
    launcher.setAttribute('aria-expanded', String(open));
    (open ? close : launcher).focus();
  }
  launcher.addEventListener('click', () => toggle(panel.hidden));
  close.addEventListener('click', () => toggle(false));
  guide.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) {
      event.stopPropagation();
      toggle(false);
    }
  });
  const choices = guide.querySelectorAll('[data-guide]');
  choices.forEach(choice => choice.addEventListener('click', () => {
    choices.forEach(item => item.setAttribute('aria-pressed', String(item === choice)));
    const [message,url,label] = responses[choice.dataset.guide];
    const text = document.createElement('p');
    text.textContent = message;
    const action = document.createElement('a');
    action.href = url;
    action.textContent = label;
    answer.replaceChildren(text,action);
  }));
}

const navigationToggle=document.querySelector('.menu-toggle');
if(navigationToggle) {
  const navigation=document.getElementById('primary-nav');
  const compact=matchMedia('(max-width:1100px)');
  function closeNavigation() {
    navigationToggle.hidden=!compact.matches;
    navigationToggle.setAttribute('aria-expanded','false');
    navigation.hidden=compact.matches;
  }
  closeNavigation();
  compact.addEventListener('change',closeNavigation);
  navigationToggle.addEventListener('click',()=>{
    const open=navigation.hidden;
    navigation.hidden=!open;
    navigationToggle.setAttribute('aria-expanded',String(open));
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape' && compact.matches && !navigation.hidden){
      closeNavigation();navigationToggle.focus();
    }
  });
  document.addEventListener('click',event=>{
    if(compact.matches && !navigation.hidden && !navigation.contains(event.target) && !navigationToggle.contains(event.target)) closeNavigation();
  });
}

// Fetch recommendations only as the visitor approaches the end of the page.
if(/^\/(?:contributors|services(?:\/[^/]+)?)?$/.test(location.pathname)){
  const main=document.querySelector('main');
  if(main&&'IntersectionObserver' in window){
    const slot=document.createElement('div');
    slot.className='wrap';main.append(slot);
    const watch=new IntersectionObserver(async ([entry])=>{
      if(!entry.isIntersecting)return;
      watch.disconnect();
      try{
        const [{mountPromotion},{refreshWorkspace}]=await Promise.all([import('./promotions.js'),import('./workspace-cloud.js')]);
        await refreshWorkspace();
        mountPromotion(slot,location.pathname==='/'?'home':location.pathname==='/contributors'?'contributors':'services');
      }catch{slot.remove();}
    },{rootMargin:'500px'});
    watch.observe(slot);
  }
}
