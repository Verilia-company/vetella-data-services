const storageKey='vetella-theme';
const root=document.documentElement;
let current='light';
try {current=localStorage.getItem(storageKey)==='dark'?'dark':'light';}catch{}

const sun='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"></path></svg>';
const moon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.2 15.4A8.7 8.7 0 0 1 8.6 3.8 8.8 8.8 0 1 0 20.2 15.4Z"></path></svg>';

function icon(){return current==='dark'?sun:moon;}
function target(){return current==='dark'?'light':'dark';}
export function themeLogoPath(){return '/assets/vetella-logo.'+(current==='light'?'webp':'svg');}
function syncButton(button){
  const next=target(),label=next==='light'?'Light theme':'Dark theme';
  button.setAttribute('aria-label','Switch to '+next+' theme');
  button.title='Switch to '+next+' theme';
  const svg=button.querySelector('svg');
  if(svg)svg.outerHTML=icon();
  const text=button.querySelector('[data-theme-label]');
  if(text)text.textContent=label;
}
function setTheme(next,persist=false){
  current=next;
  root.dataset.theme=current;
  if(persist)try{localStorage.setItem(storageKey,current);}catch{}
  document.querySelectorAll('[data-theme-toggle]').forEach(syncButton);
  document.querySelectorAll('img[src*="vetella-logo."]').forEach(image=>{image.src=themeLogoPath();});
}
export function themeButtonMarkup(className=''){
  const next=target();
  return '<button class="theme-toggle '+className+'" type="button" data-theme-toggle aria-label="Switch to '+next+' theme" title="Switch to '+next+' theme">'+
    icon()+'<span data-theme-label>'+(next==='light'?'Light theme':'Dark theme')+'</span></button>';
}

function addControl(){
  const header=document.querySelector('.header');
  if(header && !header.querySelector('[data-theme-toggle]')){
    const logo=header.querySelector('.logo');
    if(logo)logo.insertAdjacentHTML('afterend',themeButtonMarkup('site-theme-toggle'));
    else header.insertAdjacentHTML('beforeend',themeButtonMarkup('site-theme-toggle'));
    return;
  }
  const container=document.querySelector('[data-install-page]');
  if(container && !container.querySelector('[data-theme-toggle]'))
    container.insertAdjacentHTML('afterbegin',themeButtonMarkup('theme-toggle-fallback'));
}

setTheme(current);
addControl();
document.addEventListener('click',event=>{
  if(event.target.closest('[data-theme-toggle]'))setTheme(target(),true);
});