import {courseAssessments,describeAssessments} from './course-assessments.mjs';
import {parseVideo,mediaLink,validCaptions} from './media-sources.mjs';
export {parseVideo};
import base from './academy-index.js';
import {readLocal} from './contributor-state.js';

const key = 'vetella-curriculum-v1';
export const categories = ['Foundations','Collection','Annotation','Evaluation','Quality'];
let editions;
export const revisions = () => editions ?? readLocal(key,{});
export async function refreshEditions(editing=false,session) {
  if(editing){
    const {api}=await import('./workspace-cloud.js');
    const result=await api('studio-read',{},session);
    if(result.access==='admin')editions=result.editions;
    return result.access;
  }
  const {rpc}=await import('./studio-cloud.js');
  editions=await rpc('studio_editions',{editing},!editing);
}
export async function saveSharedDocument(doc,expected,publish=false) {
  const existing=editions?.[doc.id]??{version:0};
  if(publish) {
    const errors=validateCourse(doc);
    if(errors.length) throw Error(errors[0]);
  }
  const next=copy(doc);
  if(publish) setVersions(next,existing);
  const {rpc}=await import('./studio-cloud.js');
  const version=await rpc('studio_save',{document:next,expected,publish});
  const updated=new Date().toISOString();
  editions[doc.id]=publish?{version,live:next,draft:null,publishedAt:updated}:{...existing,version,draft:next};
  Object.assign(doc,next);
  return version;
}
const copy = value => JSON.parse(JSON.stringify(value));

export function emptyLesson() {
  return {key:crypto.randomUUID(), title:'', outcomes:[], sections:[['','']], lab:'',
    chapter:{title:'',principle:'',workflow:'',example:'',exercise:'',answer:''}};
}
export function emptyQuestion() {
  return {prompt:'',options:['','',''],answer:0,why:''};
}
export function newCourse() {
  return {id:'studio-'+crypto.randomUUID(), title:'Untitled course', category:'Annotation', minutes:60, summary:'',
    lessons:[emptyLesson()],questions:[emptyQuestion()],capstone:['','',[],''],media:{videos:[],readings:[]},practice:null,specialty:false};
}

export function metaFor(doc) {
  return {title:doc.title, category:doc.category,specialty:Boolean(doc.specialty), minutes:doc.minutes, summary:doc.summary,
    lessons:doc.lessons.length, assessments:describeAssessments(doc), questions:courseAssessments(doc).reduce((sum,g)=>sum+g.questions.length,0),videos:doc.media.videos.length,playlists:doc.media.videos.filter(v=>v.playlist).length,readings:doc.media.readings.length,
    examVersion:doc.examVersion??0,practicalVersion:doc.practicalVersion??0,lessonKeys:doc.lessons.map(lesson=>lesson.key)};
}
export function catalogIndex(includeDrafts=false) {
  const result={...base,...readLocal('catalog',{})};
  for (const [id,revision] of Object.entries(revisions())) {
    const doc=revision.live ?? (includeDrafts && !base[id] ? revision.draft : null);
    if (doc) result[id]=metaFor(doc);
  }
  return result;
}
export async function loadEditor(id) {
  const state=revisions()[id];
  if (state?.draft || state?.live) return {doc:copy(state.draft ?? state.live),version:state.version};
  if (!Object.hasOwn(base,id)) throw Error('This course could not be found.');
  const {api}=await import('./workspace-cloud.js');
  const doc=await api('editor-document',{id});
  doc.originalQuestions=JSON.stringify(doc.questions);
  doc.originalCheckpoints=Object.fromEntries((doc.checkpoints??[]).map(g=>[g.id,JSON.stringify(g.questions)]));
  doc.originalPractical=JSON.stringify(doc.capstone);
  return {doc,version:0};
}
// Scores survive presentation changes. A different prompt, choice set or correct response requires a new attempt.
function markingKey(questions) {
  if(!questions) return null;
  const items=typeof questions==='string'?JSON.parse(questions):questions;
  return JSON.stringify(items.map(q=>JSON.stringify([q.prompt.trim(),q.options[q.answer].trim(),q.options.map(v=>v.trim()).sort()])).sort());
}
function setVersions(doc,existing) {
    const priorQuestions=existing.live ? JSON.stringify(existing.live.questions) : doc.originalQuestions;
    const priorPractical=existing.live ? JSON.stringify(existing.live.capstone) : doc.originalPractical;
    doc.examVersion=(existing.live?.examVersion??0)+Number(markingKey(priorQuestions)!==markingKey(doc.questions));
    for(const group of doc.checkpoints??[]) {
      const prior=existing.live?.checkpoints?.find(g=>g.id===group.id);
      const original=prior ? JSON.stringify(prior.questions) : doc.originalCheckpoints?.[group.id];
      group.version=(prior?.version??0)+Number(markingKey(original)!==markingKey(group.questions));
    }
    doc.practicalVersion=(existing.live?.practicalVersion??0)+Number(priorPractical!==JSON.stringify(doc.capstone));
}
const validText=value=>typeof value==='string' && value.trim().length>0;
export function validSource(value) {
  if (typeof value!=='string') return false;
  if (/^\/(?!\/)[a-zA-Z0-9/_-]+$/.test(value) || /^\/assets\/materials\/[\w-]+\.pdf$/i.test(value)) return true;
  try {const url=new URL(value); return url.protocol==='https:' && !url.username && !url.password;} catch {return false;}
}
export function validateCourse(doc) {
  const errors=[];
  if (!validText(doc.title) || !validText(doc.summary)) errors.push('Add a course title and summary.');
  if (!categories.includes(doc.category) || !Number.isInteger(doc.minutes) || doc.minutes<1) errors.push('Choose a category and enter a duration of at least one minute.');
  if (!doc.lessons.length) errors.push('Add at least one written lesson.');
  doc.lessons.forEach((l,i)=>{
    if (!validText(l.title) || !l.outcomes.some(validText) || !l.sections.some(([h,b])=>validText(h)&&validText(b)) || !validText(l.lab)) {
      errors.push('Lesson '+(i+1)+' needs a title, learning objective, written section and practice activity.');
    }
    if (l.sections.some(([h,b])=>!validText(h)||!validText(b))) errors.push('Complete every written section in lesson '+(i+1)+'.');
  });
  for(const group of courseAssessments(doc)) {
    if(group.lessonKey && !doc.lessons.some(l=>l.key===group.lessonKey)) errors.push('Choose an existing lesson or the course assessment section for '+group.title+'.');
    if(!validText(group.title)) errors.push('Give each assessment a title.');
    if(!group.questions.length) errors.push((group.title || 'Assessment')+' needs at least one question.');
    group.questions.forEach((q,i)=>{
    if (!validText(q.prompt) || q.options.length<2 || q.options.some(o=>!validText(o)) ||
      new Set(q.options.map(o=>o.trim().toLowerCase())).size!==q.options.length ||
      !Number.isInteger(q.answer) || q.answer<0 || q.answer>=q.options.length || !validText(q.why)) {
      errors.push((group.title || 'Assessment')+', Question '+(i+1)+' needs distinct choices, a correct answer and an explanation.');
    }
  });
  }
  const [title,brief,deliverables,guide]=doc.capstone;
  if (![title,brief,guide].every(validText)|| !deliverables.some(validText)) errors.push('Complete the practical title, brief, deliverables and review guide.');
  doc.media.videos.forEach((v,i)=>{
    if (!parseVideo(mediaLink(v)) || v.captions && !validCaptions(v.captions) ||
      !validText(v.title)||!validText(v.publisher)||!Number.isInteger(v.lesson)||v.lesson<1||v.lesson>doc.lessons.length)
      errors.push('Video '+(i+1)+' needs a valid video or playlist, publisher, title and lesson.');
  });
  doc.media.readings.forEach((r,i)=>{
    if (!validSource(r.url)||!validText(r.title)||!r.notes.some(validText)) errors.push('Reading '+(i+1)+' needs a valid link, title and study notes.');
  });
  return errors;
}
