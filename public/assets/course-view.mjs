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

export function coursePage(course) {
 const specialty = course.specialty;
 const groups=courseAssessments(course);
 const nav = '<nav class="course-steps" aria-label="Course sections"><a href="/workspace/learning">My dashboard</a>'+ (course.media.videos.length?'<a href="#videos">'+esc(course.media.playlistTitle?.trim()||'Video playlist')+'</a>':'')+'<a href="#course-intro">Overview</a>'+
   course.lessons.map((item,i)=>'<a href="#lesson-'+(i+1)+'">'+esc(item.title)+'</a>'+
     groups.filter(g=>g.lessonKey===item.key).map(g=>'<a class="outline-checkpoint" href="#quiz-'+esc(g.id)+'">'+esc(g.title)+'</a>').join('')).join('')+
   (course.id==='image-detection'?'<a href="#box-lab">Interactive box lab</a>':'')+(course.practice?'<a href="#practice-dataset">Practice dataset</a>':'')+'<a href="#capstone">Practical</a><a href="#assessment">Assessment</a><a href="#completion">Completion</a>'+(specialty?'<a href="#review-evidence">Assessment evidence</a>':'')+(course.media.readings.length?'<a href="#references">Course reader</a>':'')+'</nav>';
 return '<div class="academy-root" data-academy-course="'+course.id+'" data-course-title="'+esc(course.title)+'" data-lessons="'+course.lessons.length+'" data-questions="'+courseAssessments(course).reduce((n,g)=>n+g.questions.length,0)+'">'+
  '<div class="course-classroom-header"><details><summary aria-label="Course contents"><span aria-hidden="true">☰</span></summary>'+nav.replace('class="course-steps"','class="course-steps mobile-outline"')+'</details><strong>'+ (course.media.videos.length?'Video':'Classroom') +'</strong><a href="/academy">All courses</a></div>'+
  '<div class="wrap course-layout"><div class="course-desktop-outline">'+nav+'</div><div class="course-content" id="academy-content">'+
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
  '</div></div><div class="course-classroom-footer">'+btn('#lesson-1','Continue to lessons',true)+'</div></div>';
}
