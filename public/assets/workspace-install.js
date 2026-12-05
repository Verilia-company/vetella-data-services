let installEvent;
let dialog;
const offeredKey='vetella.workspace.install-session';
let offeredInPage;
window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault();
  installEvent=event;
  if(dialog)showInstallAction();
});
window.addEventListener('appinstalled',()=>{
  installEvent=null;
  dialog?.close();
});
if('serviceWorker' in navigator)navigator.serviceWorker.register('/workspace-sw.js').catch(()=>{});

function showInstallAction(){
  const button=dialog.querySelector('[data-install]');
  button.hidden=!installEvent;
  dialog.querySelector('p').textContent=installEvent
    ? 'Add Vetella to your home screen to open your workspace directly.'
    : /iPhone|iPad|iPod/i.test(navigator.userAgent) || navigator.platform==='MacIntel' && navigator.maxTouchPoints>1
      ? 'Open this page in Safari. Tap Share, then Add to Home Screen.'
      : 'Open your browser menu and choose Install app or Add to Home screen. If you opened Vetella inside another app, open it in Chrome or Edge first.';
}

export function offerWorkspaceInstall(sessionId){
  const url=new URL(location.href);
  if(url.searchParams.get('welcome')==='contributor'){
    url.searchParams.delete('welcome');
    history.replaceState(history.state,'',url);
  }
  if(dialog || !sessionId || matchMedia('(display-mode: standalone)').matches || navigator.standalone)return;
  if(offeredInPage===sessionId)return;
  try {
    if(localStorage.getItem(offeredKey)===sessionId)return;
    localStorage.setItem(offeredKey,sessionId);
  } catch {
    // Install guidance remains available when the browser blocks storage.
  }
  offeredInPage=sessionId;
  dialog=document.createElement('dialog');
  dialog.className='workspace-install';
  dialog.setAttribute('aria-labelledby','install-title');
  dialog.innerHTML='<h2 id="install-title">Install Vetella Workspace</h2><p></p><button type="button" class="button primary" data-install>Install workspace</button> <button type="button" class="button outline" data-close>Maybe later</button>';
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  dialog.querySelector('[data-install]').onclick=async()=>{
    const event=installEvent;
    if(!event)return;
    installEvent=null;
    const current=dialog;
    showInstallAction();
    try{
      await event.prompt();
      await event.userChoice;
      if(current.open)current.close();
    }catch{
      if(dialog===current)showInstallAction();
    }
  };
  dialog.addEventListener('close',()=>{dialog.remove();dialog=null;},{once:true});
  document.body.append(dialog);
  showInstallAction();
  dialog.showModal();
}
