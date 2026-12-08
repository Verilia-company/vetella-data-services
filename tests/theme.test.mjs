import test from 'node:test';
import assert from 'node:assert/strict';

function browser(t,initialTheme){
  const descriptors=new Map();
  const restore=key=>{
    descriptors.set(key,Object.getOwnPropertyDescriptor(globalThis,key));
    t.after(()=>{
      const original=descriptors.get(key);
      if(original)Object.defineProperty(globalThis,key,original);
      else delete globalThis[key];
    });
  };
  const storage=new Map(initialTheme?[["vetella-theme",initialTheme]]:[]);
  const attributes={},label={textContent:''},logoImage={src:'/assets/vetella-logo.svg'};
  let iconMarkup='',inserted='',click;
  const button={
    setAttribute:(name,value)=>{attributes[name]=value;},
    querySelector:selector=>selector==='svg'?{set outerHTML(value){iconMarkup=value;}}:selector==='[data-theme-label]'?label:null
  };
  const logo={insertAdjacentHTML:(_position,markup)=>{inserted=markup;}};
  const header={querySelector:selector=>selector==='.logo'?logo:null};
  const document={
    documentElement:{dataset:{}},
    querySelector:selector=>selector==='.header'?header:null,
    querySelectorAll:selector=>selector==='[data-theme-toggle]'?[button]:selector==='img[src*="vetella-logo."]'?[logoImage]:[],
    addEventListener:(type,handler)=>{if(type==='click')click=handler;}
  };
  restore('document');restore('localStorage');
  Object.defineProperty(globalThis,'document',{value:document,configurable:true});
  Object.defineProperty(globalThis,'localStorage',{value:{
    getItem:key=>storage.get(key)??null,
    setItem:(key,value)=>storage.set(key,value)
  },configurable:true});
  return {document,storage,attributes,label,logoImage,get inserted(){return inserted;},get iconMarkup(){return iconMarkup;},toggle(){click({target:{closest:()=>button}});}};
}

test('theme defaults to light and toggle persists a dark choice',async t=>{
  const view=browser(t);
  await import('../public/assets/theme.js?theme-toggle-test');
  assert.equal(view.document.documentElement.dataset.theme,'light');
  assert.match(view.inserted,/Dark theme/);
  assert.equal(view.logoImage.src,'/assets/vetella-logo.webp');
  view.toggle();
  assert.equal(view.document.documentElement.dataset.theme,'dark');
  assert.equal(view.storage.get('vetella-theme'),'dark');
  assert.equal(view.attributes['aria-label'],'Switch to light theme');
  assert.equal(view.label.textContent,'Light theme');
  assert.equal(view.logoImage.src,'/assets/vetella-logo.svg');
  assert.match(view.iconMarkup,/svg/);
});

test('theme preference is restored on another page load',async t=>{
  const view=browser(t,'light');
  await import('../public/assets/theme.js?theme-persistence-test');
  assert.equal(view.document.documentElement.dataset.theme,'light');
  assert.match(view.inserted,/Dark theme/);
  assert.equal(view.attributes['aria-label'],'Switch to dark theme');
  assert.equal(view.logoImage.src,'/assets/vetella-logo.webp');
});

test('an explicitly saved dark preference overrides the light default',async t=>{
  const view=browser(t,'dark');
  await import('../public/assets/theme.js?theme-dark-preference-test');
  assert.equal(view.document.documentElement.dataset.theme,'dark');
  assert.match(view.inserted,/Light theme/);
  assert.equal(view.logoImage.src,'/assets/vetella-logo.svg');
});