import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registrationDevice,registrationPush} from '../public/assets/workspace-push.js';
import {hydrate} from '../public/assets/contributor-state.js';
const key=Uint8Array.from([1,2,3]);
const sub={endpoint:'test',options:{applicationServerKey:key},toJSON:()=>({endpoint:'test'})};
let current, enabled, requests, saves, choice;
const worker={active:true,pushManager:{getSubscription:async()=>current,subscribe:async()=>sub}};
const api=async(_,input)=>{
  if(input.operation==='enable'){saves++;return {};}
  return {configured:true,publicKey:'AQID',enabled};
};
const setup=permission=>{
  current=null;enabled=false;requests=saves=0;
  globalThis.window={PushManager:{},Notification:{}};
  globalThis.Notification={permission,requestPermission:async()=>{requests++;return 'granted';}};
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{userAgent:'Chrome',serviceWorker:{getRegistration:async()=>worker,register:async()=>worker}}});
};
test('only a matching, enabled subscription suppresses the offer',async()=>{
  setup('granted');
  current=sub;enabled=true;
  assert.equal((await registrationDevice(api)).mode,'active');
  current=null;
  assert.equal((await registrationDevice(api)).mode,'offer');
  current=sub;enabled=false;
  assert.equal((await registrationDevice(api)).mode,'offer');
  setup('denied');
  assert.equal((await registrationDevice(api)).mode,'blocked');
  navigator.userAgent='iPhone';
  assert.equal((await registrationDevice(api)).mode,'install');
  setup('default');delete window.PushManager;
  assert.equal((await registrationDevice(api)).mode,'unsupported');
});
test('registration waits for a tap, allows skipping, and saves opt-in once',async()=>{
  setup('default');
  const email='qa@example.org';
  hydrate({user:{email},data:{}});
  let shown=0;
  globalThis.document={querySelector:s=>s.startsWith('link')?{}:null,body:{append(){}},createElement:()=>{
    const nodes={};let done;
    return {setAttribute(){},querySelector:s=>nodes[s]??={},remove(){},
      addEventListener:(name,fn)=>{if(name==='close')done=fn;},close:()=>done(),
      showModal(){
        shown++;
        assert.match(nodes['#registration-body'].textContent,/payout/);
        assert.equal(requests,0);
        nodes[choice].onclick();
      }};
  }};
  choice='[data-skip]';await registrationPush(api,email,true);
  assert.equal(requests,0);assert.equal(saves,0);
  choice='[data-enable]';await registrationPush(api,email,true);
  assert.equal(requests,1);assert.equal(saves,1);
  current=sub;enabled=true;Notification.permission='granted';
  await registrationPush(api,email,true);
  assert.equal(shown,2);
});
