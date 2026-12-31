// Native speaker voice profiles: sign up, language profile, microphone check, read a script, consent and send.
// Recordings are lossless FLAC captured without browser voice processing, sent straight to storage.
import {voiceLanguages,genders,ages,languageOf,minSeconds,maxSeconds,OTHER,cleanVoice} from './voice-options.js';
import {scripts} from './voice-scripts.js';
import {languages as allLanguages,countries,validPhone,meaningful} from './profile-options.js';
import {dialCodes,numberLength} from './dial-codes.js';
import {agreements,policyVersion} from './workspace-consent.js';
import {toInt16,analyze,encodeFlac} from './voice-audio.js';
import {supported,openMicrophone,level,keepAwake,upload} from './voice-recorder.js';

const html=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clock=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
const shareUrl=code=>'https://vetelladata.com/voices'+(code?'?lang='+code:'');
const google='<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
// Google refuses sign-in inside social apps' built-in browsers, so those visitors are sent to their real browser first.
export function inAppBrowser(ua=navigator.userAgent){
  const app=/LinkedInApp/i.test(ua)?'LinkedIn':/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)?'Facebook':/Instagram/i.test(ua)?'Instagram':
    /musical_ly|TikTok|BytedanceWebview/i.test(ua)?'TikTok':/Snapchat/i.test(ua)?'Snapchat':/\bLine\//i.test(ua)?'LINE':/Twitter/i.test(ua)?'X':
    /Android.*; wv\)/i.test(ua)?'this app':null;
  return app?{app,android:/Android/i.test(ua)}:null;
}
export const chromeIntent=url=>{const u=new URL(url);return 'intent://'+u.host+u.pathname+u.search+'#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url='+encodeURIComponent(u.href)+';end';};
// A best guess at where the speaker lives, from the phone's time zone and language, to preselect their country.
const zones={'Africa/Kampala':'UG','Africa/Nairobi':'KE','Africa/Kigali':'RW','Africa/Dar_es_Salaam':'TZ','Africa/Bujumbura':'BI','Africa/Lubumbashi':'CD','Africa/Kinshasa':'CD',
  'Africa/Juba':'SS','Africa/Addis_Ababa':'ET','Africa/Mogadishu':'SO','Africa/Lagos':'NG','Africa/Accra':'GH','Africa/Johannesburg':'ZA','Africa/Lusaka':'ZM','Africa/Harare':'ZW',
  'Africa/Cairo':'EG','Africa/Casablanca':'MA','Africa/Algiers':'DZ','Africa/Tunis':'TN','Asia/Kolkata':'IN','Asia/Calcutta':'IN','Asia/Dubai':'AE','Asia/Riyadh':'SA','Asia/Amman':'JO',
  'Asia/Beirut':'LB','Asia/Baghdad':'IQ','Asia/Qatar':'QA','Asia/Kuwait':'KW','Europe/London':'GB','Europe/Dublin':'IE','Europe/Paris':'FR','Europe/Berlin':'DE','Europe/Vienna':'AT',
  'Europe/Zurich':'CH','Europe/Brussels':'BE','Europe/Madrid':'ES','Europe/Rome':'IT','America/Mexico_City':'MX','America/Bogota':'CO','America/Argentina/Buenos_Aires':'AR',
  'America/Lima':'PE','America/Santiago':'CL','America/New_York':'US','America/Chicago':'US','America/Denver':'US','America/Los_Angeles':'US','America/Toronto':'CA','Australia/Sydney':'AU'};
export function guessCountry(zone,locales=[]){
  const byIso=Object.fromEntries(Object.entries(countries).map(([name,iso])=>[iso,name]));
  const iso=zones[zone]||locales.map(l=>/^[a-z]{2,3}-([A-Z]{2})\b/.exec(l)?.[1]).find(c=>c&&byIso[c]);
  return byIso[iso]||'';
}
// A number in the speaker's own country must have that country's length; other countries' numbers get the general check.
export function phoneLooksRight(phone,country){
  if(!validPhone(phone))return false;
  const iso=countries[country],code=dialCodes[iso],range=numberLength(iso);
  if(!code||!range||!phone.startsWith('+'+code))return true;
  const n=phone.length-1-code.length;
  return n>=range[0]&&n<=range[1];
}
// Turns what the speaker typed into +<country code><number>: a leading 0 is the local trunk prefix and is dropped.
export function fullPhone(typed,country){
  const raw=String(typed||'').replace(/[\s().-]/g,'');
  if(!raw)return '';
  if(raw.startsWith('+'))return raw;
  if(raw.startsWith('00'))return '+'+raw.slice(2);
  const code=dialCodes[countries[country]];
  return code?'+'+code+raw.replace(/^0+/,''):raw;
}
const flag=iso=>String.fromCodePoint(...[...iso].map(c=>127397+c.charCodeAt(0)));
const median=list=>{const s=[...list].sort((a,b)=>a-b);return s[Math.floor(s.length/2)]??-120;};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const meterWidth=db=>Math.max(0,Math.min(100,(db+60)/60*100))+'%';
const micError=e=>e?.name==='NotAllowedError'?'Microphone access is blocked. Allow it in your browser settings, then tap record again.':
  e?.name==='NotFoundError'?'No microphone was found on this device.':'The microphone could not start. Close other apps using it and try again.';
const statusText={New:['Received','Our team will listen to your recording.'],Shortlisted:['Shortlisted','Your voice is on our shortlist for client projects.'],
  Contacted:['Shortlisted','We are in touch about a project. Check your phone and email.'],'Not a fit':['Received','No project matches your voice yet. We keep your profile for new projects.']};
const styles=`
:host{display:block;background:#f4f7fc;color:#122846;min-height:100dvh;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;color-scheme:light;--blue:#174fd2;--navy:#071737;--lime:#d0fa68;--line:#dfe7f2;--quiet:#526780;--red:#d93025}
*{box-sizing:border-box}main{margin:auto;max-width:640px;padding:18px 14px 140px;overflow-wrap:anywhere}h1,h2,h3,p{margin:0}h1{font-size:28px;letter-spacing:-.03em;line-height:1.15}
h2{font-size:19px;letter-spacing:-.01em}h3{font-size:16px}.brand{display:flex;align-items:center;gap:8px;font-weight:700;margin-bottom:14px}.brand img{border-radius:8px}
.panel{background:white;border:1px solid var(--line);border-radius:18px;padding:18px;display:grid;gap:12px;margin-top:14px}.sub{color:var(--quiet);font-size:14px}
.hero{background:radial-gradient(120% 90% at 100% 0,#2457d6 0,#163994 38%,var(--navy) 100%);color:white;border-radius:22px;padding:24px 20px;display:grid;gap:14px;position:relative;overflow:hidden}
.hero h1{font-size:34px}.hero p{color:#dfe9ff}.kicker{color:var(--lime);font-weight:800;letter-spacing:.08em;font-size:13px;text-transform:uppercase}
.greetings{display:flex;flex-wrap:wrap;gap:7px}.greetings span{border:1px solid #5d82df;border-radius:999px;padding:4px 11px;font-size:14px;color:#eaf1ff;background:#ffffff12}
.greetings span.on{background:var(--lime);border-color:var(--lime);color:var(--navy);font-weight:800}
.google{display:flex;align-items:center;justify-content:center;gap:10px;background:white;color:#1f2a44;border-radius:14px;padding:14px;font-weight:750;text-decoration:none;font-size:17px;box-shadow:0 6px 18px #0003}
.hero small{color:#c4d4fb;text-align:center}
.inapp{display:grid;gap:10px;background:#ffffff14;border:1px solid #7c9cf0;border-radius:14px;padding:14px;color:#eaf1ff;font-size:15px}.inapp b{color:white}
.inapp .copy{background:transparent;color:white;border-color:#9db6f5}
ol.how{margin:14px 0 0;padding:0;list-style:none;display:grid;grid-template-columns:repeat(3,1fr);gap:8px;counter-reset:s}
ol.how li{background:white;border:1px solid var(--line);border-radius:16px;padding:12px 10px;display:grid;gap:2px;font-size:13px;color:var(--quiet);counter-increment:s;text-align:center;justify-items:center}
ol.how li:before{content:counter(s);width:26px;height:26px;border-radius:50%;background:#eaf1ff;color:var(--blue);font-weight:800;display:grid;place-items:center;font-size:13px;margin-bottom:4px}ol.how b{color:#122846;font-size:15px}
.langs{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px}.lang{border:1px solid #cbd7e7;border-radius:14px;padding:10px 12px;display:grid;gap:1px;cursor:pointer;background:white;text-align:left;font:inherit;color:inherit}
.lang b{font-size:16px}.lang small{color:var(--quiet)}.lang.on,.lang:has(input:checked){border-color:var(--blue);background:#eef4ff;box-shadow:inset 0 0 0 1px var(--blue)}.lang input{position:absolute;opacity:0;pointer-events:none}
fieldset{border:none;padding:0;margin:0;display:grid;gap:8px}legend{font-weight:750;margin-bottom:8px;padding:0}
.chips{display:flex;flex-wrap:wrap;gap:8px}.chip{display:inline-flex;align-items:center;gap:8px;border:1px solid #cbd7e7;border-radius:999px;padding:8px 14px;font-weight:600;cursor:pointer;background:white;font-size:15px}
.chip:has(input:checked){border-color:var(--blue);background:#eef4ff;color:#123878}.chip input{position:absolute;opacity:0;pointer-events:none}
.tag{display:inline-flex;align-items:center;gap:6px;background:#eef4ff;color:#123878;border-radius:999px;padding:5px 6px 5px 12px;font-size:14px;font-weight:600}.tag button{border:none;background:#d7e4ff;border-radius:50%;width:22px;height:22px;padding:0;font-size:14px;color:#123878}
select,input[type=text],input[list]{width:100%;font:inherit;border:1px solid #cbd7e7;border-radius:12px;padding:11px 12px;background:white;color:inherit}
.field{display:grid;gap:6px;font-weight:650}.row{display:flex;gap:8px}.row>*{flex:1}
button,.button{font:inherit;font-weight:700;border-radius:12px;border:1px solid #cbd7e7;background:white;color:#163c85;padding:11px 16px;cursor:pointer;text-decoration:none;display:inline-flex;justify-content:center;align-items:center;gap:6px}
button.primary,.button.primary{background:var(--blue);border-color:var(--blue);color:white;width:100%;padding:14px;font-size:17px}button:disabled{opacity:.55;cursor:not-allowed}
button.danger{color:#a0201c;border-color:#efc4c1}.actions{display:grid;gap:8px}.actions.two{grid-template-columns:1fr 1fr}
.top{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}.top .brand{margin:0}
.steps{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;list-style:none;margin:0;padding:0}.steps li{display:grid;gap:5px;font-size:12.5px;font-weight:750;color:#8b9bb2;letter-spacing:.02em}
.steps li span{height:5px;border-radius:9px;background:#dbe4f2}.steps li.on,.steps li.past{color:var(--blue)}.steps li.on span,.steps li.past span{background:var(--blue)}
.tips{margin:0;padding-left:20px;display:grid;gap:6px}.check{display:flex;gap:10px;align-items:center;font-weight:600}.dot{width:12px;height:12px;border-radius:50%;background:#c8d3e3;flex:none}
.dot.good{background:#1f9d55}.dot.warn{background:#e2a400}.dot.bad{background:var(--red)}
.meter{height:12px;border-radius:9px;background:#e6edf7;overflow:hidden;position:relative}.meter i{position:absolute;inset:0 auto 0 0;width:0;background:linear-gradient(90deg,#33b36b,#9bd34b 70%,#f0b429 88%,#e5483b);transition:width .08s}
.warn{background:#fff6e5;border:1px solid #f2d39b;color:#6b4a00;border-radius:12px;padding:10px 12px;font-size:14px}
.error{color:#a0201c;font-weight:600}.error:empty{display:none}
.script{font-size:21px;line-height:1.75;display:grid;gap:16px;color:#0f2340}.script h2{font-size:22px}.script[dir=rtl]{font-size:23px}
.bar{position:fixed;left:0;right:0;bottom:0;background:#ffffffee;backdrop-filter:blur(10px);border-top:1px solid var(--line);padding:12px 14px calc(12px + env(safe-area-inset-bottom))}
.bar .in{max-width:640px;margin:auto;display:grid;grid-template-columns:auto 1fr;gap:14px;align-items:center}
.rec{width:64px;height:64px;border-radius:50%;background:var(--red);border:5px solid #fde2e0;padding:0;color:white;font-size:13px}.rec.on{background:white;border-color:var(--red)}
.rec.on:after{content:"";width:20px;height:20px;border-radius:4px;background:var(--red)}
.time{display:flex;justify-content:space-between;font-weight:700;font-variant-numeric:tabular-nums;font-size:15px}.time small{color:var(--quiet);font-weight:600}
.track{height:8px;border-radius:9px;background:#e6edf7;position:relative;margin:6px 0}.track i{position:absolute;inset:0 auto 0 0;background:var(--blue);border-radius:9px}
.track b{position:absolute;top:-3px;width:2px;height:14px;background:#0f2340;left:50%}
.count{position:fixed;inset:0;background:#071737cc;color:white;display:grid;place-items:center;font-size:96px;font-weight:800}
.quality{display:flex;align-items:center;gap:10px}.badge{border-radius:999px;padding:4px 12px;font-weight:800;font-size:14px;background:#e2f6ec;color:#16804a}.badge.Fair{background:#fff4d6;color:#8a5a00}
.badge.Poor,.badge.Not{background:#fde4e2;color:#a0201c}.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.stats div{background:#f4f7fc;border-radius:12px;padding:10px;font-size:13px;color:var(--quiet)}.stats b{display:block;color:#122846;font-size:16px}
audio{width:100%}progress{width:100%;height:10px;accent-color:var(--blue)}
.consent{display:flex;gap:12px;align-items:flex-start;font-size:15px;line-height:1.45;border:1px solid #cbd7e7;border-radius:14px;padding:14px}.consent input{width:22px;height:22px;flex:none;margin-top:2px;accent-color:var(--blue)}
.done{text-align:center;justify-items:center}.mark{width:60px;height:60px;border-radius:50%;background:#e2f6ec;color:#16804a;display:grid;place-items:center;font-size:32px}
dl{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:0;font-size:15px}dt{color:var(--quiet)}dd{margin:0;font-weight:600}
input:focus,select:focus,textarea:focus{outline:none;border-color:var(--blue);box-shadow:0 0 0 4px #174fd21f}
.who{display:flex;align-items:center;gap:10px;background:#f4f7fc;border-radius:999px;padding:5px 6px 5px 5px}.who img,.who .initial{width:30px;height:30px;border-radius:50%;flex:none;object-fit:cover}
.who .initial{display:grid;place-items:center;background:#dfe8ff;color:var(--blue);font-weight:800;font-size:14px}.who small{flex:1;min-width:0;color:#30455f;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
form.panel{gap:20px}.field input,.field select{min-height:50px;font-size:17px}legend{margin-bottom:10px}
.phone{display:flex;align-items:stretch;border:1px solid #cbd7e7;border-radius:12px;background:white;overflow:hidden}.phone:focus-within{border-color:var(--blue);box-shadow:0 0 0 4px #174fd21f}
.cc{position:relative;display:flex;align-items:center;padding:0 26px 0 12px;background:#f1f5fb;border-right:1px solid #dfe7f2;font-weight:700;white-space:nowrap;cursor:pointer;font-size:16px}
.cc:after{content:"";position:absolute;right:11px;top:50%;margin-top:-3px;border:5px solid transparent;border-top-color:#526780}
.cc select{position:absolute;inset:0;opacity:0;width:100%;min-height:0;cursor:pointer;font-size:16px}.phone input{border:none!important;box-shadow:none!important;border-radius:0;min-width:0}
.agree{display:flex;gap:12px;align-items:flex-start;font-size:15px;line-height:1.45;font-weight:500}.agree input{width:22px;height:22px;flex:none;margin-top:0;accent-color:var(--blue)}.agree a{color:var(--blue);font-weight:650}
.invalid input:not([type=checkbox]):not([type=radio]),.invalid select,.invalid .phone{border-color:var(--red)!important}.invalid .phone input,.invalid .cc select{border:none!important}.invalid legend{color:#a0201c}
.hint-error{display:block;color:#a0201c;font-size:13.5px;font-weight:650}.hint-error:empty{display:none}.agree.invalid input{outline:2px solid var(--red);outline-offset:2px}
.row>button{flex:none}[data-dialect]:empty{display:none}
.more summary{cursor:pointer;font-weight:700;color:var(--blue);list-style:none}.more summary::-webkit-details-marker{display:none}.more summary:before{content:"+ "}.more[open] summary:before{content:"− "}
.more summary span{color:var(--quiet);font-weight:500;font-size:14px;margin-left:4px}.more[open]{display:grid;gap:10px}.more .chips:empty{display:none}
button.link{border:none;background:none;padding:6px 4px;color:var(--blue);font-weight:700}button.link.danger{color:#a0201c}button.wide{width:100%}
.tipsrow{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}.tipsrow span{background:white;border:1px solid var(--line);border-radius:999px;padding:5px 10px;font-size:13px;font-weight:650;color:#30455f}
.barnote{max-width:640px;margin:0 auto 8px;background:#fff6e5;border:1px solid #f2d39b;color:#6b4a00;border-radius:10px;padding:7px 10px;font-size:13.5px;font-weight:600}.bar .error{max-width:640px;margin:0 auto 8px;font-size:14px}
.rec:not(.on):after{content:"";width:22px;height:22px;border-radius:50%;background:white}
.count{flex-direction:column;gap:14px;font-size:16px;font-weight:600;display:flex;justify-content:center;align-items:center}.count b{font-size:96px;line-height:1}.count progress{width:60%;max-width:280px}
.facts{display:flex;flex-wrap:wrap;gap:6px}.facts span{background:#f1f5fb;border-radius:999px;padding:4px 11px;font-size:14px;font-weight:650;color:#30455f}
.links{display:flex;justify-content:space-between;align-items:center;gap:10px;padding-top:4px}.links a{color:var(--blue);font-weight:700;text-decoration:none}
[hidden]{display:none!important}`;
const brand=(light)=>'<div class="brand"'+(light?' style="color:white;margin:0"':'')+'><img src="/assets/workspace-192.png" width="30" height="30" alt="">Vetella AI Data Services</div>';

export function mountVoice(node,{call,signIn,google:startGoogle,lang,guest,newcomer,onboard,switchAccount}){
  const root=node.shadowRoot||node.attachShadow({mode:'open'});
  const wanted=languageOf(lang)?.code||'',embedded=guest?inAppBrowser():null;
  let context=null,profile={native:wanted,dialect:'',gender:'',age:'',others:[]},otherDialect='';
  let contact={name:newcomer?.name||'',country:'',phone:''};
  let mic=null,take=null,result=null,busy=false,release=null,unlisten=null;
  const show=(body,bar='')=>{root.innerHTML='<style>'+styles+'</style><main>'+body+'</main>'+bar;window.scrollTo?.(0,0);};
  const $=s=>root.querySelector(s);
  // Three steps in all: who you are, the recording, then listen back and send.
  const head=(n,back)=>'<header class="top">'+brand()+(back?'<button type="button" class="link" data-go="'+back+'">← Back</button>':'')+'</header>'+
    '<ol class="steps" aria-label="Step '+n+' of 3">'+['You','Record','Send'].map((x,i)=>'<li class="'+(i+1<n?'past':i+1===n?'on':'')+'"><span></span>'+x+'</li>').join('')+'</ol>';
  async function closeMic(){const m=mic;mic=null;unlisten?.();unlisten=null;release?.();release=null;await m?.close().catch(()=>{});}
  function freeTake(){if(result?.url)URL.revokeObjectURL(result.url);take=null;result=null;}

  function landing(){
    const focus=languageOf(wanted);
    show('<section class="hero">'+brand(true)+'<span class="kicker">Calling native speakers</span>'+
      '<h1>'+(focus?html(focus.name)+' speakers wanted':'Your voice, in your language')+'</h1>'+
      '<p>Record a short reading from your phone. We’ll contact you when a client project needs a voice like yours.</p>'+
      '<div class="greetings">'+voiceLanguages.map(l=>'<span class="'+(l.code===wanted?'on':'')+'">'+html(l.greeting)+' · '+html(l.name)+'</span>').join('')+'</div>'+
      (embedded?'<div class="inapp"><b>Open this page in '+(embedded.android?'Chrome':'Safari or Chrome')+' to sign up</b><span>Google sign-in doesn’t work inside '+html(embedded.app)+'’s built-in browser.'+
        (embedded.android?'':' Tap ••• or the share icon, then <b>Open in browser</b>.')+'</span>'+
        (embedded.android?'<a class="google" href="'+html(chromeIntent(location.href))+'">Open in Chrome</a>':'')+'<button type="button" class="copy" data-copy-link>Copy link</button></div>'
       :'<a class="google" href="'+html(signIn)+'" data-google>'+google+'Sign up with Google</a>')+
      '<p class="error" data-error role="alert" style="color:#ffd2cf"></p><small>Free · About 5 minutes · Just your phone</small></section>'+
      '<ol class="how"><li><b>Sign up</b>with Google</li><li><b>Read aloud</b>2–3 minutes</li><li><b>Get matched</b>to client projects</li></ol>');
  }
  function fail(message,retry='load'){
    show(brand()+'<div class="panel"><h1>Something went wrong</h1><p class="sub">'+html(message)+'</p><button class="primary" data-go="'+retry+'">Try again</button></div>');
  }
  const soon=()=>show(brand()+'<div class="panel"><h1>Voice recording opens soon</h1><p class="sub">Please come back later today.</p><a class="button" href="/workspace">Open my workspace</a></div>');
  async function load(){
    show(brand()+'<div class="panel"><p class="sub">Loading…</p></div>');
    try{context=await call({op:'context'});}catch(e){return fail(e.message);}
    if(context.role==='client')return show(brand()+'<div class="panel"><h1>Use a contributor account</h1><p class="sub">'+html(context.contact?.email)+' is a client account. Voice profiles need a contributor account.</p><a class="button primary" href="/auth?next=%2Fworkspace%2Fvoice%3Fstart%3D1&amp;choose=google">Use another Google account</a></div>');
    if(context.role==='admin')return show(brand()+'<div class="panel"><h1>Voice talent</h1><p class="sub">Share <b>'+html(shareUrl(wanted))+'</b> to invite native speakers.</p><a class="button primary" href="/workspace/voices">Open voice talent list</a></div>');
    if(context.role!=='contributor')return location.assign('/auth?next='+encodeURIComponent('/workspace/voice?start=1'+(wanted?'&lang='+wanted:'')));
    if(context.voice){
      const v=context.voice;profile={native:v.native,dialect:v.dialect||'',gender:v.gender,age:v.age,others:v.others||[]};
      const l=languageOf(v.native);
      if(l?.dialects&&v.dialect&&!l.dialects.includes(v.dialect)){otherDialect=v.dialect.replace(/^Other · /,'');profile.dialect=OTHER;}
      return saved();
    }
    if(!context.recording)return soon();
    about();
  }

  // Step 1: contact details (new speakers only) and the language profile, on one screen.
  const chip=(name,value,label,on,extra='')=>'<label class="chip"'+extra+'><input type="radio" name="'+name+'" value="'+html(value)+'"'+(on?' checked':'')+'>'+html(label)+'</label>';
  const dial=country=>{const iso=countries[country],code=dialCodes[iso];return code?flag(iso)+' +'+code:'Country';};
  function dialectField(){
    const l=languageOf(profile.native);
    if(!l?.dialects)return '';
    return '<label class="field" data-f="dialect">'+html(l.name)+' dialect<select name="dialect"><option value="">Choose…</option>'+l.dialects.map(d=>'<option'+(d===profile.dialect?' selected':'')+'>'+html(d)+'</option>').join('')+
      '<option value="'+OTHER+'"'+(profile.dialect===OTHER?' selected':'')+'>Other</option></select>'+
      '<input type="text" name="otherDialect" maxlength="50" value="'+html(otherDialect)+'" placeholder="Name your dialect"'+(profile.dialect===OTHER?'':' hidden')+'><span class="hint-error" data-hint></span></label>';
  }
  const others=()=>profile.others.map(o=>'<span class="tag">'+html(o)+'<button type="button" data-drop="'+html(o)+'" aria-label="Remove '+html(o)+'">×</button></span>').join('');
  function about(){
    const fresh=!!newcomer;
    if(fresh&&!contact.country)contact.country=guessCountry(Intl.DateTimeFormat().resolvedOptions().timeZone,navigator.languages||[]);
    const first=String(fresh?contact.name:context?.contact?.name||'').trim().split(/\s+/)[0];
    const docs=agreements.map(([,,title,url])=>'<a href="'+url+'" target="_blank" rel="noopener">'+html({'Workspace consent':'terms','Data handling policy':'data policy','Privacy policy':'privacy policy'}[title]||title)+'</a>');
    show(head(1,'')+'<form class="panel" data-about novalidate>'+
      (fresh?'<div class="who">'+(newcomer.image?'<img src="'+html(newcomer.image)+'" alt="" referrerpolicy="no-referrer">':'<span class="initial">'+html((first||newcomer.email||'?')[0].toUpperCase())+'</span>')+
        '<small>'+html(newcomer.email)+'</small><button type="button" class="link" data-switch-account>Not you?</button></div>':'')+
      '<h1>'+(first?'Welcome, '+html(first):'Your voice profile')+'</h1>'+
      (fresh?'<label class="field" data-f="name">Full name<input type="text" name="name" value="'+html(contact.name)+'" autocomplete="name" maxlength="80" placeholder="As on your ID"><span class="hint-error" data-hint></span></label>'+
        '<div class="field" data-f="phone"><label for="phone">Country and WhatsApp number</label><div class="phone"><label class="cc"><span data-dial>'+dial(contact.country)+'</span>'+
        '<select name="country" aria-label="Country you live in" autocomplete="country-name">'+(contact.country?'':'<option value="" selected>Choose your country</option>')+
        Object.keys(countries).filter(c=>dialCodes[countries[c]]).map(c=>'<option value="'+html(c)+'"'+(c===contact.country?' selected':'')+'>'+flag(countries[c])+' '+html(c)+' +'+dialCodes[countries[c]]+'</option>').join('')+'</select></label>'+
        '<input id="phone" name="phone" type="tel" inputmode="tel" autocomplete="tel-national" maxlength="26" placeholder="'+(contact.country==='Uganda'?'772 123456':'Phone number')+'" value="'+html(contact.phone)+'"></div><span class="hint-error" data-hint></span></div>':'')+
      '<fieldset data-f="native"><legend>Native language</legend><div class="chips">'+voiceLanguages.map(x=>chip('native',x.code,x.name,x.code===profile.native,' title="'+html(x.greeting)+'"')).join('')+'</div><span class="hint-error" data-hint></span></fieldset>'+
      '<div data-dialect>'+dialectField()+'</div>'+
      '<fieldset data-f="gender"><legend>Gender</legend><div class="chips">'+genders.map(g=>chip('gender',g,g,g===profile.gender)).join('')+'</div><span class="hint-error" data-hint></span></fieldset>'+
      '<fieldset data-f="age"><legend>Age</legend><div class="chips">'+ages.map(a=>chip('age',a,a,a===profile.age)).join('')+'</div><span class="hint-error" data-hint></span></fieldset>'+
      '<details class="more"'+(profile.others.length?' open':'')+'><summary>Other languages you speak <span>optional</span></summary><div class="chips" data-others>'+others()+'</div>'+
        '<div class="row"><input list="voice-languages" data-add placeholder="Type a language" maxlength="60"><button type="button" data-add-language>Add</button></div><span class="hint-error" data-add-error></span>'+
        '<datalist id="voice-languages">'+allLanguages.map(x=>'<option value="'+html(x)+'">').join('')+'</datalist></details>'+
      (fresh?'<label class="agree" data-f="agree"><input type="checkbox" name="agree"><span>I agree to Vetella’s '+docs[0]+', '+docs[1]+' and '+docs[2]+'.</span></label>':'')+
      '<p class="error" data-error role="alert"></p><button class="primary" type="submit">Continue to recording</button></form>');
  }
  function readForm(){
    const d=new FormData($('[data-about]'));
    profile.native=String(d.get('native')||'');profile.gender=String(d.get('gender')||'');profile.age=String(d.get('age')||'');
    profile.dialect=String(d.get('dialect')||'');otherDialect=String(d.get('otherDialect')||'').trim();
    if(newcomer)contact={name:String(d.get('name')||'').trim(),country:String(d.get('country')||''),phone:String(d.get('phone')||'').trim()};
    return d;
  }
  function errorsFor(d){
    const e={},l=languageOf(profile.native);
    if(newcomer){
      if(!meaningful(contact.name)||contact.name.length<2)e.name='Enter your full name.';
      if(!countries[contact.country])e.phone='Choose your country.';
      else if(!contact.phone)e.phone='Enter your WhatsApp number.';
      else if(!phoneLooksRight(fullPhone(contact.phone,contact.country),contact.country))e.phone='That number looks incomplete.';
    }
    if(!l)e.native='Choose your native language.';
    else if(l.dialects&&!profile.dialect)e.dialect='Choose your dialect.';
    else if(profile.dialect===OTHER&&otherDialect.length<2)e.dialect='Name your dialect.';
    if(!profile.gender)e.gender='Choose one.';
    if(!profile.age)e.age='Choose your age range.';
    if(newcomer&&!d.get('agree'))e.agree='Tick the box to agree.';
    return e;
  }
  async function submitAbout(){
    if(busy)return;
    const d=readForm(),errors=errorsFor(d),button=$('[data-about] [type=submit]'),error=$('[data-error]');
    for(const f of root.querySelectorAll('[data-f]')){const m=errors[f.dataset.f];f.classList.toggle('invalid',!!m);const h=f.querySelector('[data-hint]');if(h)h.textContent=m||'';}
    error.textContent=errors.agree||'';
    if(Object.keys(errors).length){root.querySelector('.invalid')?.scrollIntoView?.({block:'center',behavior:'smooth'});root.querySelector('.invalid input:not([type=radio]),.invalid select')?.focus({preventScroll:true});return;}
    try{cleaned();}catch(e){error.textContent=e.message;return;}
    if(newcomer){
      busy=true;button.disabled=true;button.textContent='Saving…';
      try{
        await onboard({name:contact.name,country:contact.country,phone:fullPhone(contact.phone,contact.country),...Object.fromEntries(agreements.map(([key])=>[key,policyVersion]))});
        newcomer=null;context=await call({op:'context'});
      }catch(e){busy=false;button.disabled=false;button.textContent='Continue to recording';error.textContent=e.message||'We couldn’t save your details. Try again.';return;}
      busy=false;
      if(!context.recording)return soon();
    }
    if(result&&result.native===profile.native)return listen();
    freeTake();recordStep();
  }
  const cleaned=()=>cleanVoice({...profile,dialect:profile.dialect===OTHER?'Other · '+otherDialect:profile.dialect},allLanguages);

  // Step 2: the script with the recorder underneath. The countdown doubles as the room check.
  function recordStep(){
    const s=scripts[profile.native];
    show(head(2,'about')+'<div class="tipsrow"><span>🤫 Quiet room</span><span>📱 15 cm away</span><span>🔕 Do not disturb</span></div>'+
      '<article class="panel script" lang="'+html(profile.native)+'" dir="'+s.dir+'"><h2>'+html(s.title)+'</h2>'+s.paragraphs.map(p=>'<p>'+html(p)+'</p>').join('')+'</article>',
      '<div class="bar"><p class="barnote" data-note hidden></p><p class="error" data-error></p><div class="in"><button class="rec" data-record aria-label="Start recording"'+(supported()?'':' disabled')+'></button><div>'+
      '<div class="time"><span data-time>0:00</span><small data-hint>'+(supported()?'Tap and read at your normal pace':'Open this page in Chrome or Safari to record')+'</small><span>'+clock(maxSeconds)+'</span></div>'+
      '<div class="track"><i data-progress style="width:0"></i><b style="left:'+(minSeconds/maxSeconds*100)+'%"></b></div><div class="meter"><i data-meter></i></div></div></div></div>');
  }
  const note=text=>{const n=$('[data-note]');if(n){n.textContent=text;n.hidden=!text;}};
  async function record(){
    if(take){finish();return;}
    const button=$('[data-record]'),error=$('[data-error]');
    error.textContent='';button.disabled=true;
    try{if(!mic?.alive())mic=await openMicrophone();}
    catch(e){button.disabled=false;error.textContent=micError(e);return;}
    const room=[];unlisten?.();unlisten=mic.listen(chunk=>{room.push(level(chunk).db);const m=$('[data-meter]');if(m)m.style.width=meterWidth(level(chunk).db);});
    const overlay=Object.assign(document.createElement('div'),{className:'count'});root.append(overlay);
    for(const n of [3,2,1]){overlay.innerHTML='<b>'+n+'</b><small>Stay quiet for a moment…</small>';await sleep(900);}
    overlay.remove();unlisten?.();unlisten=null;
    const noisy=median(room)>-45;
    note(mic.processing?'Your browser is changing the sound. Chrome or Safari record best.':noisy?'There’s some background noise. A quieter spot gives a better result.':'');
    release=await keepAwake();
    let seconds=0,loud=0;
    take=mic.record((chunk,elapsed)=>{
      seconds=elapsed;const {db,peak}=level(chunk);
      $('[data-meter]').style.width=meterWidth(db);
      $('[data-time]').textContent=clock(elapsed);$('[data-progress]').style.width=Math.min(100,elapsed/maxSeconds*100)+'%';
      $('[data-hint]').textContent=elapsed<minSeconds?'Keep reading…':'Tap ■ when you finish';
      if(peak>.98&&++loud===8)note('Too loud. Hold the phone a little further away.');
      if(elapsed>=maxSeconds)finish();
    });
    take.rate=mic.rate;take.seconds=()=>seconds;
    button.disabled=false;button.classList.add('on');button.setAttribute('aria-label','Stop recording');
    const away=()=>{if(document.hidden&&take){document.removeEventListener('visibilitychange',away);discard('Recording stopped because you left the page. Keep it open while you read.');}};
    document.addEventListener('visibilitychange',away);take.away=away;
  }
  function discard(message){
    if(take){document.removeEventListener('visibilitychange',take.away);take.stop();}
    take=null;release?.();release=null;recordStep();$('[data-error]').textContent=message;
  }
  async function finish(){
    if(!take||busy)return;
    const current=take,seconds=current.seconds();document.removeEventListener('visibilitychange',current.away);
    if(seconds<minSeconds-1)return discard('That was '+clock(seconds)+'. Read for at least '+clock(minSeconds)+', then stop.');
    busy=true;const chunks=current.stop(),rate=current.rate;take=null;release?.();release=null;
    await closeMic();
    const overlay=Object.assign(document.createElement('div'),{className:'count',innerHTML:'<small>Preparing your recording…</small><progress max="1" value="0"></progress>'});root.append(overlay);
    try{
      const samples=toInt16(chunks);chunks.length=0;
      const quality=analyze(samples,rate),bytes=await encodeFlac(samples,rate,{onProgress:p=>{overlay.querySelector('progress').value=p;}});
      const blob=new Blob([bytes],{type:'audio/flac'});
      result={blob,rate,native:profile.native,quality:{...quality,processing:false},url:URL.createObjectURL(blob),seconds:samples.length/rate};
    }catch{busy=false;recordStep();$('[data-error]').textContent='Your recording could not be prepared. Please record again.';return;}
    busy=false;listen();
  }

  // Step 3: listen back, agree and send, on one screen.
  function listen(){
    const q=result.quality;
    show(head(3,'')+'<div class="panel"><div class="quality"><h1 style="flex:1">Listen back</h1><span class="badge '+html(q.label.split(' ')[0])+'">'+html(q.label)+'</span></div>'+
      '<audio controls src="'+result.url+'"></audio>'+
      '<p class="facts"><span>'+clock(q.seconds)+'</span><span>'+(q.speechDb<-38?'Quiet voice':q.clipped>2?'Too loud':'Clear voice')+'</span><span>'+(q.noiseDb<=-55?'Low noise':q.noiseDb<=-45?'Some noise':'Noisy')+'</span></p>'+
      (q.notes.length?'<p class="warn">'+q.notes.map(html).join('<br>')+'</p>':'')+
      (q.blocked?'<button class="primary" data-again>Record again</button>':
        '<label class="consent"><input type="checkbox" data-consent><span>Vetella may keep and evaluate this recording, share it with clients choosing voices, and contact me about matching projects. My voice is only used in a project after I agree to its terms. I can remove it at any time.</span></label>'+
        '<p class="error" data-error></p><button class="primary" data-send disabled>Send my voice</button><button class="link" data-again>Record again</button>')+'</div>');
  }
  async function send(){
    if(busy)return;busy=true;
    const error=$('[data-error]'),button=$('[data-send]');error.textContent='';button.disabled=true;button.textContent='Sending…';
    try{
      const slot=await call({op:'upload'});
      await upload(slot.url,slot.headers,result.blob,p=>{button.textContent='Sending… '+Math.round(p*100)+'%';});
      button.textContent='Saving…';
      const done=await call({op:'save',key:slot.key,consent:true,profile:cleaned(),quality:result.quality});
      context.voice=done.voice;busy=false;freeTake();saved(true);
    }catch(e){
      busy=false;button.disabled=false;button.textContent='Send my voice';
      error.textContent=(e.message||'Sending failed.')+' Your recording is still here. Tap Send to try again.';
    }
  }
  function saved(fresh=false){
    const v=context.voice,l=languageOf(v.native),[label,detail]=statusText[v.status]||statusText.New;
    const facts=[l?.name+(v.dialect?' · '+v.dialect.replace(/^Other · /,''):''),v.gender,v.age,clock(Number(v.seconds))+' recording'].concat(v.others?.length?['Also '+v.others.join(', ')]:[]);
    show(brand()+(fresh?'<div class="panel done"><div class="mark">✓</div><h1>You’re in the voice pool</h1><p class="sub">We’ll WhatsApp you when a project matches your voice.</p></div>':'')+
      '<div class="panel"><div class="quality"><h2 style="flex:1">Your voice profile</h2><span class="badge">'+html(label)+'</span></div>'+
      '<p class="facts">'+facts.map(f=>'<span>'+html(f)+'</span>').join('')+'</p>'+(fresh?'':'<p class="sub">'+html(detail)+'</p>')+
      '<div data-player><button class="wide" data-play>▶ Play my recording</button></div>'+
      '<div class="actions two"><button data-go="about">Record again</button><button data-share>Invite speakers</button></div>'+
      '<div class="links"><a href="/workspace">Open my workspace</a><button class="link danger" data-remove>Remove my profile</button></div><p class="error" data-error></p></div>');
  }
  async function play(holder){
    holder.innerHTML='<p class="sub">Loading…</p>';
    try{const {url}=await call({op:'audio'});holder.innerHTML='<audio controls autoplay src="'+html(url)+'"></audio>';}
    catch(e){holder.innerHTML='<p class="error">'+html(e.message||'Could not load your recording.')+'</p>';}
  }
  async function share(){
    const url=shareUrl(profile.native),text='Native '+(languageOf(profile.native)?.name||'language')+' speakers: join the Vetella voice talent pool.';
    try{if(navigator.share)await navigator.share({title:'Vetella voice talent',text,url});else{await navigator.clipboard.writeText(url);$('[data-share]').textContent='Link copied';}}catch{}
  }
  root.addEventListener('click',async event=>{
    const g=event.target.closest('[data-google]');
    if(g&&startGoogle){
      event.preventDefault();if(g.getAttribute('aria-busy'))return;
      g.setAttribute('aria-busy','true');g.lastChild.textContent='Opening Google…';
      // Straight to Google's account picker; the account page is only the fallback.
      try{await startGoogle();}
      catch(e){g.removeAttribute('aria-busy');g.lastChild.textContent='Sign up with Google';$('[data-error]').textContent=(e.message||'Google sign-in could not start.')+' Try again.';}
      return;
    }
    const t=event.target.closest('button,[data-go]');if(!t)return;
    if(t.hasAttribute('data-switch-account')){t.disabled=true;await switchAccount?.();return;}
    if(t.hasAttribute('data-copy-link')){
      try{await navigator.clipboard.writeText(location.href);t.textContent='Link copied: paste it in your browser';}
      catch{t.textContent=location.href;}
      return;
    }
    if(t.dataset.go==='load')return load();
    if(t.dataset.go==='about'){if(take)discard('');await closeMic();return about();}
    if(t.hasAttribute('data-record'))return record();
    if(t.hasAttribute('data-again')){freeTake();return recordStep();}
    if(t.hasAttribute('data-send'))return send();
    if(t.hasAttribute('data-play'))return play(t.closest('[data-player]'));
    if(t.hasAttribute('data-share'))return share();
    if(t.hasAttribute('data-drop')){profile.others=profile.others.filter(o=>o!==t.dataset.drop);$('[data-others]').innerHTML=others();return;}
    if(t.hasAttribute('data-add-language')){
      const input=$('[data-add]'),value=input.value.trim(),match=allLanguages.find(x=>x.toLowerCase()===value.toLowerCase()),hint=$('[data-add-error]');
      if(!match){hint.textContent='Choose a language from the list.';return;}
      hint.textContent='';input.value='';
      if(!profile.others.includes(match)&&profile.others.length<8)profile.others.push(match);
      $('[data-others]').innerHTML=others();return;
    }
    if(t.hasAttribute('data-remove')){
      if(!confirm('Remove your voice profile and delete your recording?'))return;
      t.disabled=true;
      try{await call({op:'remove'});context.voice=null;profile={native:wanted,dialect:'',gender:'',age:'',others:[]};about();}
      catch(e){t.disabled=false;$('[data-error]').textContent=e.message;}
    }
  });
  // An error clears as soon as it is being fixed: while typing, not on leaving the field, so the page never moves under a tap.
  const settle=t=>{const field=t.closest('[data-f]');if(!field?.classList.contains('invalid'))return;field.classList.remove('invalid');const h=field.querySelector('[data-hint]');if(h)h.textContent='';if(t.name==='agree')$('[data-error]').textContent='';};
  root.addEventListener('input',event=>{if(event.target.matches('input[type=text],input[type=tel]'))settle(event.target);});
  root.addEventListener('change',event=>{
    const t=event.target,field=t.closest('[data-f]');
    if(!t.matches('input[type=text],input[type=tel]')&&t.name!=='native')settle(t);
    if(t.name==='country'){$('[data-dial]').textContent=dial(t.value);return;}
    if(t.name==='native'){profile.native=t.value;profile.dialect='';otherDialect='';$('[data-dialect]').innerHTML=dialectField();field.classList.remove('invalid');field.querySelector('[data-hint]').textContent='';return;}
    if(t.name==='dialect'){const other=root.querySelector('[name=otherDialect]');other.hidden=t.value!==OTHER;if(!other.hidden)other.focus();}
    if(t.hasAttribute('data-consent'))$('[data-send]').disabled=!t.checked;
  });
  root.addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target.hasAttribute?.('data-add')){event.preventDefault();$('[data-add-language]').click();}});
  root.addEventListener('submit',event=>{event.preventDefault();submitAbout();});
  if(newcomer&&onboard)about();else if(guest)landing();else load();
  return ()=>{void closeMic();freeTake();};
}
