let installEvent;
let dialog;
window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault();
  installEvent=event;
  if(dialog)showInstallAction();
});
window.addEventListener('appinstalled',()=>dialog?.close());
if('serviceWorker' in navigator)navigator.serviceWorker.register('/workspace-sw.js').catch(()=>{});

function showInstallAction(){
  const button=dialog.querySelector('[data-install]');
  button.hidden=!installEvent;
  dialog.querySelector('p').textContent=installEvent
    ? 'Add Vetella to your home screen to open your workspace directly.'
    : /iPhone|iPad|iPod/i.test(navigator.userAgent) || navigator.platform==='MacIntel' && navigator.maxTouchPoints>1
      ? 'In Safari, tap Share, then Add to Home Screen.'
      : 'In your browser menu, choose Install app or Add to Home screen if available.';
}

export function offerWorkspaceInstall(){
  const url=new URL(location.href);
  if(url.searchParams.get('welcome')!=='contributor')return;
  url.searchParams.delete('welcome');
  history.replaceState(history.state,'',url);
  if(matchMedia('(display-mode: standalone)').matches || navigator.standalone || !matchMedia('(pointer: coarse)').matches)return;
  dialog=document.createElement('dialog');
  dialog.className='workspace-install';
  dialog.setAttribute('aria-labelledby','install-title');
  dialog.innerHTML='<h2 id="install-title">Install Vetella Workspace</h2><p></p><button type="button" class="button primary" data-install>Install workspace</button> <button type="button" class="button outline" data-close>Continue to dashboard</button>';
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  dialog.querySelector('[data-install]').onclick=async()=>{
    const event=installEvent;
    if(!event)return;
    installEvent=null;
    try{await event.prompt();await event.userChoice;dialog.close();}
    catch{showInstallAction();}
  };
  dialog.addEventListener('close',()=>{dialog.remove();dialog=null;},{once:true});
  document.body.append(dialog);
  showInstallAction();
  dialog.showModal();
}
