import test from 'node:test';
import assert from 'node:assert/strict';
import {bindDraft,clearFormDraft,readDraft,writeDraft,forgetSessionDrafts} from '../public/assets/tab-drafts.js';

function storage(){
  const store={};
  Object.defineProperties(store,{
    getItem:{value:key=>store[key]??null},
    setItem:{value:(key,value)=>{store[key]=value;}},
    removeItem:{value:key=>{delete store[key];}}
  });
  globalThis.sessionStorage=store;
  return store;
}
function fixture(){
  const events={};
  const elements=['answer','feedback','otp','password','file','id','paymentAccountNumber','mobileMoneyNumber','analytics'].map(name=>({
    name,tagName:'INPUT',value:'',type:({answer:'checkbox',id:'hidden',file:'file',password:'password'})[name]||'text',checked:false,closest:()=>null
  }));
  elements[0].value='yes';
  return {elements,dataset:{},matches:()=>true,closest:()=>null,querySelector:()=>null,
    addEventListener:(name,fn)=>{events[name]=fn;},input:()=>events.input({target:elements[1]}),reset:()=>events.reset()};
}
test('a pending form stays isolated by member and task and clears after success or reset',()=>{
 const store=storage();
 const key=['apply','one','task1'];
 const first=fixture();bindDraft(first,key);
 first.elements[0].checked=true;
 first.elements[1].value='unfinished';
 for(const field of first.elements.slice(2))field.value='never-stored';
 first.input();
 assert.ok(!JSON.stringify(store).includes('never-stored'));
 for(const parts of [['apply','two','task1'],['apply','one','task2']]){
   const other=fixture();bindDraft(other,parts);assert.equal(other.elements[1].value,'');
 }
 const retry=fixture();bindDraft(retry,key);
 assert.equal(retry.elements[1].value,'unfinished');
 assert.equal(retry.elements[0].checked,true);
 clearFormDraft(retry);
 assert.equal(Object.keys(store).length,0);
 retry.elements[1].value='another';retry.input();retry.reset();
 assert.equal(Object.keys(store).length,0);
});
test('expired, invalid and unavailable storage never stops form entry',t=>{
 const store=storage();
 writeDraft(['old'],'stale');
 const now=Date.now();
 t.mock.method(Date,'now',()=>now+86400001);
 assert.equal(readDraft(['old']),null);
 assert.equal(Object.keys(store).length,0);
 globalThis.sessionStorage={getItem(){return '{';},setItem(){throw Error('quota');}};
 assert.equal(readDraft(['broken']),null);
 assert.equal(writeDraft(['blocked'],'value'),false);
});
test('sign-out removes drafts but preserves unrelated tab preferences',()=>{
 const store=storage();
 store.theme='light';
 store['vetella:task:v1:tester']='test';
 writeDraft(['chat','test'],'example');forgetSessionDrafts();
 assert.deepEqual(Object.keys(store),['theme']);
});
