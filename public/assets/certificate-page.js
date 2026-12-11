import {certificateArt,downloadCertificate} from './certificate-art.js';

const result=document.querySelector('#certificate-result');
const proof=new URLSearchParams(location.search).get('proof');
try{
  if(!proof)throw Error();
  const response=await fetch('/api/certificate?'+new URLSearchParams({proof}),{cache:'no-store'});
  if(!response.ok)throw Error();
  const record=await response.json();
  result.innerHTML='<p>Verified by Vetella Academy</p>'+certificateArt(record)+
    '<p><button class="button primary" type="button">Download PDF</button></p><p role="status"></p>';
  const button=result.querySelector('button');
  button.onclick=async()=>{
    button.disabled=true;
    try{await downloadCertificate(record);}
    catch{result.querySelector('[role=status]').textContent='The PDF could not download. Please try again.';}
    finally{button.disabled=false;}
  };
}catch{
  result.textContent='This certificate could not be verified. Check the original share link.';
}finally{result.setAttribute('aria-busy','false');}
