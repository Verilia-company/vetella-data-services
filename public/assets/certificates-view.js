import {courses,owns} from './commerce.js';
import {alignedProgress,learningPath} from './course-progress.js';
import {getSession,progressKey,readLocal} from './contributor-state.js';
import {certificateArt,certificateDate,downloadCertificate} from './certificate-art.js';
import {api} from './workspace-cloud.js';
import {action,empty,esc,link} from './workspace-ui.js';
import {certificateShare,bindCopy} from './certificate-share.js';

export const myCertificates=()=>readLocal('courseCertificates',[]);
export function certificateView(){
  const records=myCertificates();
  const earned=new Set(records.map(item=>item.course));
  const progress=readLocal(progressKey(),{});
  const available=courses().filter(course=>{
    if(earned.has(course.id)||course.draftOnly||!progress[course.id] ||
       !(owns(getSession().email,course.id)||(course.published&&!course.price)))return false;
    const path=learningPath(alignedProgress(progress[course.id],course),course);
    return path.done===path.max;
  });
  const cards=records.map(record=>'<article class="work-row" data-record-id="'+esc(record.id)+'"><h3>'+esc(record.title)+'</h3>'+
    '<p>Issued '+certificateDate(record.date)+'</p><details><summary>View certificate</summary>'+certificateArt(record)+'</details>'+
    '<div class="work-row-actions">'+action('download-certificate:'+record.id,'Download PDF')+
    action('share-certificate:'+record.id,'Share certificate')+'</div>'+
    '<div data-certificate-share></div></article>');
  const claims=available.map(course=>'<article class="work-row"><h3>'+esc(course.title)+'</h3>'+
    action('claim-certificate:'+course.id,'Get certificate','primary')+'</article>');
  if(!cards.length&&!claims.length)return empty('No certificates yet','Finish a course to earn a certificate of completion.',link('/academy','Browse courses'));
  return '<div class="work-rows">'+[...cards,...claims].join('')+'</div>';
}
export async function showCertificateShare(record,target){
  const {proof}=await api('share-certificate',{id:record.course});
  const path='/certificate?'+new URLSearchParams({proof});
  target.innerHTML='<p>Anyone with this link can see the recipient’s name, course and issue date.</p>'+
    certificateShare(record,path)+'<div class="work-row-actions">'+
    '<a class="button outline" target="_blank" rel="noopener" href="'+esc(path)+'">Open verification link</a></div>';
  bindCopy(target,path);
  target.querySelector('a')?.focus();
}
export {downloadCertificate};
