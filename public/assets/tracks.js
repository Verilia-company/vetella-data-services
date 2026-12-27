// Contributor Tracks: who fits which kind of work, what they need, and how they prove it.
// Shared by the server (validation) and the browser (pages and forums).
import {readLocal} from './contributor-state.js';

const driveSteps = [
  'Upload the file to Google Drive (or Dropbox / OneDrive).',
  'Open the file’s menu (⋮) and choose Share.',
  'Under General access, choose “Anyone with the link” and keep the role as Viewer.',
  'Choose Copy link and paste it below.',
];
const linkHelp = 'Paste a link that anyone can open. Private links can’t be reviewed and will be returned.';

export const tracks = [
  {
    id: 'language',
    title: 'Language & Transcription',
    summary: 'Translation, transcription, voice recording and checking speech in your languages.',
    specialties: ['Speech and transcription','Audio transcription','Translation','Localisation','Linguistic QA',
      'Speech evaluation','Speaker diarisation','Audio segmentation','Voice acting','Audio collection'],
    templates: ['Audio transcription','Translation','Voice acting','Audio collection'],
    courses: [['speech-transcription','Speech Collection & Transcription'],['audio-annotation','Audio Events, Diarization & Alignment']],
    equipment: [
      ['phone','Smartphone or laptop that can record audio'],
      ['earphones','Earphones or headphones (wired works best)'],
      ['quiet','A quiet room without echo, fans or traffic noise'],
      ['microphone','Headset or phone microphone held 15–20 cm from your mouth'],
      ['laptop','Laptop for transcription work (recommended)'],
      ['internet','Internet good enough to upload a 5 MB file'],
    ],
    sample: {
      intro: 'Read the passage below aloud in your strongest language other than English, translating as you go. Record it on your phone (about 60 seconds), then type the translation you read.',
      passage: 'Good morning. Today I will describe my journey to the market. I wake up early, take a boda boda to town, and buy fresh tomatoes, onions and matooke. Prices change every week, so I always ask before I buy. On my way home I greet my neighbours and tell them the news from town.',
      fields: [
        {key:'language',label:'Language you recorded in',type:'text',min:2,max:60},
        {key:'recording',label:'Link to your recording',type:'link',help:'Audio or video file, about 60 seconds. Record in a quiet room.'},
        {key:'translation',label:'The translation you read',type:'text',min:80,max:2000,area:true},
      ],
    },
  },
  {
    id: 'video',
    title: 'Egocentric & Video Collection',
    summary: 'First-person video and photo collection of everyday activities for AI training.',
    specialties: ['Video collection','Image collection'],
    templates: ['Video collection','Image collection'],
    courses: [['video-capture','Video & Egocentric Data Collection']],
    equipment: [
      ['camera','Smartphone that films at 1080p or better (30 fps)'],
      ['mount','Chest or head mount, or the ability to hold the phone steady at chest height'],
      ['storage','At least 16 GB of free storage'],
      ['power','Power bank or charger for longer sessions'],
      ['light','Well-lit places to film (daylight or bright indoor light)'],
      ['consent','Permission from anyone who appears in your videos'],
    ],
    sample: {
      intro: 'Film a 30–60 second first-person clip of an everyday task, for example making tea, washing dishes or packing a bag. Hold or mount the phone at chest or eye level, film in landscape, keep your hands in view and avoid other people’s faces.',
      fields: [
        {key:'clip',label:'Link to your video clip',type:'link',help:'30–60 seconds, landscape, 1080p if your phone allows.'},
        {key:'setup',label:'Link to a photo of your setup (optional)',type:'link',optional:true,help:'A photo of how you held or mounted the phone.'},
        {key:'device',label:'Phone model',type:'text',min:2,max:80},
        {key:'activity',label:'What activity did you film?',type:'text',min:5,max:200},
      ],
    },
  },
  {
    id: 'annotation',
    title: 'Annotation',
    summary: 'Labelling images, video, text and documents to clear guidelines.',
    specialties: ['Image annotation','Text annotation','Video annotation','Image segmentation','Object tracking',
      'Bounding boxes','OCR and document labelling','3D and LiDAR annotation','Named entity recognition',
      'Sentiment analysis','Content moderation','Dataset QA','Data validation','General data tasks'],
    templates: ['Image annotation'],
    courses: [['foundations','AI Data Services Foundations'],['image-detection','Image Classification & Bounding Boxes'],
      ['segmentation','Polygons, Masks & Segmentation'],['text-annotation','Text Classification, Entities & Relations'],
      ['ocr-documents','Document, OCR & Table Annotation']],
    equipment: [
      ['computer','Laptop or desktop (annotation tools rarely work well on phones)'],
      ['screen','Screen of 13 inches or larger'],
      ['mouse','Mouse for precise drawing (recommended)'],
      ['browser','Up-to-date Chrome or Edge browser'],
      ['internet','Stable internet for several hours of work'],
    ],
    sample: {
      intro: 'Answer the five labelling questions, then label one photo: open any street or market photo you took in a free tool such as makesense.ai, draw a box around every person and every vehicle, and share a screenshot.',
      fields: [
        {key:'quiz',label:'Label the sentiment of each sentence',type:'quiz',items:[
          ['The delivery arrived two days late and the box was crushed.','Negative'],
          ['Service at the bank was quick and the staff were very helpful.','Positive'],
          ['The meeting has been moved to Thursday at 10 am.','Neutral'],
          ['The new road has made my trip to work much shorter.','Positive'],
          ['The shop opens at 8 and closes at 6 on weekdays.','Neutral'],
        ],options:['Positive','Negative','Neutral']},
        {key:'screenshot',label:'Link to your labelled screenshot',type:'link',help:'Every person and vehicle boxed, labels visible.'},
        {key:'notes',label:'Anything that was hard to label? (optional)',type:'text',optional:true,max:600,area:true},
      ],
    },
  },
  {
    id: 'evaluation',
    title: 'AI/ML Evaluation',
    summary: 'Rating and comparing AI answers, writing prompts and checking facts in your field.',
    specialties: ['Model evaluation','AI response ranking','Prompt writing','Fact checking','AI safety evaluation',
      'Search relevance','Coding','Mathematics','Scientific reasoning','Healthcare','Engineering','Finance','Law',
      'Agriculture','Education','Data analysis'],
    templates: ['Model evaluation','Survey'],
    courses: [['human-evaluation','Human Evaluation of AI Outputs'],['preference-labeling','LLM Preference, Ranking & Safety Labels']],
    equipment: [
      ['computer','Laptop or desktop'],
      ['internet','Stable internet'],
      ['english','Strong written English'],
      ['quiet','Somewhere you can focus for an hour at a time'],
    ],
    sample: {
      intro: 'A user asked an AI: “Explain to a farmer in simple words why rotating crops helps the soil.” Compare the two answers, choose the better one and explain why. Then write one prompt from your own field that an AI could easily get wrong, with the ideal answer.',
      responses: [
        'A: Growing the same crop in one field every season uses up the same nutrients and lets pests that like that crop build up. When you switch, for example from maize to beans, the beans put nitrogen back into the soil and the maize pests lose their food. Your next maize harvest is usually better.',
        'B: Crop rotation optimises edaphic nutrient cycling via heterogeneous rhizosphere dynamics. It also completely removes the need for any fertiliser, so farmers who rotate never have to buy inputs again.',
      ],
      fields: [
        {key:'choice',label:'Which answer is better?',type:'choice',options:['A','B']},
        {key:'reason',label:'Why? (150–300 words)',type:'text',min:400,max:2400,area:true,words:[150,300]},
        {key:'prompt',label:'A prompt from your field that an AI could get wrong',type:'text',min:20,max:800,area:true},
        {key:'answer',label:'The ideal answer to your prompt',type:'text',min:40,max:2000,area:true},
      ],
    },
  },
];
export const linkSteps = driveSteps;
export const linkNote = linkHelp;
export const track = id => tracks.find(t => t.id === id);
export const trackRoom = id => '@track:' + id;
export const roomTrack = room => typeof room === 'string' && room.startsWith('@track:') ? track(room.slice(7)) : undefined;

export const trackMembers = () => readLocal('trackMembers', []);
export const trackSamples = () => readLocal('trackSamples', []);
export const membership = (email, id) => trackMembers().find(m => m.email === email && m.track === id);
export const latestSample = (email, id) =>
  trackSamples().filter(s => s.email === email && s.track === id).sort((a, b) => b.submitted.localeCompare(a.submitted))[0];

// Status of one person in one track.
export function trackStatus(email, id) {
  if (!membership(email, id)) return 'Not joined';
  const sample = latestSample(email, id);
  return sample ? ({Submitted:'Sample submitted', Qualified:'Qualified', 'Try again':'Try again'})[sample.status] : 'Joined';
}

// Profile-based fit. Never used to block anyone from joining.
export function trackMatch(person = {}, id) {
  const t = track(id);
  const names = new Set([person.skill, ...(person.skillRows ?? []).map(r => r.name)].filter(Boolean));
  return !!t && t.specialties.some(s => names.has(s));
}

// The Track of a task: chosen by an admin, otherwise from the task type, otherwise from its specialty.
export function taskTrack(task = {}) {
  if (task.track && track(task.track)) return task.track;
  if (task.track === 'none') return null;
  const byTemplate = tracks.find(t => t.templates.includes(task.template));
  if (byTemplate) return byTemplate.id;
  const bySkill = tracks.find(t => t.specialties.some(s => s.toLowerCase() === String(task.skill ?? '').trim().toLowerCase()));
  return bySkill?.id ?? null;
}

// The cross-track campaign is a public brief, never a link to its member chat.
export function campaignPin(all,today=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Kampala'}).format(new Date())){
  const task=all.find(t=>t.id==='true-face-2026');
  if(!task || task.status!=='published'||task.assignee||task.pilotOf||(task.stage&&task.stage!=='Confirmed')||
    (task.submissionsOpen&&task.submissionsOpen>today)||(task.submissionsClose&&task.submissionsClose<today)||
    (task.peopleCap&&task.joined>=task.peopleCap)||(task.deliveryCap&&task.received>=task.deliveryCap))return [];
  return [{id:task.id,title:task.title,summary:'18+ · $4 per approved full set · Vendor code required',
    href:'/workspace/tasks?item='+encodeURIComponent(task.id),upcoming:false,featured:true}];
}

export function chatPins(all,today){
  const featured=campaignPin(all,today);
  return {'@community':featured,...Object.fromEntries(tracks.map(t=>['@track:'+t.id,
    [...featured,...pinnedTasks(all,t.id,today).filter(p=>p.id!=='true-face-2026')]]))};
}

// Open work pinned to a Track forum. Public summary only.
export function pinnedTasks(all, id, today = new Intl.DateTimeFormat('en-CA', {timeZone:'Africa/Kampala'}).format(new Date())) {
  return all.filter(t => t.status === 'published' && !t.assignee && !t.pilotOf && t.stage !== 'Closed' &&
      !(t.submissionsClose && t.submissionsClose < today) && taskTrack(t) === id)
    .sort((a, b) => (b.updated ?? '').localeCompare(a.updated ?? ''))
    .map(t => ({id:t.id, title:t.title, summary:t.description ?? '', upcoming:!!t.stage && t.stage !== 'Confirmed',
      href: (t.stage && t.stage !== 'Confirmed' ? '/workspace/opportunities?item=' : '/workspace/tasks?item=') + encodeURIComponent(t.id)}));
}

const words = text => text.trim().split(/\s+/).filter(Boolean).length;
export function validLink(value) {
  if (typeof value !== 'string' || value.length > 500) return false;
  try { const u = new URL(value.trim()); return u.protocol === 'https:' && !!u.hostname.includes('.'); } catch { return false; }
}

// Checks and normalises a sample. Throws a message the contributor can act on.
export function checkSample(id, answers) {
  const t = track(id);
  if (!t) throw Error('Choose a track.');
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) throw Error('Complete the sample form.');
  const clean = {};
  let score = null;
  for (const f of t.sample.fields) {
    const v = answers[f.key];
    if (f.type === 'quiz') {
      if (!Array.isArray(v) || v.length !== f.items.length || v.some(x => !f.options.includes(x)))
        throw Error('Answer every labelling question.');
      clean[f.key] = v;
      score = f.items.filter(([, right], i) => v[i] === right).length;
      continue;
    }
    if (f.optional && (v == null || v === '')) continue;
    if (f.type === 'link') {
      if (!validLink(v)) throw Error(f.label + ': paste a full https:// share link.');
      clean[f.key] = v.trim();
    } else if (f.type === 'choice') {
      if (!f.options.includes(v)) throw Error(f.label + ': choose an option.');
      clean[f.key] = v;
    } else {
      const text = typeof v === 'string' ? v.trim() : '';
      if (text.length < (f.min ?? 1) || text.length > f.max) throw Error(f.label + ': check the length.');
      if (f.words && (words(text) < f.words[0] || words(text) > f.words[1]))
        throw Error(f.label + ': write ' + f.words[0] + '–' + f.words[1] + ' words.');
      clean[f.key] = text;
    }
  }
  return {answers:clean, ...(score == null ? {} : {score, outOf:t.sample.fields.find(f => f.type === 'quiz').items.length})};
}
