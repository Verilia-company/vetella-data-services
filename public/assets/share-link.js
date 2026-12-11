import {esc} from './course-view.mjs';

export function shareButton(kind,title,path){
  return '<div class="share-link"><button class="button outline" type="button" data-share-link="'+esc(path)+
    '" data-share-title="'+esc(title)+'" aria-label="Share '+kind+': '+esc(title)+'" title="Share '+kind+'"><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m9 10.5 6-4m-6 7 6 4"/></svg></button>'+
    '<label data-share-fallback hidden>Link to copy <input type="url" readonly></label>'+
    '<span data-share-status role="status"></span></div>';
}

export function enableSharing(root){
  root.addEventListener('click',async event=>{
    const button=event.target.closest('[data-share-link]');
    if(!button || button.disabled)return;
    const panel=button.closest('.share-link');
    const status=panel.querySelector('[data-share-status]');
    const fallback=panel.querySelector('[data-share-fallback]');
    const url=new URL(button.dataset.shareLink,location.origin);
    if(url.origin!==location.origin)return;
    const payload={title:button.dataset.shareTitle,url:url.href};
    button.disabled=true;
    status.textContent='';
    fallback.hidden=true;
    try{
      if(typeof navigator.share==='function' && (!navigator.canShare || navigator.canShare(payload))){
        try{await navigator.share(payload);return;}
        catch(error){if(error.name==='AbortError')return;}
      }
      try{
        await navigator.clipboard.writeText(url.href);
        status.textContent='Link copied.';
      }catch{
        const input=fallback.querySelector('input');
        input.value=url.href;
        fallback.hidden=false;
        input.focus();
        input.select();
        status.textContent='Select and copy the link.';
      }
    }finally{button.disabled=false;}
  });
}
