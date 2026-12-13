import {bindDraft,clearFormDraft,readDraft,writeDraft} from "./tab-drafts.js";
import {mountPromotion} from './promotions.js';
import {assessmentSpecs,assessmentProgress,requiredQuestionCount,hasPassingScore,passedAssessments,mergeAssessmentScores} from './course-assessments.mjs';
import {mountBoxLab} from './box-lab.mjs';
import {mediaLink,parseVideo,validCaptions} from './media-sources.mjs';
import {catalogIndex,revisions,metaFor} from './curriculum.js';
import {alignedProgress,learningPath,mergeCourseEdit} from './course-progress.js';
const catalogue=catalogIndex();
const preview=document.querySelector('[data-draft-preview]')?.dataset.draftPreview;
if(preview && revisions()[preview]?.draft) catalogue[preview]=metaFor(revisions()[preview].draft);

import {api} from './workspace-cloud.js';
import { getSession, progressKey,readLocal } from './contributor-state.js';

const storageKey = progressKey();
const signed=getSession()?.role==='contributor' && !preview;
const guestRecords=()=>{try{return JSON.parse(localStorage.getItem('vetella-academy-progress-v1'))??{};}catch{return {};}};
const initial=signed?readLocal(storageKey,{}):guestRecords();
const normalize = raw => {
  const clean = {};
  for (const [id,meta] of Object.entries(catalogue)) {
    const item = raw?.[id];
    if (!item || typeof item !== 'object') continue;
    clean[id]=alignedProgress(item,meta);
  }
  return clean;
};
const blank = () => ({lessons:[],work:'',reviewed:false,score:null});
let records = {};
records=normalize(initial);
function saveGuest(){
  localStorage.setItem('vetella-academy-progress-v1',JSON.stringify({...guestRecords(),...records}));
}
function passed(item,meta) {
  return passedAssessments(item,meta);
}
function complete(item,meta) {
  return item.lessons.length === meta.lessons && item.reviewed && passed(item,meta);
}
function download(name,content,type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content],{type}));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const catalogView = document.querySelector('[data-academy-catalog]');
if (catalogView) {
  const summary = document.querySelector('#academy-summary');
  const status = document.querySelector('#academy-transfer-status');
  const cards = [...catalogView.querySelectorAll('[data-course-card]')];
  function updateCards() {
    let done = 0;
    let started = 0;
    for (const card of cards) {
      const id = card.dataset.courseCard;
      const item = records[id];
      const meta = catalogue[id];
      const state = card.querySelector('.course-state');
      if (item && complete(item,meta)) {
        done++;
        state.textContent = 'Completed';
      } else if (item && (item.lessons.length || item.work || Object.keys(item.quizResults??{}).length)) {
        started++;
        state.textContent = item.lessons.length + ' of ' + meta.lessons + ' lessons complete';
      } else state.textContent = 'Ready to start';
    }
    summary.textContent = done + ' courses completed · ' + started + ' in progress';
  }
  const filters = catalogView.querySelectorAll('[data-academy-filter]');
  const search = document.querySelector('#academy-search');
  const access = document.querySelector('#academy-access');
  const clear = document.querySelector('#academy-clear-filters');
  const filterKey=['academy-filters',getSession()?.email||'guest'];
  const filtersSaved=readDraft(filterKey);
  let category = filtersSaved?.category||'All';
  if(filtersSaved){search.value=filtersSaved.term;access.value=filtersSaved.access;}
  function filterCourses() {
    writeDraft(filterKey,{term:search.value,access:access.value,category});
    const term=search.value.trim().toLowerCase();
    let total=0;
    for(const card of cards) {
      const meta=catalogue[card.dataset.courseCard];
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
  filterCourses();
  document.querySelector('#academy-export').addEventListener('click',()=>{
    download('vetella-academy-progress.json',JSON.stringify({version:1,records},null,2),'application/json');
    status.textContent='Progress backup prepared.';
  });
  document.querySelector('#academy-import').addEventListener('change', async event=>{
    const file = event.target.files[0];
    if (!file) return;
    try {
      if (file.size > 250000) throw new Error();
      const incoming = JSON.parse(await file.text());
      if (incoming?.version !== 1 || !incoming.records || Array.isArray(incoming.records) || typeof incoming.records !== 'object') throw new Error();
      const imported = normalize(incoming.records);
      records=normalize(signed?records:guestRecords());
      for (const [id,item] of Object.entries(imported)) {
        const existing = records[id] ?? blank();
        const workFromExisting = existing.work.length >= 40;
        const grades=mergeAssessmentScores(existing,item,catalogue[id]);
        records[id] = {
          ...item,
          lessons:[...new Set([...existing.lessons,...item.lessons])],
          work:workFromExisting ? existing.work : item.work,
          reviewed:workFromExisting ? existing.reviewed || (existing.work === item.work && item.reviewed) : item.reviewed,
          ...grades
        };
      }
      if(signed){
        for(const id of Object.keys(imported))records[id]=await api('progress',{id,base:alignedProgress({},catalogue[id]),edit:records[id]});
      }else saveGuest();
      updateCards();
      status.textContent='Progress imported. Existing practical drafts were preserved.';
    } catch(error) {
      status.textContent='Import stopped. '+error.message;
    } finally { event.target.value=''; }
  });
  updateCards();
}

const courseView = document.querySelector('[data-academy-course]');
if (courseView) {
  const id = courseView.dataset.academyCourse;
  const meta = catalogue[id];
  const item = alignedProgress(preview?null:records[id],meta);
  let baseline=structuredClone(item);
  const meter = document.querySelector('#academy-progress');
  const progressLabel = document.querySelector('#academy-progress-label');
  const resume = document.querySelector('#academy-resume');
  const markButtons = [...document.querySelectorAll('.mark-lesson')];
  const practical = document.querySelector('#academy-capstone');
  const work = document.querySelector('#academy-work');
  const review = document.querySelector('#academy-self-review');
  const rubric = document.querySelector('#academy-rubric');
  const workDownload = document.querySelector('#academy-work-download');
  const quizForms=[...document.querySelectorAll('[data-quiz-form]')];
  const completion = document.querySelector('#academy-completion');
  const record = document.querySelector('#academy-record');
  const certificateStatus=document.querySelector('#academy-certificate-status');
  const evidence = document.querySelector('#academy-evidence');
  const status = document.createElement('p');
  status.setAttribute('role','status');
  practical.append(status);

  function render() {
    const assessmentPassed = passed(item,meta);
    const done = complete(item,meta);
    const specs=assessmentSpecs(meta);
    for(const badge of courseView.querySelectorAll('[data-quiz-state]')) {
      const id=badge.dataset.quizState, result=item.quizResults[id], group=specs.find(g=>g.id===id);
      badge.textContent=result?(hasPassingScore(result,group)?'Passed':'Retry available')+' · '+result.score+'/'+group.count:'';
    }
    const path=learningPath(item,meta);
    for(const link of courseView.querySelectorAll('.outline-checkpoint')) {
      const group=specs.find(g=>g.id===link.hash.slice('#quiz-'.length));
      link.toggleAttribute('data-done',Boolean(group && hasPassingScore(item.quizResults[group.id],group)));
    }
    const percent=Math.round(100*path.done/path.max);
    courseView.querySelectorAll('[data-step-progress]').forEach(bar=>{bar.max=path.max;bar.value=path.done});
    courseView.querySelectorAll('[data-step-percent]').forEach(label=>label.textContent=percent+'%');
    const next=courseView.querySelector('[data-next-step]');
    if(next){
      next.href='#'+path.next;
      next.querySelector('span').textContent=path.label;
    }
    courseView.style.setProperty('--reader-progress',percent+'%');
    meter.max=path.max;
    meter.value=path.done;
    progressLabel.textContent=path.done+' of '+path.max+' steps complete';
    resume.href='#'+path.next;
    resume.textContent=path.label;
    resume.hidden=path.done===0 && !Object.keys(item.quizResults).length;
    for (const button of markButtons) {
      const index = Number(button.dataset.lesson);
      const checked = item.lessons.includes(index);
      button.setAttribute('aria-pressed',String(checked));
      button.textContent = checked ? 'Completed · Undo' : 'Mark lesson complete';
      document.querySelectorAll('.course-steps a[href="#lesson-'+(index+1)+'"]').forEach(link=>link.toggleAttribute('data-done',checked));
    }
    document.querySelectorAll('.course-steps a[href="#capstone"]').forEach(link=>link.toggleAttribute('data-done',item.reviewed));
    document.querySelectorAll('.course-steps a[href="#assessment"]').forEach(link=>link.toggleAttribute('data-done',assessmentPassed));
    courseView.querySelectorAll('.course-steps a[href="#completion"]').forEach(link=>link.toggleAttribute('data-done',done));
    courseView.querySelectorAll('.step-done').forEach(check=>{check.hidden=!check.parentElement.hasAttribute('data-done')});
    rubric.hidden = workDownload.hidden = item.work.length < 40;
    review.checked = item.reviewed;
    completion.textContent = done ? 'Course complete. Your self-paced completion record is ready.'
      : 'Complete all lessons, save and self-review the practical, and pass all required assessments to unlock your record.';
    if(signed){
      completion.textContent=done?'Course complete. Your certificate is available in your workspace.':completion.textContent;
      record.textContent='Get certificate';
    }
    record.hidden = !done || Boolean(preview);
    const existing=document.querySelector('[data-next-pick]');
    if(!done)existing?.remove();
    if(done&&!preview&&!existing){
      const slot=document.createElement('div');
      slot.dataset.nextPick='';
      (certificateStatus||record).after(slot);
      mountPromotion(slot,'completion',id);
    }
    if (evidence) evidence.hidden = !done;
  }
  async function commit(){
    courseView.inert=true;
    try{
      if(!preview){
        const merged=signed?await api('progress',{id,base:baseline,edit:item}):mergeCourseEdit(baseline,item,guestRecords()[id],meta);
        Object.assign(item,merged);records[id]=merged;
        if(!signed)saveGuest();
        baseline=structuredClone(merged);
      }
      render();return true;
    }catch(error){Object.assign(item,structuredClone(baseline));status.textContent=error.message;render();return false;}
    finally{courseView.inert=false;}
  }
  work.value = item.work;
  const owner=getSession()?.email||'guest';
  if(!preview)bindDraft(practical,['practical',owner,id,meta.practicalVersion??0]);
  markButtons.forEach(button=>button.addEventListener('click',()=>{
    const index = Number(button.dataset.lesson);
    item.lessons = item.lessons.includes(index) ? item.lessons.filter(n=>n!==index) : [...item.lessons,index];
    commit();
  }));
  practical.addEventListener('submit',async event=>{
    event.preventDefault();
    const value = work.value.trim();
    if (value.length < 40) {
      status.textContent='Write at least 40 characters of your own work.';
      return;
    }
    if (item.work !== value) item.reviewed = false;
    item.work = value;
    work.value = value;
    if(!await commit())return;
    clearFormDraft(practical);
    status.textContent='Practical saved. Compare your submission with the self-review guide.';
  });
  review.addEventListener('change',()=>{
    if (work.value.trim() !== item.work) {
      status.textContent='Save your revised practical before marking it reviewed.';
      review.checked = item.reviewed;
      return;
    }
    item.reviewed = review.checked;
    commit();
  });
  workDownload.addEventListener('click',()=>download(id+'-practical.txt',item.work));
  for(const assessment of quizForms) {
    const group=assessmentSpecs(meta).find(g=>g.id===assessment.dataset.quizForm);
    if(!preview)bindDraft(assessment,['assessment',owner,id,group.id,group.version??0]);
    const scoreLabel=assessment.querySelector('[data-quiz-score]');
    const savedLabel=()=>item.quizResults[group.id]?'Best saved score: '+item.quizResults[group.id].score+'/'+group.count+'.':'';
    scoreLabel.textContent=savedLabel();
    assessment.addEventListener('reset',()=>{
      for (const q of assessment.querySelectorAll('fieldset')) {
        delete q.dataset.result;
        q.querySelector('.quiz-feedback').hidden=true;
      }
      scoreLabel.textContent = savedLabel();
    });
    assessment.addEventListener('submit',async event=>{
      event.preventDefault();courseView.inert=true;
      try{
        const fields=[...assessment.querySelectorAll('[data-question]')],data=new FormData(assessment);
        const answers=fields.map(q=>Number(data.get('q'+q.dataset.question)));
        let result;
        if(preview){
          const matches=fields.map((q,n)=>Number(q.dataset.answer)===answers[n]);
          result={matches,score:matches.filter(Boolean).length,explanations:fields.map(q=>q.querySelector('.quiz-feedback').textContent)};
        }else result=await api('quiz',{id,group:group.id,answers});
        fields.forEach((q,n)=>{q.dataset.result=result.matches[n]?'correct':'incorrect';const f=q.querySelector('.quiz-feedback');f.hidden=false;f.textContent=(result.matches[n]?'Correct. ':'Review this answer. ')+result.explanations[n];});
        if(signed)Object.assign(item,result.record);
        else {item.quizResults[group.id]={score:Math.max(result.score,item.quizResults[group.id]?.score??0),version:group.version};Object.assign(item,assessmentProgress(item,meta));}
        records[id]=item;if(!signed&&!preview)saveGuest();baseline=structuredClone(item);render();
        clearFormDraft(assessment);
        scoreLabel.textContent='This attempt: '+result.score+'/'+group.count+'. '+savedLabel();scoreLabel.focus();
      }catch(error){scoreLabel.textContent=error.message;}finally{courseView.inert=false;}
    });
  }
  evidence?.addEventListener('click',()=>{
    if (!complete(item,meta)) return;
    const brief = practical.closest('section');
    const packet = {course:id, title:meta.title, createdAt:new Date().toISOString(), practice:{completedLessons:item.lessons.length,bestScore:item.score,outOf:requiredQuestionCount(meta),selfReviewed:item.reviewed}, scenario:brief.querySelector('p').textContent, submission:item.work, reviewStatus:'Unverified learner evidence. Requires independently assessed fresh task.'};
    download(id+'-review-packet.json',JSON.stringify(packet,null,2),'application/json');
  });
  record.addEventListener('click',async()=>{
    if (!complete(item,meta)) return;
    if(signed){
      record.disabled=true;
      certificateStatus.textContent='';
      try{
        const result=await api('course-certificate',{id});
        location.assign('/workspace/certificates?'+new URLSearchParams({item:result.id}));
      }catch(error){certificateStatus.textContent=error.message;record.disabled=false;}
      return;
    }
    download(id+'-completion-record.txt',[
      'VETELLA ACADEMY · SELF-PACED COMPLETION RECORD',
      meta.title,
      'Record downloaded: ' + new Date().toISOString().slice(0,10),
      'Lessons completed: ' + meta.lessons,
      'Practical: submitted and self-reviewed',
      'Best assessment score: ' + item.score + '/' + requiredQuestionCount(meta),
      '',
      'This record reflects self-paced course completion. Specialty credentials require a separate reviewer assessment.'
    ].join('\n'));
  });
  render();
}

const videoPlayer = document.querySelector('[data-course-player]');
if (videoPlayer) {
  const screen = videoPlayer.querySelector('.media-screen');
  const choices = [...videoPlayer.querySelectorAll('[data-video-id]')];
  const title = videoPlayer.querySelector('[data-now-title]');
  const fullscreen = videoPlayer.querySelector('[data-video-fullscreen]');
  const exitFullscreen = screen.querySelector('[data-video-exit]');
  const surface = screen.querySelector('.media-surface');
  const canFullscreen = document.fullscreenEnabled && typeof screen.requestFullscreen === 'function';
  let landscapeLocked = false;

  fullscreen.addEventListener('click', async () => {
    try {
      await screen.requestFullscreen();
    } catch {
      fullscreen.textContent = 'Retry fullscreen';
      return;
    }

    if (matchMedia('(pointer: coarse)').matches && window.screen.orientation?.lock) {
      try {
        await window.screen.orientation.lock('landscape');
        landscapeLocked = document.fullscreenElement === screen;
        if (!landscapeLocked) window.screen.orientation.unlock();
      } catch {
        // Fullscreen remains usable with the device's current orientation.
      }
    }
  });
  exitFullscreen.addEventListener('click', () => document.exitFullscreen());
  document.addEventListener('fullscreenchange', () => {
    const expanded = document.fullscreenElement === screen;
    if (!expanded && landscapeLocked) {
      window.screen.orientation.unlock();
      landscapeLocked = false;
    }
    if (!exitFullscreen.hidden && !expanded) fullscreen.focus({preventScroll: true});
    exitFullscreen.hidden = !expanded;
  });
  videoPlayer.querySelector('[data-video-start]').addEventListener('click',()=>play(0));
  const counter = videoPlayer.querySelector('[data-video-count]');
  const original = videoPlayer.querySelector('[data-original-video]');
  const steps = [...videoPlayer.querySelectorAll('[data-video-step]')];
  let active = -1;
  function play(index) {
    if (index < 0 || index >= choices.length || active === index) return;
    active = index;
    const button = choices[index];
    const {videoId,playlist,vimeo,hash,file,captions,videoTitle} = button.dataset;
    choices.forEach((choice,i)=>choice.setAttribute('aria-pressed',String(i === index)));
    steps.forEach(step=>step.disabled = index+Number(step.dataset.videoStep)<0 || index+Number(step.dataset.videoStep)>=choices.length);
    title.textContent = videoTitle;
    fullscreen.hidden = !canFullscreen;
    counter.textContent = 'Session ' + (index+1) + ' of ' + choices.length;
    const originalUrl=mediaLink({id:videoId,playlist,vimeo,hash,file});
    if(!parseVideo(originalUrl))return;
    original.href=originalUrl;
    original.hidden=false;
    if(file){
      const video=document.createElement('video');
      video.controls=true;video.playsInline=true;video.preload='metadata';video.autoplay=true;
      video.setAttribute('aria-label',videoTitle);
      if(captions && validCaptions(captions)){
        video.crossOrigin='anonymous';
        const track=document.createElement('track');
        track.kind='captions';track.label='English';track.srclang='en';track.src=captions;video.append(track);
      }
      video.src=file;
      video.addEventListener('error',()=>{counter.textContent='This file could not play here. Open the publisher video or choose another session.';});
      surface.replaceChildren(video);screen.scrollIntoView({block:'nearest'});return;
    }
    const frame = document.createElement('iframe');
    frame.title = videoTitle;
    frame.allow = canFullscreen
      ? 'autoplay; encrypted-media'
      : 'autoplay; encrypted-media; fullscreen';
    frame.allowFullscreen = !canFullscreen;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    const options = new URLSearchParams({autoplay:'1',playsinline:'1',rel:'0',fs:canFullscreen ? '0' : '1'});
    if (playlist) {
      options.set('listType','playlist');
      options.set('list',playlist);
    }
    frame.src = 'https://www.youtube-nocookie.com/embed/' + (playlist ? 'videoseries' : videoId) + '?' + options;
    if(vimeo){
      const url=new URL('https://player.vimeo.com/video/'+vimeo);
      url.searchParams.set('autoplay','1');
      if(hash)url.searchParams.set('h',hash);
      frame.src=url.href;
    }
    surface.replaceChildren(frame);
    screen.scrollIntoView({block:'nearest'});
  }
  choices.forEach((button,index)=>button.addEventListener('click',()=>play(index)));
  steps.forEach(step=>step.addEventListener('click',()=>play(active+Number(step.dataset.videoStep))));
}

const reader = document.querySelector('.academy-reader');
if (reader) {
  const notes = reader.querySelector('.reader-notes');
  const original = reader.querySelector('[data-reader-original]');
  const title = reader.querySelector('#reader-title');
  const modes=reader.querySelector('.reader-switch');
  let trigger;
  function renderReading(source=false){
    const url=trigger.dataset.source;
    if(!source){
      const template=document.getElementById('reader-notes-'+trigger.dataset.reader);
      notes.replaceChildren(template.content.cloneNode(true));
    } else if(url==='/assets/materials/box-review.pdf'){
      const image=document.createElement('img');
      image.src='/assets/materials/box-review.webp';image.alt='Bounding-box review guide. The study notes provide the text and worked coordinates.';
      image.className='reader-page';notes.replaceChildren(image);
    } else {
      const local=url.startsWith('/resources/'),frame=document.createElement('iframe');
      frame.title=trigger.dataset.resourceTitle;
      frame.sandbox=local?'allow-same-origin':'allow-scripts allow-same-origin';
      frame.referrerPolicy='strict-origin-when-cross-origin';
      frame.src=local?url+'?reader=1':url;
      const help=document.createElement('p');help.textContent='If the source cannot display in this browser, use the study notes or open the publisher link.';
      notes.replaceChildren(help,frame);
    }
    for(const b of modes.querySelectorAll('button'))b.setAttribute('aria-pressed',String((b.dataset.view==='source')===source));
    notes.scrollTop=0;
  }
  modes.addEventListener('click',event=>{
    const button=event.target.closest('[data-view]');
    if(button&&!modes.hidden)renderReading(button.dataset.view==='source');
  });
  document.querySelectorAll('[data-reader]').forEach(button => button.addEventListener('click', () => {
    trigger = button;
    const url=button.dataset.source;
    title.textContent=button.dataset.resourceTitle;
    const localDoc=url==='/assets/materials/box-review.pdf' || url.startsWith('/resources/');
    modes.hidden=!(localDoc || button.dataset.embed==='yes' && /^https:\/\//.test(url) && new URL(url).origin!==location.origin);
    original.href=url;
    original.textContent=url.startsWith('/')?'Open original in a new tab':'Open publisher in a new tab';
    renderReading();reader.showModal();
  }));
  reader.querySelector('[data-reader-close]').addEventListener('click', () => reader.close());
  let pressedBackdrop = false;
  reader.addEventListener('pointerdown', event => {
    pressedBackdrop = event.target === reader;
  });
  reader.addEventListener('click', event => {
    if (pressedBackdrop && event.target === reader) reader.close();
    pressedBackdrop = false;
  });
  reader.addEventListener('close', () => {notes.replaceChildren();trigger?.focus({preventScroll: true});});
}

const drawer=document.querySelector('#course-drawer');
if(drawer){
  const anchors=[...document.querySelectorAll('.course-steps a[href^="#"]')];
  const sections=[...new Set(anchors.map(a=>document.getElementById(a.hash.slice(1))).filter(Boolean))];
  let pending=false;
  function highlight(){
    pending=false;
    const current=sections.filter(s=>s.getBoundingClientRect().top<=Math.min(190,innerHeight*.32)).at(-1)??sections[0];
    for(const a of anchors){
      if(a.hash==='#'+current?.id)a.setAttribute('aria-current','location');
      else a.removeAttribute('aria-current');
    }
  }
  highlight();
  window.addEventListener('scroll',()=>{if(!pending){pending=true;requestAnimationFrame(highlight)}},{passive:true});
  document.querySelectorAll('[data-open-outline]').forEach(button=>button.addEventListener('click',()=>{
    highlight();
    drawer.showModal();
    const nav=drawer.querySelector('nav'),current=nav.querySelector('[aria-current]');
    nav.scrollTop=current&&current.offsetTop+current.offsetHeight>nav.clientHeight?current.offsetTop-nav.clientHeight/2:0;
  }));
  drawer.addEventListener('click',event=>{
    if(event.target===drawer || event.target.closest('a,[data-close-outline]'))drawer.close();
  });
  matchMedia('(min-width:841px)').addEventListener('change',e=>{if(e.matches)drawer.close()});
}

const boxLab=document.querySelector('[data-box-lab]');
if(boxLab)mountBoxLab(boxLab,storageKey+':box-lab',!preview,signed?{saved:readLocal('lab:'+getSession().email,null),save:value=>api('lab',value)}:null);
