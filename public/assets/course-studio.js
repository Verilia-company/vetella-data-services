import {readDraft,writeDraft,forgetDraft} from "./tab-drafts.js";
import {enterStudio} from './studio-access.js';
import {readAcademy,reconnect} from './academy-load.js';
import {saveSharedDocument} from './curriculum.js';
import {courseAssessments} from './course-assessments.mjs';
import {mediaLink} from './media-sources.mjs';
function earlierEdition(id){
  try {return JSON.parse(localStorage.getItem('vetella-curriculum-v1'))?.[id];}catch{return null;}
}
import {esc,coursePath} from './course-view.mjs';
import {categories,emptyLesson,emptyQuestion,loadEditor,newCourse,parseVideo,revisions,validateCourse} from './curriculum.js';

const app=document.querySelector('#course-studio');
const sections=['Overview','Lessons','Media','Assessment','Practical','Publish'];
let section='Overview';
let index=0;
let doc;
let quizId='final';
const selectedQuiz=()=>courseAssessments(doc).find(g=>g.id===quizId)??courseAssessments(doc)[0];
let version=0;
let dirty=false,draftKey,backedUp=false;
function backup(){
  app.querySelector('[data-do="discard"]').hidden=!dirty;
  if(!dirty)return;
  backedUp=writeDraft(draftKey,{version,doc,section,index,quizId});
  app.querySelector('[data-save-state]').textContent=backedUp?'Draft saved in this tab':'Autosave unavailable · Save draft before leaving';
}
let message='';
let pendingRemoval='';

function field(label,path,value,{type='text',lines=0,list=false,max,options}={}) {
  const attr=' data-field="'+path+'"'+(list?' data-lines':'')+' id="field-'+path.replaceAll('.','-')+'"';
  const safe=esc(value??'');
  let control;
  if(options) control='<select'+attr+'>'+options.map(([v,t])=>'<option value="'+esc(v)+'" '+(String(value)===String(v)?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select>';
  else if(lines) control='<textarea'+attr+' rows="'+lines+'" maxlength="'+(max??12000)+'">'+(list?esc(value.join('\n')):safe)+'</textarea>';
  else control='<input'+attr+' type="'+type+'" value="'+safe+'" '+(type==='number'?'min="1" ':'')+'maxlength="'+(max??240)+'">';
  return '<label>'+esc(label)+control+'</label>';
}
const act=(action,label,style='outline')=>'<button type="button" class="button '+style+'" data-do="'+action+'">'+esc(label)+'</button>';
const lines=(label,path,value)=>field(label,path,value,{lines:3,list:true});
const panel=(title,content)=>'<section class="studio-panel"><h2>'+esc(title)+'</h2>'+content+'</section>';
const group=(markup)=>'<div class="editor-actions">'+markup+'</div>';

function overview() {
  const sets=courseAssessments(doc);
  function quizDetails(quiz) {
    const n=doc.lessons.findIndex(l=>l.key===quiz.lessonKey);
    return '<small>'+quiz.questions.length+' questions · '+(quiz.optional?'Optional':'Required')+' · '+(n<0?'Course section':'Lesson '+(n+1))+'</small>';
  }
  function column(title,items,kind,addLabel) {
    return '<section class="outline-column"><h3>'+esc(title)+' <span>'+items.length+'</span></h3><ol>'+items.map((item,i)=>
      '<li><button type="button" data-do="open-'+kind+':'+i+'">'+esc(item.title||'Untitled')+'</button>'+ (kind==='quiz'?quizDetails(item):'')+'</li>').join('')+'</ol>'+
      act('new-'+kind,addLabel)+'</section>';
  }
  return panel('Course outline','<div class="outline-grid">'+column('Lessons',doc.lessons,'lesson','Add lesson')+
    column(doc.media.playlistTitle?.trim()||'Video playlist',doc.media.videos,'video','Add video')+column('Assessments',sets,'quiz','Add assessment')+'</div>')+panel('Course details',
    field('Course title','title',doc.title)+field('Course summary','summary',doc.summary,{lines:3})+
    '<div class="studio-pair">'+field('Category','category',doc.category,{options:categories.map(v=>[v,v])})+
    field('Estimated minutes','minutes',doc.minutes,{type:'number'})+'</div>'+field('Completion pathway','specialty',Boolean(doc.specialty),{options:[['false','Self-paced course'],['true','Reviewer-assessed annotation specialty']]}));
}
function sequence(items,label) {
  return '<div class="studio-sequence"><div class="studio-sequence-list">'+items.map((item,i)=>
    '<button type="button" data-do="select:'+i+'" aria-pressed="'+(index===i)+'">'+(i+1)+'. '+esc(item.title||item.prompt||label)+'</button>').join('')+
    '</div>'+act('add', 'Add '+label)+'</div>';
}
function positionControl(kind, label, count, selected) {
  if (count < 2) return '';
  const choices = Array.from({length:count}, (_, n) =>
    '<option value="'+n+'"'+(n===selected?' selected':'')+'>'+(n+1)+'</option>');
  return '<label>'+label+' position<select data-position="'+kind+'">'+choices.join('')+'</select></label>';
}

// Videos store a one-based lesson number. Use the lesson object to preserve
// each assignment when a move shifts any number of intervening lessons.
function moveSelected(kind, destination) {
  const groups = courseAssessments(doc);
  const items = kind==='assessment' ? groups : kind==='lesson' ? doc.lessons : selectedQuiz().questions;
  const from = kind==='assessment' ? groups.findIndex(g=>g.id===quizId) : index;
  if (!Number.isInteger(destination) || destination<0 || destination>=items.length || from<0 || from===destination) return;
  const previousLessons = kind==='lesson' ? [...doc.lessons] : null;
  items.splice(destination,0,items.splice(from,1)[0]);
  if (previousLessons) {
    const positions = new Map(items.map((lesson,n)=>[lesson,n+1]));
    for (const video of doc.media.videos) video.lesson=positions.get(previousLessons[video.lesson-1])??0;
  }
  if (kind==='assessment') doc.assessmentOrder=groups.map(g=>g.id);
  else index=destination;
  changed();
}
function moveButtons(items,label) {
  const controls=[];
  if(index>0) controls.push(act('up','Move earlier'));
  if(index<items.length-1) controls.push(act('down','Move later'));
  controls.push(act('remove','Remove '+label));
  return positionControl(label,label==='lesson'?'Lesson':'Question',items.length,index)+group(controls.join(''));
}
function lessons() {
  const outline=sequence(doc.lessons,'lesson');
  if(!doc.lessons.length) return panel('Written lessons',outline);
  const l=doc.lessons[index], p='lessons.'+index+'.';
  const content=field('Lesson title',p+'title',l.title)+lines('Learning objectives · one per line',p+'outcomes',l.outcomes)+
    l.sections.map(([name,text],i)=>'<fieldset><legend>Section '+(i+1)+'</legend>'+
      field('Heading',p+'sections.'+i+'.0',name)+field('Lesson text',p+'sections.'+i+'.1',text,{lines:5})+
      (l.sections.length>1?act('remove-section:'+i,'Remove section'):'')+'</fieldset>').join('')+
    act('add-section','Add written section')+field('Practice activity',p+'lab',l.lab,{lines:3})+
    '<details><summary>Worked example and explanation</summary>'+Object.entries({title:'Chapter heading',principle:'Principle',workflow:'Workflow',example:'Worked example',exercise:'Knowledge check',answer:'Worked answer'}).map(([k,label])=>field(label,p+'chapter.'+k,l.chapter[k],{lines:k==='title'?0:3})).join('')+'</details>';
  const linked=courseAssessments(doc).map((g,n)=>g.lessonKey===l.key?act('open-quiz:'+n,g.title||'Untitled assessment'):'').join('');
  const videos=doc.media.videos.flatMap((v,n)=>v.lesson===index+1?[act('open-video:'+n,v.title||'Untitled video')]:[]);
  return panel('Written lessons',outline+content+moveButtons(doc.lessons,'lesson'))+
    panel('Lesson videos',group(videos.join('')+act('lesson-video','Add video to this lesson','primary')))+
    panel('Lesson assessments',group(linked+act('lesson-quiz','Add assessment to this lesson','primary')));
}
function assessments() {
  const groups=courseAssessments(doc),g=selectedQuiz(),position=groups.findIndex(v=>v.id===g.id);
  const root=g.id==='final'?'':'checkpoints.'+doc.checkpoints.findIndex(v=>v.id===g.id)+'.';
  const picker='<div class="studio-sequence"><div class="studio-sequence-list">'+groups.map((v,i)=>'<button type="button" data-do="pick-quiz:'+i+'" aria-pressed="'+(v.id===g.id)+'">'+(i+1)+'. '+esc(v.title||'Untitled assessment')+'</button>').join('')+'</div>'+act('new-quiz','Add assessment')+'</div>';
  const order=group((position>0?act('quiz-up','Move assessment earlier'):'')+(position<groups.length-1?act('quiz-down','Move assessment later'):'')+(g.id!=='final'?act('remove-quiz','Remove assessment'):''));
  const location=g.id==='final'?'assessmentLessonKey':root+'lessonKey';
  const placement=field('Show assessment in',location,g.lessonKey??'',{options:[['','Course assessment section'],...doc.lessons.map((l,i)=>[l.key,'Lesson '+(i+1)+' · '+(l.title||'Untitled lesson')])]});
  const requirement=g.id==='final'?'':field('Completion requirement',root+'optional',Boolean(g.optional),{options:[['false','Required for course completion'],['true','Optional practice']]});
  const head=panel('Assessments',picker+field('Assessment title',g.id==='final'?'assessmentTitle':root+'title',g.title)+placement+requirement+positionControl('assessment','Assessment',groups.length,position)+order);
  const outline=sequence(g.questions,'question');
  if(!g.questions.length) return head+panel('Questions',outline);
  const q=g.questions[index],p=root+'questions.'+index+'.';
  return head+panel('Questions',outline+field('Question',p+'prompt',q.prompt,{lines:2})+
    q.options.map((v,i)=>field('Choice '+(i+1),p+'options.'+i,v)).join('')+
    group(act('add-choice','Add choice')+(q.options.length>2?act('remove-choice','Remove last choice'):''))+
    field('Correct choice',p+'answer',q.answer,{options:q.options.map((_,i)=>[i,'Choice '+(i+1)])})+
    field('Answer explanation',p+'why',q.why,{lines:3})+moveButtons(g.questions,'question'));
}

function media() {
  return panel('Video playlist',field('Playlist title','media.playlistTitle',doc.media.playlistTitle??'Video playlist')+doc.media.videos.map((v,i)=>{
    const p='media.videos.'+i+'.';
    const link=mediaLink(v);
    return '<details><summary>'+String(i+1).padStart(2,'0')+' · '+esc(v.title||'New video')+'</summary>'+field('Video title',p+'title',v.title)+
      field('Publisher',p+'publisher',v.publisher)+field('Video, playlist or direct media URL',p+'link',v.link??link)+'<small>Use a YouTube video or playlist, Vimeo video, MP4 or WebM file.</small>'+
      field('English captions for direct video (optional VTT URL)',p+'captions',v.captions??'')+
      field('Lesson',p+'lesson',v.lesson,{options:[[0,'Choose a lesson'],...doc.lessons.map((l,n)=>[n+1,(n+1)+'. '+l.title])]})+
      field('Learning focus',p+'focus',v.focus,{lines:2})+ (doc.media.videos.length>1?
        '<label>Playlist position<select data-video-position="'+i+'">'+doc.media.videos.map((_,n)=>'<option value="'+n+'" '+(n===i?'selected':'')+'>'+String(n+1)+'</option>').join('')+'</select></label>':'')+group((i?act('video-up:'+i,'Move earlier'):'')+(i<doc.media.videos.length-1?act('video-down:'+i,'Move later'):'')+act('remove-video:'+i,'Remove video'))+'</details>';
  }).join('')+act('add-video','Add video or playlist'))+
  panel('Course reader',doc.media.readings.map((r,i)=>{
    const p='media.readings.'+i+'.';
    return '<details><summary>'+esc(r.title||'New reading')+'</summary>'+field('Resource title',p+'title',r.title)+
      field('Resource URL',p+'url',r.url)+field('Resource type',p+'type',r.type)+field('Original in reader',p+'embed',r.embed??'no',{options:[['no','Study notes and publisher link'],['yes','Publisher permits embedding']]})+field('Reading focus',p+'focus',r.focus,{lines:2})+
      lines('Study notes · one point per line',p+'notes',r.notes)+act('remove-reading:'+i,'Remove reading')+'</details>';
  }).join('')+act('add-reading','Add reading'));
}
function practical() {
  return panel('Practical assignment',field('Assignment title','capstone.0',doc.capstone[0])+
    field('Project brief','capstone.1',doc.capstone[1],{lines:4})+
    lines('Deliverables · one per line','capstone.2',doc.capstone[2])+
    field('Self-review guide','capstone.3',doc.capstone[3],{lines:4}));
}
function release() {
  const checks=validateCourse(doc);
  return panel('Publication review','<dl class="studio-counts"><div><dt>Assessments</dt><dd>'+courseAssessments(doc).length+'</dd></div><div><dt>Lessons</dt><dd>'+doc.lessons.length+'</dd></div><div><dt>Videos</dt><dd>'+doc.media.videos.length+'</dd></div><div><dt>Questions</dt><dd>'+courseAssessments(doc).reduce((n,g)=>n+g.questions.length,0)+'</dd></div></dl>'+
    (checks.length?'<h3>Before publishing</h3><ul>'+checks.map(e=>'<li>'+esc(e)+'</li>').join('')+'</ul>':'<p>The lesson, resource and assessment checks passed.</p>')+
    group(act('preview','Preview saved draft')+(!checks.length?act('publish','Publish curriculum','primary'):''))+
    '<p class="studio-help">Publishing makes this edition available across devices. Use the course catalogue controls to manage enrolment and pricing.</p>');
}
function render() {
  const live=revisions()[doc.id]?.publishedAt;
  const legacy=earlierEdition(doc.id);
  const importLocal=!version && legacy && (legacy.draft || legacy.live) ? act('import-local','Import this browser’s earlier edition') : '';
  const area={Overview:overview,Lessons:lessons,Media:media,Assessment:assessments,Practical:practical,Publish:release};
  app.innerHTML='<div class="studio-top"><div><a href="/workspace/courses">← Courses</a><h1>'+esc(doc.title||'Untitled course')+'</h1></div>'+
    '<div class="studio-save"><span data-save-state>'+(dirty?'Unsaved changes':version?'Saved to Neon':'Editing original')+'</span>'+importLocal+act('discard','Discard local edits')+act('save','Save draft','primary')+'</div></div>'+
    '<div class="studio-layout"><nav class="studio-nav" aria-label="Course editor">'+sections.map(s=>'<button type="button" data-do="section:'+s+'" aria-current="'+(s===section?'page':'false')+'">'+({Media:'Videos & readings',Assessment:'Assessments'}[s]??s)+'</button>').join('')+
    (live?'<small>Last published '+esc(new Date(live).toLocaleDateString())+'</small>':'')+'</nav><div class="studio-content"><p role="status" tabindex="-1">'+esc(message)+'</p>'+
    (pendingRemoval?'<div class="studio-confirm" role="group" aria-label="Confirm removal"><strong>Remove this item from the draft?</strong>'+group(act('confirm','Remove item')+act('cancel','Keep item'))+'</div>':'')+area[section]()+'</div></div>';
  backup();
}
function showMessage(text) {
  const status=app.querySelector('[role=status]');
  status.textContent=text;
  status.focus();
}
function changed() {
  dirty=true;
  backup();
}
app.addEventListener('input',event=>{
  const el=event.target;
  if(!el.dataset.field) return;
  const parts=el.dataset.field.split('.');
  const key=parts.pop();
  const target=parts.reduce((o,k)=>o[k],doc);
  if(key==='link') {
    for(const field of ['id','playlist','vimeo','hash','file'])delete target[field];
    target.link=el.value.trim();
    Object.assign(target,parseVideo(target.link)??{});
  } else if(el.hasAttribute('data-lines')) target[key]=el.value.split('\n').map(s=>s.trim()).filter(Boolean);
  else if(key==='specialty'||key==='optional') target[key]=el.value==='true';
  else target[key]=el.type==='number'||['answer','lesson'].includes(key)?Number(el.value):el.value;
  changed();
});
async function save(publish=false) {
  app.inert=true;
  try {version=await saveSharedDocument(doc,version,publish);} finally {app.inert=false;}
  dirty=false;forgetDraft(draftKey);
  // A new course now has an id: back up later edits under it, where a refresh looks for them.
  draftKey=[draftKey[0],draftKey[1],doc.id];
  message=publish?'Curriculum published.':'Draft saved.';
  history.replaceState(null,'','/workspace/courses/editor?course='+encodeURIComponent(doc.id));
}
function removeItem(action,n) {
  if(action==='remove-quiz') {
    doc.checkpoints=doc.checkpoints.filter(g=>g.id!==quizId);
    doc.assessmentOrder=(doc.assessmentOrder??[]).filter(id=>id!==quizId);
    quizId='final';index=0;
  }
  if(action==='remove-video') doc.media.videos.splice(n,1);
  if(action==='remove-reading') doc.media.readings.splice(n,1);
  if(action==='remove-section') doc.lessons[index].sections.splice(n,1);
  if(action==='remove' && section==='Lessons') {
    const [removed]=doc.lessons.splice(index,1);
    if(doc.assessmentLessonKey===removed.key)doc.assessmentLessonKey='';
    for(const group of doc.checkpoints??[])if(group.lessonKey===removed.key)group.lessonKey='';
    for(const v of doc.media.videos) {
      if(v.lesson===index+1) v.lesson=0;
      else if(v.lesson>index+1) v.lesson--;
    }
    index=Math.max(0,index-1);
  } else if(action==='remove' && section==='Assessment') {
    selectedQuiz().questions.splice(index,1);
    index=Math.max(0,index-1);
  }
  changed();
}
app.addEventListener('change',event=>{
  const control=event.target;
  if(control.dataset.position) {
    pendingRemoval='';
    moveSelected(control.dataset.position,Number(control.value));
    render();
    app.querySelector('[data-position="'+control.dataset.position+'"]').focus();
    return;
  }
  if(!control.hasAttribute('data-video-position'))return;
  pendingRemoval='';
  const from=Number(control.dataset.videoPosition),to=Number(control.value);
  const list=doc.media.videos;
  if(from===to||to<0||to>=list.length)return;
  list.splice(to,0,list.splice(from,1)[0]);
  changed();render();
  const moved=app.querySelector('[data-video-position="'+to+'"]');
  moved.closest('details').open=true;
  moved.focus();
});
app.addEventListener('click',async e=>{
  const btn=e.target.closest('[data-do]');
  if(!btn)return;
  const [action,arg]=btn.dataset.do.split(':');
  try {
    message='';
    if(action==='discard'){
      if(confirm('Discard unsaved changes in this tab? Saved courses will stay unchanged.')){
        forgetDraft(draftKey);dirty=false;location.reload();
      }
      return;
    }
    if(action==='confirm') {
      const [remove,num]=pendingRemoval.split(':');
      removeItem(remove,Number(num));
    }
    pendingRemoval='';
    if(['remove','remove-section','remove-video','remove-reading','remove-quiz'].includes(action)) pendingRemoval=btn.dataset.do;
    if(action==='section') {section=arg;index=0;}
    if(action==='new-lesson') {section='Lessons';doc.lessons.push(emptyLesson());index=doc.lessons.length-1;changed();}
    if(action==='open-lesson') {section='Lessons';index=Number(arg);}
    if(action==='open-video'||action==='new-video') section='Media';
    if(action==='open-quiz'||action==='pick-quiz') {section='Assessment';quizId=courseAssessments(doc)[Number(arg)].id;index=0;}
    if(action==='new-quiz'||action==='lesson-quiz') {
      const lessonKey=action==='lesson-quiz'?doc.lessons[index].key:'';
      section='Assessment';index=0;quizId=crypto.randomUUID();
      const order=courseAssessments(doc).map(g=>g.id);
      (doc.checkpoints??=[]).push({id:quizId,title:'New assessment',lessonKey,questions:[emptyQuestion()]});
      doc.assessmentOrder=[...order,quizId];changed();
    }
    if(action==='quiz-up'||action==='quiz-down') {
      const from=courseAssessments(doc).findIndex(g=>g.id===quizId);
      moveSelected('assessment',from+(action==='quiz-up'?-1:1));
    }
    if(action==='select') index=Number(arg);
    if(action==='add') {
      const items=section==='Lessons'?doc.lessons:selectedQuiz().questions;
      items.push(section==='Lessons'?emptyLesson():emptyQuestion());
      index=items.length-1; changed();
    }
    if(action==='up'||action==='down') {
      moveSelected(section==='Lessons'?'lesson':'question',index+(action==='up'?-1:1));
    }
    if(action==='add-section') {doc.lessons[index].sections.push(['','']);changed();}
    if(action==='add-choice') {selectedQuiz().questions[index].options.push('');changed();}
    if(action==='remove-choice') {
      const q=selectedQuiz().questions[index];q.options.pop();
      if(q.answer>=q.options.length) q.answer=0;
      changed();
    }
    if(action==='video-up'||action==='video-down') {
      const n=Number(arg),v=doc.media.videos;
      const to=n+(action==='video-up'?-1:1);
      if(to>=0&&to<v.length){[v[to],v[n]]=[v[n],v[to]];changed();}
    }
    if(['add-video','new-video','lesson-video'].includes(action)) {
      const lesson=action==='lesson-video'?index+1:Math.min(1,doc.lessons.length);
      doc.media.videos.push({title:'',publisher:'',focus:'',lesson});
      section='Media';changed();
    }
    if(action==='add-reading') {doc.media.readings.push({title:'',url:'',type:'Web guide',focus:'',notes:[]});changed();}
    if(action==='import-local'){
      const legacy=earlierEdition(doc.id);
      const earlier=legacy?.draft??legacy?.live;
      if(!earlier || earlier.id!==doc.id || version)throw Error('Earlier edition unavailable.');
      doc=earlier;section='Overview';index=0;changed();
      message='Earlier edition loaded. Review and save the draft to Neon.';
    }
    if(action==='save') await save();
    if(action==='publish') await save(true);
    if(action==='preview') {
      if(dirty || !revisions()[doc.id]?.draft) await save();
      const route=new URL(coursePath(doc.id),location.origin);
      route.searchParams.set('preview','draft');
      location.assign(route);
      return;
    }
    render();
    if(['add-video','new-video','lesson-video','open-video','add-reading','video-up','video-down'].includes(action)) {
      const which=action==='add-reading'?1:0;
      const group=app.querySelectorAll('.studio-panel')[which];
      const items=[...group.querySelectorAll('details')];
      const item=action==='open-video'?items[Number(arg)]:action==='video-up'?items[Number(arg)-1]:action==='video-down'?items[Number(arg)+1]:items.at(-1);
      item.open=true; item.querySelector('input').focus();
    } else if(pendingRemoval) app.querySelector('[data-do="cancel"]').focus();
    else if(action==='save'||action==='publish') showMessage(message);
    else if(action==='new-quiz'||action==='lesson-quiz'||action==='open-quiz'||action==='pick-quiz') app.querySelector('[data-field="assessmentTitle"],[data-field^="checkpoints"][data-field$=".title"]').focus();
    else if(['new-lesson','open-lesson','select','add','up','down'].includes(action)) app.querySelector(section==='Lessons'?'[data-field^="lessons"][data-field$=".title"]':'textarea[data-field$=".prompt"]')?.focus();
    else if(action==='section') app.querySelector('[aria-current="page"]').focus();
  } catch(err) {showMessage(err.message);}
});
window.addEventListener('beforeunload',e=>{if(dirty&&!backedUp){e.preventDefault();e.returnValue='';}});
async function start() {
  const id=new URLSearchParams(location.search).get('course');
  const owner=await enterStudio(app);if(!owner)return;
  draftKey=['studio',owner,id||'new'];
  if(!id && !new URLSearchParams(location.search).has('new')) {
    location.replace('/workspace/courses');
    return;
  }
  if(id) {
    const legacy=earlierEdition(id);
    if(!revisions()[id] && id.startsWith('studio-') && (legacy?.draft || legacy?.live)){
      doc=legacy.draft??legacy.live;dirty=true;
    } else ({doc,version}=await readAcademy(()=>loadEditor(id)));
  }
  else {doc=newCourse(); dirty=true;}
  const saved=readDraft(draftKey);
  if(saved?.doc && saved.version===version && (!id||saved.doc.id===id) && sections.includes(saved.section)){
    ({doc,section,index,quizId}=saved);dirty=true;message='Unsaved edits restored from this tab.';
  }
  render();
  if(saved?.doc && saved.version!==version)showMessage('A newer course version was saved. Your old changes were not applied.');
}
start().catch(()=>{
  app.innerHTML='<h1>Course editor</h1><a href="/workspace/courses">Back to courses</a>';
  reconnect(app,'We couldn’t open the editor. Reconnect and try again.');
});
