import {courseAssessments} from './course-assessments.mjs';
import {labMarkup} from './box-lab.mjs';
export const coursePath = id => id.startsWith('studio-')
  ? '/academy/classroom?course=' + encodeURIComponent(id) : '/academy/' + encodeURIComponent(id);
const path = course => coursePath(course.id);
export const esc = value => String(value).replace(/[&<>"']/g, ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const paras = values => values.map(value=>'<p>'+esc(value)+'</p>').join('');
const list = values => '<ul>'+values.map(value=>'<li>'+esc(value)+'</li>').join('')+'</ul>';
export const btn = (href,label,primary=false) => '<a class="button '+(primary?'primary':'outline')+'" href="'+href+'">'+label+'</a>';
export const heading = (label,title,description) => '<p class="eyebrow">'+esc(label)+'</p><h1>'+esc(title)+'</h1><p class="intro">'+esc(description)+'</p>';
const stage = (id,title,body) => '<section class="learn-box" id="'+id+'"><h2>'+esc(title)+'</h2>'+body+'</section>';
export const courseCard = course => '<article class="course-card" data-course-card="'+course.id+'"><p class="eyebrow">'+esc(course.category)+'</p><h2>'+esc(course.title)+'</h2><p>'+esc(course.summary)+'</p><p class="course-facts">'+course.lessons.length+' lessons · '+course.media.videos.length+' video sessions · Approx. '+course.minutes+' min with practice</p><span class="course-state">Ready to start</span>'+btn(path(course),'Open course')+'</article>';
function lesson(course, item, i, groups) {
 const chapter = item.chapter;
 return stage('lesson-'+(i+1),'Lesson '+(i+1)+' · '+item.title,
  '<h3>Learning objectives</h3>'+list(item.outcomes)+
  item.sections.map(([title,body])=>'<h3>'+esc(title)+'</h3>'+paras([body])).join('')+
  (Object.values(chapter).some(Boolean)?'<div class="lesson-chapter"><h3>'+esc(chapter.title)+'</h3>'+paras([chapter.principle,chapter.workflow])+
  '<div class="lesson-worked"><h4>Worked example</h4>'+paras([chapter.example])+'</div>'+
  '<h4>Check your understanding</h4>'+paras([chapter.exercise])+
  '<details class="lesson-solution"><summary>Reveal the worked answer</summary>'+paras([chapter.answer])+'</details></div>':'')+

  '<div class="practice"><h3>Try it</h3>'+paras([item.lab])+'</div>'+
  '<button class="button outline mark-lesson" data-lesson="'+i+'" type="button" aria-pressed="false">Mark lesson complete</button>'+
  groups.filter(g=>g.lessonKey===item.key).map(g=>quizMarkup(g,true)).join(''));
}
function quizMarkup(group,inLesson=false) {
 const key=esc(group.id);
 const headingId='quiz-heading-'+key;
 const kind=group.optional?'Practice · Optional':'Required · Pass at 80%';
 return '<article class="lesson-quiz" id="quiz-'+key+'" aria-labelledby="'+headingId+'"><div class="quiz-heading"><div>'+
  '<p class="quiz-type">'+kind+'</p><h3 id="'+headingId+'">'+esc(group.title)+'</h3></div>'+
  '<span data-quiz-state="'+key+'"></span></div>'+
  '<form data-quiz-form="'+key+'" '+(group.id==='final'?'id="academy-assessment"':'')+'>'+group.questions.map((q,i)=>
    '<fieldset data-question="'+i+'" data-answer="'+q.answer+'"><legend>'+esc(q.prompt)+'</legend>'+
    q.options.map((option,j)=>'<label class="quiz-option"><input type="radio" name="q'+i+'" value="'+j+'" required> '+esc(option)+'</label>').join('')+
    '<p class="quiz-feedback" hidden>'+esc(q.why)+'</p></fieldset>').join('')+
  '<button type="submit" class="button primary">Grade assessment</button> <button type="reset" class="button outline">Clear answers</button>'+
  '<p data-quiz-score '+(group.id==='final'?'id="academy-score"':'')+' role="status" tabindex="-1"></p></form>'+
  (inLesson?'<a class="quiz-back" href="#assessment">View all assessments</a>':'')+'</article>';
}

function exam(course,groups) {
 const lessonNumbers=new Map(course.lessons.map((l,i)=>[l.key,i+1]));
 const directory=groups.map(g=>{
   const n=lessonNumbers.get(g.lessonKey);
   return '<li><a href="#quiz-'+esc(g.id)+'">'+esc(g.title)+'</a> <small>'+ (n?'Lesson '+n:'Course assessment section')+
    ' · '+g.questions.length+' '+(g.questions.length===1?'question':'questions')+(g.optional?' · Optional':' · Required')+'</small> <span data-quiz-state="'+esc(g.id)+'"></span></li>';
 }).join('');
 return stage('assessment','Course assessments','<p>Pass each required assessment with at least 80%. You can retry and read the feedback after each attempt.</p>'+
   '<ol class="quiz-directory">'+directory+'</ol>'+groups.filter(g=>!lessonNumbers.has(g.lessonKey)).map(g=>quizMarkup(g)).join(''));
}
function practiceDataset(course) {
 const dataset=course.practice;
 if (!dataset) return '';
 return stage('practice-dataset','Practice dataset',
  '<p>Use these synthetic records to practice the decisions from the lessons. Work through the task before opening the review notes.</p>'+
  paras([dataset.task])+'<div class="table-scroll" role="region" aria-label="Practice dataset" tabindex="0"><table><thead><tr>'+
  dataset.header.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+
  dataset.rows.map(row=>'<tr>'+row.map((cell,i)=>i===0?'<th scope="row">'+esc(cell)+'</th>':'<td>'+esc(cell)+'</td>').join('')+'</tr>').join('')+
  '</tbody></table></div><p><button class="button outline" data-practice-download>Download practice CSV</button></p>'+
  '<details class="lesson-solution"><summary>Review the expected decisions</summary>'+list(dataset.checks)+'</details>');
}
function practical(course) {
 const [name,scenario,deliverables,review]=course.capstone;
 return stage('capstone','Practical · '+name,
   paras([scenario])+list(deliverables)+'<form id="academy-capstone"><label for="academy-work">Your practice submission</label>'+
   '<textarea id="academy-work" required minlength="40" maxlength="8000" rows="8" placeholder="Write at least 40 characters using fictional examples only."></textarea>'+
   '<p>Keep personal information, client files and real contributor records out of training exercises.</p>'+
   '<button type="submit" class="button primary">Save practical and reveal review guide</button> <button type="button" class="button outline" id="academy-work-download" hidden>Download my work</button>'+
   '<div id="academy-rubric" class="practice" hidden><h3>Self-review guide</h3>'+paras([review])+
   '<label><input type="checkbox" id="academy-self-review"> I compared my submission with the review guide.</label></div></form>');
}
function videoSection(course) {
 const videos = course.media.videos;
 if (!videos.length) return '';
 return stage('videos','Video classroom',
  '<div class="media-workspace" data-course-player><div class="classroom-stage"><div class="media-screen"><div class="media-surface"><div class="media-welcome"><strong>'+esc(course.title)+'</strong><button type="button" class="classroom-play" data-video-start aria-label="Play first video">▶</button></div></div><button type="button" class="media-exit" data-video-exit hidden>Exit fullscreen</button></div>'+
  '<div class="now-watching"><div><p class="eyebrow" data-video-count>Course queue</p><h3 data-now-title>Choose a session</h3></div>'+
  '<div class="actions"><button type="button" class="button outline" data-video-fullscreen hidden>Fullscreen</button><button type="button" class="button outline" data-video-step="-1" disabled>Previous</button><button type="button" class="button outline" data-video-step="1">Next session</button><a data-original-video class="source-video" target="_blank" rel="noopener" hidden>Publisher video</a></div></div></div>'+
  '<div class="classroom-playlist"><h3>'+esc(course.media.playlistTitle?.trim()||'Playlist')+'</h3><div class="classroom-queue" aria-label="Course video playlist">'+videos.map(({id,playlist,vimeo,hash,file,captions,title,publisher,lesson,focus})=>
   '<button class="queue-session" type="button" data-video-id="'+esc(id??'')+'" data-playlist="'+esc(playlist??'')+'" data-vimeo="'+esc(vimeo??'')+'" data-hash="'+esc(hash??'')+'" data-file="'+esc(file??'')+'" data-captions="'+esc(captions??'')+'" data-video-title="'+esc(title)+'" data-video-focus="'+esc(focus)+'" aria-pressed="false">'+
   '<span class="queue-meta">Lesson '+esc(lesson)+(playlist?' · Series':' · Video')+'</span><strong>'+esc(title)+'</strong><span class="queue-provider">'+esc(publisher)+'</span></button>'
  ).join('')+'</div></div></div><p class="media-provider-note">Captions and playback settings are available when supplied by the publisher.</p>');
}
function readingSection(course) {
 const readings = course.media.readings;
 if (!readings.length) return '';
 return stage('references','Course reader',
  '<div class="media-list">'+readings.map(({title,url,type,focus,notes,embed},i)=>
   '<article class="media-item"><p class="eyebrow">'+esc(type)+'</p><h3>'+esc(title)+'</h3><p>'+esc(focus)+'</p>'+
   '<button class="button primary" type="button" data-reader="'+i+'" data-source="'+esc(/^(https:\/\/|\/(?!\/))/.test(url)?url:'/academy')+'" data-resource-title="'+esc(title)+'" data-embed="'+(embed==='yes'?'yes':'no')+'">Read here</button>'+
   '<template id="reader-notes-'+i+'"><h3>Vetella study notes</h3>'+list(notes)+'</template></article>'
  ).join('')+'</div>'+
  '<dialog class="academy-reader" aria-labelledby="reader-title"><div class="reader-sheet">'+
  '<div class="reader-header"><div><p class="eyebrow">Course reader</p><h2 id="reader-title">Course reader</h2></div><button class="reader-close" type="button" data-reader-close aria-label="Close reader" autofocus>×</button></div>'+
  '<div class="reader-switch" role="group" aria-label="Reading view" hidden><button type="button" class="button outline" data-view="notes" aria-pressed="true">Study notes</button><button type="button" class="button outline" data-view="source" aria-pressed="false">Original resource</button></div><div class="reader-notes"></div><div class="reader-footer"><a class="button outline" data-reader-original target="_blank" rel="noopener">Open publisher in a new tab ↗</a></div></div></dialog>');
}

const symbols={
 menu:'M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1',
 close:'M6 6l12 12M18 6 6 18',
 arrow:'M4 12h16m-7-7 7 7-7 7',
 dashboard:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 video:'M3 6h18v15H3zM6 3h12M10 10l5 3.5-5 3.5z',
 overview:'M4 4q4-2 8 1 4-3 8-1v15q-4-2-8 1-4-3-8-1zM12 5v15',
 quiz:'M8 3h8v4H8zM8 5H5v16h14V5h-3M9 14l2 2 4-5',
 lab:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M8 8h8v8H8z',
 data:'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0',
 work:'M3 7h18v13H3zM8 7V4h8v3M3 12q9 4 18 0M12 13v3',
 award:'M5 9a7 7 0 1 0 14 0A7 7 0 1 0 5 9M9 9l2 2 4-4M7 14 6 22l6-3 6 3-1-8',
 file:'M6 3h8l5 5v13H6zM14 3v6h5M9 13h7M9 17h4',
 books:'M4 4v16M8 4v16M12 4v16M16 5l4 14',
 check:'M5 12l5 5L20 7'
};
const mark = name => '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+symbols[name]+'"/></svg>';
function courseOutline(course,groups,mobile){
 const row=(href,title,icon,number)=>'<a href="'+esc(href)+'"'+(href.startsWith('#quiz-')?' class="outline-checkpoint"':'')+'><span class="step-symbol">'+(number||mark(icon))+'</span><span>'+esc(title)+'</span><span class="step-done" hidden>'+mark('check')+'<span>Complete</span></span></a>';
 return '<nav class="course-steps '+(mobile?'mobile-outline':'desktop-outline')+'" aria-label="Course sections">'+
 '<div class="outline-banner"><div><strong>Course outline</strong>'+(mobile?'<button type="button" aria-label="Close course outline" data-close-outline>'+mark('close')+'</button>':'')+'</div><p>'+esc(course.title)+'</p><div><progress aria-label="Course progress" data-step-progress value="0" max="1"></progress><span data-step-percent>0%</span></div></div>'+
 row('/workspace/learning','My dashboard','dashboard')+
 '<h3>Course</h3>'+ (course.media.videos.length?row('#videos',course.media.playlistTitle?.trim()||'Video playlist','video'):'')+row('#course-intro','Overview','overview')+
 '<h3>Lessons</h3>'+course.lessons.map((lesson,i)=>row('#lesson-'+(i+1),lesson.title,null,i+1)+groups.filter(g=>g.lessonKey===lesson.key).map(g=>row('#quiz-'+g.id,g.title,'quiz')).join('')).join('')+
 '<h3>Practice &amp; assessment</h3>'+
 (course.id==='image-detection'?row('#box-lab','Interactive box lab','lab'):'')+(course.practice?row('#practice-dataset','Practice dataset','data'):'')+
 row('#capstone','Practical','work')+row('#assessment','Assessment','quiz')+row('#completion','Completion','award')+
 (course.specialty?row('#review-evidence','Assessment evidence','file'):'')+(course.media.readings.length?row('#references','Course reader','books'):'')+'</nav>'
}

export function coursePage(course) {
 const specialty = course.specialty;
 const groups=courseAssessments(course);
 return '<div class="academy-root" data-academy-course="'+course.id+'" data-course-title="'+esc(course.title)+'" data-lessons="'+course.lessons.length+'" data-questions="'+courseAssessments(course).reduce((n,g)=>n+g.questions.length,0)+'">'+
  '<div class="course-classroom-header"><button type="button" data-open-outline aria-label="Course contents" aria-haspopup="dialog" aria-controls="course-drawer">'+mark('menu')+'</button><strong>'+esc(course.title)+'</strong><a href="/academy" aria-label="All courses">'+mark('dashboard')+'<span>Courses</span></a></div>'+
  '<dialog id="course-drawer" aria-label="Course contents">'+courseOutline(course,groups,true)+'</dialog>'+
  '<div class="wrap course-layout"><div class="course-desktop-outline">'+courseOutline(course,groups,false)+'</div><div class="course-content" id="academy-content">'+
  videoSection(course)+
  '<section class="page-hero" id="course-intro"><div class="wrap"><a href="/academy">Vetella Academy</a>'+heading(course.category.toUpperCase(),course.title,course.summary)+
  '<p class="course-facts">'+course.lessons.length+' lessons · '+course.media.videos.length+' video sessions · Approx. '+course.minutes+' minutes including practice · Self-paced</p>'+
  '<div class="course-meter"><label for="academy-progress">Course progress</label><progress id="academy-progress" value="0" max="'+(course.lessons.length+1+groups.filter(g=>!g.optional).length)+'"></progress><span id="academy-progress-label">0 steps complete</span></div>'+
  '<a id="academy-resume" href="#lesson-1" hidden>Resume next step</a></div></section>'+
  course.lessons.map((item,i)=>lesson(course,item,i,groups)).join('')+practiceDataset(course)+(course.id==='image-detection'?labMarkup():'')+
  practical(course)+exam(course,groups)+
  stage('completion','Completion record','<p id="academy-completion">Complete all lessons, save and self-review the practical, and pass all required assessments to unlock your record.</p>'+
   '<button class="button primary" type="button" id="academy-record" hidden>Download completion record</button><p id="academy-certificate-status" role="status"></p><p>This record documents self-paced learning. A specialty credential requires an independent review.</p>')+
  (specialty?stage('review-evidence','Assessment evidence','<p>Finish the course to download an evidence packet for a Vetella reviewer. Include your practical output and any supporting files requested for the specialty.</p><button type="button" class="button primary" id="academy-evidence" hidden>Download review packet</button> '+btn('/workspace/assessments','Open reviewer assessments')+' '+btn('/academy/annotation-certification','View competency standard')+'<p>Course completion and publicly scored questions are prerequisites. A Vetella reviewer must make any credential decision after checking the work and independently assessing a fresh task.</p>'):'')+
  readingSection(course)+
  '</div></div><div class="course-classroom-footer"><button type="button" data-open-outline aria-label="Course contents" aria-haspopup="dialog" aria-controls="course-drawer"><span data-step-percent>0%</span></button><a class="button primary" href="#lesson-1" data-next-step><span>Continue to lessons</span>'+mark('arrow')+'</a></div></div>';
}
