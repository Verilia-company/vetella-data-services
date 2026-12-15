import {navigationPath} from './navigation-path.js';
import {api} from './workspace-cloud.js';
import {auth} from './studio-cloud.js';

const storageKey='vetella.navigation';
const timeout=30*60*1000;
let lastPage,session;
let browserSession;

function nextVisit(account,now){
  try{browserSession=JSON.parse(sessionStorage.getItem(storageKey))??browserSession;}catch{}
  if(!browserSession || browserSession.account!==account || now-browserSession.at>=timeout ||
     now<browserSession.at || browserSession.sequence>=1000){
    browserSession={account,id:crypto.randomUUID(),sequence:0};
  }
  browserSession.at=now;
  browserSession.sequence++;
  try{sessionStorage.setItem(storageKey,JSON.stringify(browserSession));}catch{}
  return {id:browserSession.id,sequence:browserSession.sequence};
}

export function trackNavigation(pathname,{install=false}={}){
  const path=install?null:navigationPath(pathname);
  if(!install && (!path || document.visibilityState!=='visible'))return;
  const now=Date.now();
  if(path && lastPage?.path===path && now-lastPage.at<timeout)return;
  if(path)lastPage={path,at:now};

  const standalone=!install && (matchMedia('(display-mode: standalone)').matches || navigator.standalone===true);
  session??=auth.getSession();
  return Promise.resolve(session).then(current=>{
    const account=current.data?.user?.id;
    if(current.error || !account)return;
    const {id,sequence}=nextVisit(account+'/'+(current.data.session?.id??''),now);
    return api('navigation-event',{id,sequence,path,standalone},current);
  }).catch(()=>{
    session=undefined;
    if(lastPage?.path===path && lastPage.at===now)lastPage=undefined;
  });
}

export function trackPublicNavigation(){
  const visit=()=>trackNavigation(location.pathname);
  visit();
  // A tab opened in the background is recorded when it becomes visible.
  document.addEventListener('visibilitychange',visit);
  window.addEventListener('pageshow',event=>{
    if(event.persisted){lastPage=undefined;visit();}
  });
}

window.addEventListener('appinstalled',event=>{
  if(event.isTrusted)trackNavigation(null,{install:true});
});
