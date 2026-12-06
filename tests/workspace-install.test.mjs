import test from 'node:test';
import assert from 'node:assert/strict';

test('workspace offers install once per sign-in and skips standalone mode',async t=>{
  const storage=new Map();
  const controls=new Map();
  let standalone=false;
  let current;
  let installPage;
  let opened=0;
  const window=new EventTarget();
  const replace=(key,value)=>{
    const original=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true,writable:true});
    t.after(()=>original?Object.defineProperty(globalThis,key,original):delete globalThis[key]);
  };
  replace('window',window);
  replace('navigator',{userAgent:'Test browser'});
  replace('location',{href:'https://example.test/workspace'});
  replace('matchMedia',()=>({matches:standalone}));
  replace('localStorage',{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)});
  replace('document',{
    querySelector:()=>installPage,
    body:{append:element=>{current=element;}},
    createElement:()=>{
      controls.clear();
      const element=new EventTarget();
      Object.assign(element,{
        setAttribute(){},
        querySelector(selector){
          if(!controls.has(selector))controls.set(selector,{});
          return controls.get(selector);
        },
        showModal(){element.open=true;opened++;},
        close(){element.open=false;element.dispatchEvent(new Event('close'));},
        remove(){}
      });
      return element;
    }
  });

  const {offerWorkspaceInstall}=await import('../public/assets/workspace-install.js');
  offerWorkspaceInstall('signed-in-session');
  assert.equal(opened,1);
  assert.equal(controls.get('[data-install]').hidden,true);
  const prompt=new Event('beforeinstallprompt',{cancelable:true});
  prompt.prompt=async()=>{assert.equal(prompt.defaultPrevented,true);};
  prompt.userChoice=Promise.resolve({outcome:'accepted'});
  window.dispatchEvent(prompt);
  assert.equal(controls.get('[data-install]').hidden,false);
  await controls.get('[data-install]').onclick();
  assert.equal(current.open,false);
  offerWorkspaceInstall('signed-in-session');
  assert.equal(opened,1);
  offerWorkspaceInstall('another-sign-in');
  assert.equal(opened,2);
  current.close();
  standalone=true;
  offerWorkspaceInstall('standalone-session');
  assert.equal(opened,2);

  standalone=false;
  const btn={},help={};
  installPage={querySelector:selector=>selector==='[data-install-app]'?btn:help};
  await import('../public/assets/workspace-install.js?installer-page');
  assert.equal(btn.hidden,true);
  const nextPrompt=new Event('beforeinstallprompt',{cancelable:true});
  let prompted=false;
  nextPrompt.prompt=async()=>{prompted=true;};
  nextPrompt.userChoice=Promise.resolve({outcome:'accepted'});
  window.dispatchEvent(nextPrompt);
  assert.equal(btn.hidden,false);
  await btn.onclick();
  assert.equal(prompted,true);
  assert.equal(btn.hidden,true);
  assert.match(help.textContent,/is installed/);
});
