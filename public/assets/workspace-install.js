let installEvent;
let dialog;
const offeredKey='vetella.workspace.install-session';
let offeredInPage;
const installPage=document.querySelector('[data-install-page]');
const standalone=()=>matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const appleMobile=()=>/iPhone|iPad|iPod/i.test(navigator.userAgent) || navigator.platform==='MacIntel' && navigator.maxTouchPoints>1;
let installedHere=false;
window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault();
  installEvent=event;
  if(dialog)showInstallAction();
  updateInstallPage();
});
window.addEventListener('appinstalled',()=>{
  installEvent=null;
  dialog?.close();
  installedHere=true;
  updateInstallPage();
});
if('serviceWorker' in navigator)navigator.serviceWorker.register('/workspace-sw.js').catch(()=>{});

function updateInstallPage(){
  if(!installPage)return;
  const installed=installedHere || standalone();
  const button=installPage.querySelector('[data-install-app]');
  button.hidden=installed || !installEvent;
  installPage.querySelector('[data-install-help]').textContent=installed
    ? 'Vetella Workspace is installed.'
    : installEvent
      ? 'Tap Install app to add Vetella to this device.'
      : appleMobile()
        ? 'Open this page in Safari. Tap Share, then Add to Home Screen.'
        : 'In Chrome or Edge, open the browser menu and choose Install app or Add to Home Screen.';
}
if(installPage){
  import('./workspace-navigation.js').then(({trackPublicNavigation})=>trackPublicNavigation()).catch(()=>{});
  updateInstallPage();
  installPage.querySelector('[data-install-app]').onclick=async()=>{
    const event=installEvent;
    if(!event)return;
    installEvent=null;
    try{
      await event.prompt();
      installedHere=(await event.userChoice).outcome==='accepted' || installedHere;
    }catch{
      // The browser menu remains available if the prompt cannot open.
    }
    updateInstallPage();
  };
}

function showInstallAction(){
  const button=dialog.querySelector('[data-install]');
  button.hidden=!installEvent;
  dialog.querySelector('p').textContent=installEvent
    ? 'Add Vetella to your home screen to open your workspace directly.'
    : appleMobile()
      ? 'Open this page in Safari. Tap Share, then Add to Home Screen.'
      : 'Open your browser menu and choose Install app or Add to Home screen. If you opened Vetella inside another app, open it in Chrome or Edge first.';
}

export function offerWorkspaceInstall(sessionId){
  const url=new URL(location.href);
  if(url.searchParams.get('welcome')==='contributor'){
    url.searchParams.delete('welcome');
    history.replaceState(history.state,'',url);
  }
  if(dialog || !sessionId || standalone())return;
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

export async function showWorkspaceIcon() {
  const panel=document.createElement('dialog');
  panel.className='workspace-install';
  panel.setAttribute('aria-labelledby','workspace-icon-title');
  panel.innerHTML='<h2 id="workspace-icon-title">Vetella app icon</h2>'+
    '<img class="workspace-icon-preview" width="72" height="72" alt="Latest Vetella app icon" hidden>'+
    '<p role="status">Checking for the latest icon…</p>'+
    '<p>Your device controls when the installed icon refreshes. To get the new icon now, remove the existing Vetella shortcut or app and add it again from your browser.</p>'+
    '<p class="workspace-icon-steps"></p>'+
    '<button type="button" class="button outline">Done</button>';
  const apple=appleMobile();
  panel.querySelector('.workspace-icon-steps').textContent=apple?
    'In Safari, open the workspace, then choose Share → Add to Home Screen.':
    'In Chrome or Edge, open the workspace, then choose Install app or Add to Home screen from the browser menu.';
  panel.querySelector('button').onclick=()=>panel.close();
  panel.addEventListener('close',()=>panel.remove(),{once:true});
  document.body.append(panel);
  panel.showModal();

  const status=panel.querySelector('[role=status]');
  try{
    const response=await fetch('/workspace-manifest.json',{cache:'no-store',credentials:'omit'});
    if(!response.ok)throw Error();
    const {icons}=await response.json();
    const source=icons.find(icon=>icon.sizes==='192x192');
    const url=new URL(source.src,location.origin);
    if(url.origin!==location.origin || url.pathname!=='/assets/workspace-192.png')throw Error();
    if(!panel.open)return;
    const preview=panel.querySelector('img');
    preview.src=url.href;
    await preview.decode();
    preview.hidden=false;
    status.textContent='Latest icon available.';
  }catch{
    status.textContent='Could not load the latest icon preview.';
  }
}
