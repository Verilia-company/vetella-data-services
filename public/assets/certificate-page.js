import {certificateArt,certificateDate,downloadCertificate} from './certificate-art.js';
import {certificateShare,bindCopy} from './certificate-share.js';
import {enableSharing} from './share-link.js';
import {esc,coursePath} from './course-view.mjs';

const result=document.querySelector('#certificate-result');
const proof=new URLSearchParams(location.search).get('proof');
const query=new URLSearchParams({proof});
function message(title,body,retry=false){
  result.innerHTML='<div class="credential-message"><strong>Vetella Academy</strong><h1>'+title+'</h1><p>'+body+'</p>'+
    (retry?'<button class="button primary">Try again</button>':'<a class="button primary" href="/academy">Explore courses</a>')+'</div>';
  if(retry)result.querySelector('button').onclick=()=>location.reload();
}
function verified(record){
  const path='/certificate?'+query;
  result.innerHTML=`<div class="credential-grid">
    <div class="credential-info">
      <span class="credential-badge"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 2 3 6v6q0 6 9 10 9-4 9-10V6Z"/><path d="m8 12 3 3 5-6"/></svg> Verified by Vetella Academy</span>
      <h1>${esc(record.name)}</h1>
      <p>Successfully completed</p>
      <h2>${esc(record.title)}</h2>
      <dl><dt>Issued</dt><dd>${certificateDate(record.date)}</dd><dt>Certificate ID</dt><dd>${esc(record.id)}</dd></dl>
    </div>
    <div class="credential-paper">${certificateArt(record)}</div>
    <div class="credential-actions">
      <button type="button" class="button primary" data-pdf><svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v13m-6-6 6 6 6-6M3 16v5h18v-5"/></svg> Download PDF</button>
      <p role="status" data-error></p>
      <strong>Share this certificate</strong>${certificateShare(record,path)}
    </div></div>
    <div class="credential-foot"><div><strong>About this credential</strong><p>Vetella Academy issues this certificate after the learner completes all lessons, reviews the practical assignment and passes the required assessments.</p></div>
    <a class="button primary" href="${esc(coursePath(record.course)+(record.course.startsWith('studio-')?'&':'?')+'placement=certificates')}">Take this course →</a></div>`;
  enableSharing(result);
  bindCopy(result,path);
  const button=result.querySelector('[data-pdf]');
  button.onclick=async()=>{
    button.disabled=true;
    const error=result.querySelector('[data-error]');
    error.textContent='';
    try{await downloadCertificate(record);}
    catch{error.textContent='The PDF could not download. Please try again.';}
    finally{button.disabled=false;}
  };
}
try{
  if(!proof)message('Verify a certificate','Open the full verification link shared by the learner. You can find your own links in <a href="/workspace/certificates">My certificates</a>.');
  else{
    const response=await fetch('/api/certificate?'+query,{cache:'no-store',signal:AbortSignal.timeout(12000)});
    if(response.status===404)message('Certificate not verified','Ask the learner for a fresh verification link from their Vetella workspace.');
    else if(!response.ok)throw Error();
    else verified(await response.json());
  }
}catch{
  message('Verification unavailable','We couldn’t check this certificate right now. Please try again.',true);
}finally{result.setAttribute('aria-busy','false');}
