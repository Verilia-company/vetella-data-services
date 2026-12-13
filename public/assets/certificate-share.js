import {esc} from './course-view.mjs';
import {shareButton} from './share-link.js';

const channels=[
  ['LinkedIn','#0a66c2','https://www.linkedin.com/sharing/share-offsite/?url=', 'M3 8h4v13H3zm2-6a2.3 2.3 0 1 1 0 4.6A2.3 2.3 0 0 1 5 2zm5 6h4v1.8C16 6.5 22 7 22 13v8h-4v-7c0-4-4-4-4 0v7h-4z'],
  ['WhatsApp','#087d47','https://wa.me/?text=', 'M2 22l1.5-5A10 10 0 1 1 7 20.7zm2.7-2.7 2.6-.7A8 8 0 1 0 5.6 16.7zM8 7q1-.7 1.6.2l1 2.4q.2.5-1 1.6 1.2 2.3 3.7 3.2l1.3-1.5 2.9 1.4q.4 2.2-2.4 2.8Q10 17 7 10q-.4-1.8 1-3'],
  ['Facebook','#1769df','https://www.facebook.com/sharer/sharer.php?u=', 'M14 22v-9h3l.6-3.6H14V7c0-2 1-2 3.8-2V2C12 1 10 3 10 7v2.4H7V13h3v9z'],
  ['X','#101115','https://twitter.com/intent/tweet?url=', 'M2 2h6l5.3 7.1L19.5 2H22l-7.6 8.7L23 22h-6l-5.9-7.9L4.2 22H1.7l8.2-9.5zm3.5 1.8L18 20.2h1.5L7 3.8z']
];

export function certificateShare(record,path,origin=location.origin){
  const url=encodeURIComponent(new URL(path,origin).href);
  return '<div class="credential-links" role="group" aria-label="Share certificate">'+
    channels.map(([name,color,base,d])=>'<a target="_blank" rel="noopener noreferrer" title="Share on '+name+'" aria-label="Share on '+name+'" style="--brand:'+color+'" href="'+esc(base+url)+'"><svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24"><path fill="white" fill-rule="evenodd" d="'+d+'"/></svg></a>').join('')+
    '<button type="button" data-copy-proof aria-label="Copy verification link" title="Copy verification link"><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M5 16H3V3H16V5"/></svg></button>'+
    shareButton('certificate',record.title,path)+'</div>';
}

export function bindCopy(root,path){
  const button=root.querySelector('[data-copy-proof]');
  button.onclick=async()=>{
    const url=new URL(path,location.origin).href;
    const status=root.querySelector('[data-share-status]');
    const fallback=root.querySelector('[data-share-fallback]');
    fallback.hidden=true;
    try{await navigator.clipboard.writeText(url);status.textContent='Link copied.';}
    catch{
      fallback.hidden=false;
      const input=fallback.querySelector('input');
      input.value=url;
      input.focus();
      input.select();
      status.textContent='Select and copy the link.';
    }
  };
}
