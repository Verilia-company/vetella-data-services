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
ol.how{margin:0;padding:0;list-style:none;display:grid;gap:12px;counter-reset:s}ol.how li{display:grid;grid-template-columns:34px 1fr;gap:10px;align-items:start;counter-increment:s}
ol.how li:before{content:counter(s);width:34px;height:34px;border-radius:50%;background:#eaf1ff;color:var(--blue);font-weight:800;display:grid;place-items:center}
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
.steps{display:flex;gap:6px;margin:4px 0 2px}.steps span{flex:1;height:5px;border-radius:9px;background:#dbe4f2}.steps span.on{background:var(--blue)}
.steplabel{font-size:13px;font-weight:700;color:var(--blue);letter-spacing:.02em}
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
.who{display:flex;align-items:center;gap:12px}.who img,.who .initial{width:44px;height:44px;border-radius:50%;flex:none;object-fit:cover}.who .initial{display:grid;place-items:center;background:#e4ecff;color:var(--blue);font-weight:800;font-size:18px}
.who div{flex:1;min-width:0;display:grid}.who small{color:var(--quiet);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.who button{padding:8px 12px;font-size:14px}
.intro h1{font-size:30px}.intro p{margin-top:6px}form.panel{gap:18px}
.field small{font-weight:400;color:var(--quiet);font-size:13.5px}.field input,.field select{min-height:52px;font-size:17px}
.phone{display:flex;align-items:stretch;border:1px solid #cbd7e7;border-radius:12px;background:white;overflow:hidden}.phone:focus-within{border-color:var(--blue);box-shadow:0 0 0 4px #174fd21f}
.phone span{display:flex;align-items:center;padding:0 12px;background:#f1f5fb;color:#30455f;font-weight:700;border-right:1px solid #dfe7f2;white-space:nowrap}
.phone input{border:none!important;box-shadow:none!important;border-radius:0;min-width:0}
.agree{display:flex;gap:12px;align-items:flex-start;font-size:15px;line-height:1.5;font-weight:500}.agree input{width:22px;height:22px;flex:none;margin-top:1px;accent-color:var(--blue)}
.agree a{color:var(--blue);font-weight:650}.agree.optional{color:var(--quiet);font-size:14px}.fine{text-align:center;color:var(--quiet);font-size:13.5px}
.invalid input:not([type=checkbox]),.invalid select,.invalid .phone{border-color:var(--red)!important}.invalid .phone input{border:none!important}.hint-error{display:block;color:#a0201c;font-size:13.5px;font-weight:650}.hint-error:empty{display:none}
.agree.invalid input{outline:2px solid var(--red);outline-offset:2px}
[hidden]{display:none!important}`;
const brand=(light)=>'<div class="brand"'+(light?' style="color:white;margin:0"':'')+'><img src="/assets/workspace-192.png" width="30" height="30" alt="">Vetella AI Data Services</div>';

export function mountVoice(node,{call,signIn,google:startGoogle,lang,guest,newcomer,onboard,switchAccount}){
  const root=node.shadowRoot||node.attachShadow({mode:'open'});
  const wanted=languageOf(lang)?.code||'',embedded=guest?inAppBrowser():null;
  let context=null,profile={native:wanted,dialect:'',gender:'',age:'',others:[]},otherDialect='';
  let mic=null,take=null,result=null,busy=false,release=null,unlisten=null;
  const show=(body,bar='')=>{root.innerHTML='<style>'+styles+'</style><main>'+body+'</main>'+bar;window.scrollTo?.(0,0);};
  const $=s=>root.querySelector(s);
  const steps=n=>'<div class="steps">'+[1,2,3,4,5].map(i=>'<span class="'+(i<=n?'on':'')+'"></span>').join('')+'</div><p class="steplabel">Step '+n+' of 5 · '+['About you','Language profile','Microphone check','Read aloud','Consent and send'][n-1]+'</p>';
  async function closeMic(){const m=mic;mic=null;unlisten?.();unlisten=null;release?.();release=null;await m?.close().catch(()=>{});}
  function freeTake(){if(result?.url)URL.revokeObjectURL(result.url);take=null;result=null;}

  let contact={name:newcomer?.name||'',country:'',phone:''};
  function about(){
    if(!contact.country)contact.country=guessCountry(Intl.DateTimeFormat().resolvedOptions().timeZone,navigator.languages||[]);
    const first=(contact.name||'').trim().split(/\s+/)[0],code=dialCodes[countries[contact.country]];
    const suggested=contact.country?'<optgroup label="Suggested"><option value="'+html(contact.country)+'" selected>'+html(contact.country)+'</option></optgroup>':'';
    const docs=agreements.map(([,,title,url])=>'<a href="'+url+'" target="_blank" rel="noopener">'+html(title.replace(/^Workspace consent$/,'workspace terms').replace(/^(Data handling|Privacy) policy$/,m=>m.toLowerCase()))+'</a>');
    show(brand()+steps(1)+
      '<section class="panel"><div class="who">'+(newcomer.image?'<img src="'+html(newcomer.image)+'" alt="" referrerpolicy="no-referrer">':'<span class="initial">'+html((first||newcomer.email||'?')[0].toUpperCase())+'</span>')+
      '<div><b>Signed in with Google</b><small>'+html(newcomer.email)+'</small></div><button type="button" data-switch-account>Not you?</button></div></section>'+
      '<form class="panel" data-contact novalidate><div class="intro"><h1>'+(first?'Welcome, '+html(first):'Welcome')+'</h1>'+
      '<p class="sub">Three quick details so we can reach you when a client needs a voice like yours.</p></div>'+
      '<label class="field" data-f="name">Your full name<input type="text" name="name" value="'+html(contact.name)+'" autocomplete="name" maxlength="80" required><small>As it appears on your ID, for payments and contracts.</small><span class="hint-error" data-hint></span></label>'+
      '<label class="field" data-f="country">Country you live in<select name="country" autocomplete="country-name" required>'+(contact.country?'':'<option value="">Choose your country…</option>')+suggested+
        '<optgroup label="All countries">'+Object.keys(countries).filter(c=>dialCodes[countries[c]]).map(c=>'<option value="'+html(c)+'">'+html(c)+'</option>').join('')+'</optgroup></select><span class="hint-error" data-hint></span></label>'+
      '<div class="field" data-f="phone"><label for="phone">WhatsApp number</label><div class="phone"><span data-dial>'+(code?'+'+code:'+')+'</span>'+
        '<input id="phone" name="phone" type="tel" inputmode="tel" autocomplete="tel-national" maxlength="26" placeholder="'+(code==='256'?'772 123456':'Phone number')+'" value="'+html(contact.phone)+'"></div>'+
        '<small>We’ll WhatsApp or call you here when a project matches your voice. No calls for anything else.</small><span class="hint-error" data-hint></span></div>'+
      '<label class="agree" data-f="agree"><input type="checkbox" name="agree"><span>I agree to Vetella’s '+docs[0]+', '+docs[1]+' and '+docs[2]+'.</span></label>'+
      '<label class="agree optional"><input type="checkbox" name="analytics"><span>Help improve Vetella by sharing anonymous usage data. Optional.</span></label>'+
      '<p class="error" data-error role="alert"></p><button class="primary" type="submit">Continue →</button>'+
      '<p class="fine">About 5 minutes in total · Remove your profile at any time</p></form>');
  }
  function readContact(){
    const d=new FormData($('[data-contact]'));
    contact={name:String(d.get('name')||'').trim(),country:String(d.get('country')||''),phone:String(d.get('phone')||'').trim()};
    return d;
  }
  function contactErrors(d){
    const e={};
    if(!meaningful(contact.name)||contact.name.length<2)e.name='Enter your full name.';
    if(!countries[contact.country])e.country='Choose the country you live in.';
    const phone=fullPhone(contact.phone,contact.country);
    if(!contact.phone)e.phone='Enter your WhatsApp or phone number.';
    else if(!phoneLooksRight(phone,contact.country))e.phone='That number doesn’t look complete. Check it and try again.';
    if(!d.get('agree'))e.agree='Tick the box to agree before continuing.';
    return e;
  }
  async function saveContact(){
    const d=readContact(),errors=contactErrors(d),button=$('[data-contact] [type=submit]');
    for(const f of root.querySelectorAll('[data-f]')){const m=errors[f.dataset.f];f.classList.toggle('invalid',!!m);const h=f.querySelector('[data-hint]');if(h)h.textContent=m||'';}
    $('[data-error]').textContent=errors.agree||'';
    const firstBad=root.querySelector('.invalid input,.invalid select');
    if(Object.keys(errors).length){firstBad?.focus();return;}
    button.disabled=true;button.textContent='Saving…';
    try{
      await onboard({name:contact.name,country:contact.country,phone:fullPhone(contact.phone,contact.country),analytics:d.get('analytics')?'yes':'',
        ...Object.fromEntries(agreements.map(([key])=>[key,policyVersion]))});
      newcomer=null;load();
    }catch(e){button.disabled=false;button.textContent='Continue →';$('[data-error]').textContent=e.message||'We couldn’t save your details. Try again.';}
  }
  function landing(){
    const focus=languageOf(wanted);
    show('<section class="hero">'+brand(true)+'<span class="kicker">Calling native speakers</span>'+
      '<h1>'+(focus?html(focus.name)+' speakers wanted':'Your voice, in your language')+'</h1>'+
      '<p>Vetella connects native speakers with AI voice and speech projects. Join our voice talent pool: build a short language profile and record a 2-minute reading from your phone.</p>'+
      '<div class="greetings">'+voiceLanguages.map(l=>'<span class="'+(l.code===wanted?'on':'')+'">'+html(l.greeting)+' · '+html(l.name)+'</span>').join('')+'</div>'+
      (embedded?'<div class="inapp"><b>Open this page in '+(embedded.android?'Chrome':'Safari or Chrome')+' to sign up</b><span>Google sign-in doesn’t work inside '+html(embedded.app)+'’s built-in browser.'+
        (embedded.android?'':' Tap ••• or the share icon, then <b>Open in browser</b>.')+'</span>'+
        (embedded.android?'<a class="google" href="'+html(chromeIntent(location.href))+'">Open in Chrome</a>':'')+'<button type="button" class="copy" data-copy-link>Copy link</button></div>'
       :'<a class="google" href="'+html(signIn)+'" data-google>'+google+'Sign up with Google</a>')+
      '<p class="error" data-error role="alert" style="color:#ffd2cf"></p><small>Free to join · About 5 minutes · Just your phone and a quiet room</small></section>'+
      '<section class="panel"><h2>How it works</h2><ol class="how">'+
      '<li><div><b>Sign up with Google</b><p class="sub">Then add your name, country and WhatsApp or phone number.</p></div></li>'+
      '<li><div><b>Build your language profile</b><p class="sub">Your native language and dialect, age range and other languages you speak.</p></div></li>'+
      '<li><div><b>Read a short script aloud</b><p class="sub">1½ to 3 minutes in your language. We record full-quality audio straight from your phone.</p></div></li>'+
      '<li><div><b>We listen and get in touch</b><p class="sub">When a client project needs a voice like yours, we contact you with the details and terms before you agree to anything.</p></div></li></ol></section>'+
      '<section class="panel"><h2>Languages we’re recruiting</h2><div class="langs">'+voiceLanguages.map(l=>'<div class="lang'+(l.code===wanted?' on':'')+'"><b>'+html(l.name)+'</b><small>'+(l.dialects?l.dialects.length+' dialects':'Native speakers')+'</small></div>').join('')+'</div></section>');
  }
  function fail(message,retry='load'){
    show(brand()+'<div class="panel"><h1>Something went wrong</h1><p class="sub">'+html(message)+'</p><button class="primary" data-go="'+retry+'">Try again</button></div>');
  }
  async function load(){
    show(brand()+'<div class="panel"><p class="sub">Loading your voice profile…</p></div>');
    try{context=await call({op:'context'});}catch(e){return fail(e.message);}
    if(context.role==='client')return show(brand()+'<div class="panel"><h1>Use a contributor account</h1><p class="sub">Voice profiles belong to contributor accounts. You’re signed in as '+html(context.contact?.email)+', which is a client account.</p><a class="button primary" href="/auth?next=%2Fworkspace%2Fvoice%3Fstart%3D1&amp;choose=google">Use another Google account</a></div>');
    if(context.role==='admin')return show(brand()+'<div class="panel"><h1>Voice talent</h1><p class="sub">You’re signed in as an administrator. Share <b>'+html(shareUrl(wanted))+'</b> to invite native speakers, and review their recordings in the voice talent list.</p><a class="button primary" href="/workspace/voices">Open voice talent list</a></div>');
    if(context.role!=='contributor')return location.assign('/auth?next='+encodeURIComponent('/workspace/voice?start=1'+(wanted?'&lang='+wanted:'')));
    if(context.voice){
      const v=context.voice;profile={native:v.native,dialect:v.dialect||'',gender:v.gender,age:v.age,others:v.others||[]};
      const l=languageOf(v.native);
      if(l?.dialects&&v.dialect&&!l.dialects.includes(v.dialect)){otherDialect=v.dialect.replace(/^Other · /,'');profile.dialect=OTHER;}
      return saved();
    }
    if(!context.recording)return show(brand()+'<div class="panel"><h1>Voice recording opens soon</h1><p class="sub">We’re getting the recording studio ready. Please come back later today.</p><a class="button" href="/workspace">Open my workspace</a></div>');
    language();
  }
  function saved(note=''){
    const v=context.voice,l=languageOf(v.native),[label,detail]=statusText[v.status]||statusText.New;
    show(brand()+(note?'<div class="panel done"><div class="mark">✓</div><h1>'+html(note)+'</h1><p class="sub">We’ll contact you by phone, WhatsApp or email when your voice matches a client project.</p></div>':'')+
      '<div class="panel"><div class="quality"><h2 style="flex:1">Your voice profile</h2><span class="badge">'+html(label)+'</span></div><p class="sub">'+html(detail)+'</p>'+
      '<dl><dt>Native language</dt><dd>'+html(l?.name)+(v.dialect?' · '+html(v.dialect):'')+'</dd><dt>Gender</dt><dd>'+html(v.gender)+'</dd><dt>Age range</dt><dd>'+html(v.age)+'</dd>'+
      (v.others?.length?'<dt>Also speaks</dt><dd>'+html(v.others.join(', '))+'</dd>':'')+'<dt>Recording</dt><dd>'+clock(Number(v.seconds))+' · lossless'+(v.quality?.label?' · '+html(v.quality.label)+' quality':'')+'</dd>'+
      '<dt>Recorded</dt><dd>'+html(new Date(v.updated).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}))+'</dd></dl>'+
      '<div data-player><button data-play>▶ Play my recording</button></div>'+
      '<div class="actions two"><button data-go="language">Record again</button><button data-share>Invite speakers</button></div>'+
      '<button class="danger" data-remove>Remove my voice profile</button><p class="error" data-error></p></div>'+
      '<a class="button" style="margin-top:14px;width:100%" href="/workspace">Open my workspace</a>');
  }
  function language(){
    const l=languageOf(profile.native);
    show(brand()+steps(2)+'<div class="panel"><h1>Your language profile</h1><p class="sub">Contact: '+html(context.contact?.name)+' · '+html(context.contact?.phone||'no phone yet')+' · '+html(context.contact?.email)+
      ' · <a href="/workspace/profile">Edit</a></p></div>'+
      '<form class="panel" data-profile novalidate><fieldset><legend>What is your native language?</legend><div class="langs">'+
      voiceLanguages.map(x=>'<label class="lang"><input type="radio" name="native" value="'+x.code+'"'+(x.code===profile.native?' checked':'')+'><b>'+html(x.name)+'</b><small>'+html(x.greeting)+'</small></label>').join('')+'</div></fieldset>'+
      (l?.dialects?'<label class="field">Your '+html(l.name)+' dialect<select name="dialect"><option value="">Choose your dialect…</option>'+l.dialects.map(d=>'<option'+(d===profile.dialect?' selected':'')+'>'+html(d)+'</option>').join('')+
        '<option value="'+OTHER+'"'+(profile.dialect===OTHER?' selected':'')+'>Other</option></select></label>'+
        '<label class="field"'+(profile.dialect===OTHER?'':' hidden')+' data-other>Which dialect?<input type="text" name="otherDialect" maxlength="50" value="'+html(otherDialect)+'" placeholder="For example: Kuwaiti, Lyon, Neapolitan"></label>':'')+
      '<fieldset><legend>Gender</legend><div class="chips">'+genders.map(g=>'<label class="chip"><input type="radio" name="gender" value="'+html(g)+'"'+(g===profile.gender?' checked':'')+'>'+html(g)+'</label>').join('')+'</div></fieldset>'+
      '<fieldset><legend>Age range</legend><div class="chips">'+ages.map(a=>'<label class="chip"><input type="radio" name="age" value="'+html(a)+'"'+(a===profile.age?' checked':'')+'>'+html(a)+'</label>').join('')+'</div></fieldset>'+
      '<fieldset><legend>Other languages you speak fluently <span class="sub">(optional)</span></legend><div class="chips" data-others>'+
      profile.others.map(o=>'<span class="tag">'+html(o)+'<button type="button" data-drop="'+html(o)+'" aria-label="Remove '+html(o)+'">×</button></span>').join('')+'</div>'+
      '<div class="row"><input list="voice-languages" data-add placeholder="Type a language" maxlength="60"><button type="button" data-add-language style="flex:none">Add</button></div>'+
      '<datalist id="voice-languages">'+allLanguages.map(x=>'<option value="'+html(x)+'">').join('')+'</datalist></fieldset>'+
      '<p class="error" data-error></p><button class="primary" type="submit">Continue →</button></form>');
  }
  function readProfile(){
    const form=$('[data-profile]'),data=new FormData(form);
    profile.native=data.get('native')||'';profile.gender=data.get('gender')||'';profile.age=data.get('age')||'';
    profile.dialect=data.get('dialect')||'';otherDialect=String(data.get('otherDialect')||'').trim();
  }
  const cleaned=()=>cleanVoice({...profile,dialect:profile.dialect===OTHER?'Other · '+otherDialect:profile.dialect},allLanguages);
  function microphone(){
    show(brand()+steps(3)+'<div class="panel"><h1>Get ready to record</h1><ul class="tips">'+
      '<li><b>Find a quiet room.</b> Close the windows and switch off fans, TV and music.</li>'+
      '<li><b>Hold your phone a hand’s width</b> (15–20 cm) from your mouth, a little below it.</li>'+
      '<li><b>Turn on Do Not Disturb</b> so calls and messages don’t interrupt you.</li>'+
      '<li><b>Keep the phone still</b> and don’t cover the bottom edge, where the microphone is.</li></ul>'+
      (supported()?'<button class="primary" data-mic>Allow microphone</button>':'<p class="warn">This browser can’t record. Open this page in Chrome or Safari.</p>')+
      '<div data-checks hidden><div class="check"><span class="dot" data-room-dot></span><span data-room>Checking your room… stay quiet for 3 seconds</span></div>'+
      '<div class="check" style="margin-top:10px"><span class="dot" data-voice-dot></span><span data-voice>Now say: “Hello, my name is …”</span></div><div class="meter" style="margin-top:8px"><i data-meter></i></div>'+
      '<p class="warn" data-processing hidden>Your browser is changing the sound. For the best recording, open this page in Chrome or Safari.</p></div>'+
      '<p class="error" data-error></p><div class="actions two"><button data-go="language">← Back</button><button class="primary" data-go="read" data-continue disabled>Continue</button></div></div>');
  }
  async function startMic(){
    const error=$('[data-error]');error.textContent='';
    $('[data-mic]').disabled=true;
    try{mic=await openMicrophone();}
    catch(e){
      $('[data-mic]').disabled=false;
      error.textContent=e.name==='NotAllowedError'?'Microphone access was blocked. Tap the lock or settings icon next to the address, allow the microphone, then try again.':
        e.name==='NotFoundError'?'No microphone was found on this device.':'The microphone could not start. Close other apps that use it and try again.';
      return;
    }
    $('[data-mic]').hidden=true;$('[data-checks]').hidden=false;$('[data-processing]').hidden=!mic.processing;
    const room=[],start=Date.now();let voiceSeen=false,loud=false,roomDone=false;
    const off=mic.listen(chunk=>{
      const {db,peak}=level(chunk),meter=$('[data-meter]');
      if(meter)meter.style.width=Math.max(0,Math.min(100,(db+60)/60*100))+'%';
      if(Date.now()-start<3200){room.push(db);return;}
      if(!roomDone){roomDone=true;
        const sorted=room.sort((a,b)=>a-b),noise=sorted[Math.floor(sorted.length/2)]??-120;
        const [cls,text]=noise<-55?['good','Your room is quiet']:noise<-45?['warn','A little background noise. Fine, but quieter is better']:['bad','Your room is noisy. Move somewhere quieter if you can'];
        $('[data-room-dot]').className='dot '+cls;$('[data-room]').textContent=text;$('[data-continue]').disabled=false;
      }
      if(peak>.98)loud=true;
      if(db>-38)voiceSeen=true;
      if(voiceSeen){
        const [cls,text]=loud?['warn','Some sounds are very loud. Hold the phone a little further away']:['good','We can hear you clearly'];
        $('[data-voice-dot]').className='dot '+cls;$('[data-voice]').textContent=text;
      }
    });
    unlisten=off;
  }
  function read(){
    const s=scripts[profile.native];
    show(brand()+steps(4)+'<div class="panel"><p class="sub">Read the story below at your normal pace, as if telling it to a friend. Keep your natural accent. If you stumble, just carry on. Read for at least '+clock(minSeconds)+'; recording stops at '+clock(maxSeconds)+'.</p></div>'+
      '<article class="panel script" lang="'+html(profile.native)+'" dir="'+s.dir+'"><h2>'+html(s.title)+'</h2>'+s.paragraphs.map(p=>'<p>'+html(p)+'</p>').join('')+'</article>'+
      '<p class="error" data-error style="margin-top:12px"></p>',
      '<div class="bar"><div class="in"><button class="rec" data-record aria-label="Start recording">REC</button><div><div class="time"><span data-time>0:00</span><small data-hint>Tap REC and start reading</small><span>'+clock(maxSeconds)+'</span></div>'+
      '<div class="track"><i data-progress style="width:0"></i><b style="left:'+(minSeconds/maxSeconds*100)+'%"></b></div><div class="meter"><i data-meter></i></div></div></div></div>');
    unlisten?.();unlisten=null;
    if(mic?.alive())unlisten=mic.listen(chunk=>{const m=$('[data-meter]');if(m)m.style.width=Math.max(0,Math.min(100,(level(chunk).db+60)/60*100))+'%';});
  }
  async function record(){
    const button=$('[data-record]'),error=$('[data-error]');
    if(take){finish();return;}
    error.textContent='';button.disabled=true;
    try{if(!mic?.alive())mic=await openMicrophone();}
    catch{button.disabled=false;error.textContent='The microphone could not start. Allow it and try again.';return;}
    unlisten?.();unlisten=null;
    for(const n of [3,2,1]){root.querySelector('.count')?.remove();root.append(Object.assign(document.createElement('div'),{className:'count',textContent:n}));await new Promise(r=>setTimeout(r,800));}
    root.querySelector('.count')?.remove();
    release=await keepAwake();
    let seconds=0;
    take=mic.record((chunk,elapsed)=>{
      seconds=elapsed;const {db}=level(chunk);
      $('[data-meter]').style.width=Math.max(0,Math.min(100,(db+60)/60*100))+'%';
      $('[data-time]').textContent=clock(elapsed);$('[data-progress]').style.width=Math.min(100,elapsed/maxSeconds*100)+'%';
      $('[data-hint]').textContent=elapsed<minSeconds?'Keep reading…':'Tap ■ when you finish';
      if(elapsed>=maxSeconds)finish();
    });
    take.rate=mic.rate;take.seconds=()=>seconds;
    button.disabled=false;button.classList.add('on');button.textContent='';button.setAttribute('aria-label','Stop recording');
    const away=()=>{if(document.hidden&&take){document.removeEventListener('visibilitychange',away);discard('Recording stopped because you left the page. Keep this page open while you read.');}};
    document.addEventListener('visibilitychange',away);take.away=away;
  }
  function discard(message){
    if(take){document.removeEventListener('visibilitychange',take.away);take.stop();}
    take=null;release?.();release=null;read();$('[data-error]').textContent=message;
  }
  async function finish(){
    if(!take||busy)return;
    const current=take,seconds=current.seconds();document.removeEventListener('visibilitychange',current.away);
    if(seconds<minSeconds-1)return discard('That recording was '+clock(seconds)+'. Read for at least '+clock(minSeconds)+' — tap REC to start again.');
    busy=true;const chunks=current.stop(),rate=current.rate;take=null;release?.();release=null;
    await closeMic();
    show(brand()+steps(4)+'<div class="panel"><h2>Preparing your recording…</h2><progress data-encode max="1" value="0"></progress><p class="sub">Making a lossless copy of your recording. This takes a few seconds.</p></div>');
    try{
      const samples=toInt16(chunks);chunks.length=0;
      const quality=analyze(samples,rate),bytes=await encodeFlac(samples,rate,{onProgress:p=>{const bar=$('[data-encode]');if(bar)bar.value=p;}});
      const blob=new Blob([bytes],{type:'audio/flac'});
      result={blob,rate,quality:{...quality,processing:false},url:URL.createObjectURL(blob),seconds:samples.length/rate};
    }catch{busy=false;read();$('[data-error]').textContent='Your recording could not be prepared. Please record again.';return;}
    busy=false;review();
  }
  function review(){
    const q=result.quality;
    show(brand()+steps(4)+'<div class="panel"><h1>Listen to your recording</h1><audio controls src="'+result.url+'"></audio>'+
      '<div class="quality"><b>Recording quality</b><span class="badge '+html(q.label.split(' ')[0])+'">'+html(q.label)+'</span></div>'+
      '<div class="stats"><div><b>'+clock(q.seconds)+'</b>length</div><div><b>'+(q.speechDb<-38?'Quiet':q.clipped>2?'Too loud':'Good')+'</b>voice level</div><div><b>'+(q.noiseDb<=-55?'Low':q.noiseDb<=-45?'Some':'High')+'</b>background noise</div></div>'+
      (q.notes.length?'<div class="warn">'+q.notes.map(html).join('<br>')+'</div>':'')+
      '<div class="actions two"><button data-again>Record again</button><button class="primary" data-go="consent"'+(q.blocked?' disabled':'')+'>Continue</button></div></div>');
  }
  function consent(){
    const l=languageOf(profile.native),c=cleaned();
    show(brand()+steps(5)+'<div class="panel"><h1>Send your voice profile</h1><dl><dt>Native language</dt><dd>'+html(l.name)+(c.dialect?' · '+html(c.dialect):'')+'</dd><dt>Gender</dt><dd>'+html(c.gender)+'</dd><dt>Age range</dt><dd>'+html(c.age)+'</dd>'+
      (c.others.length?'<dt>Also speaks</dt><dd>'+html(c.others.join(', '))+'</dd>':'')+'<dt>Recording</dt><dd>'+clock(result.seconds)+' · '+html(result.quality.label)+' quality · '+(result.blob.size/1048576).toFixed(1)+' MB</dd></dl>'+
      '<label class="consent"><input type="checkbox" data-consent><span>I agree that Vetella may store this recording and my language profile, have its team listen to and evaluate my voice, share the recording with clients who are choosing voices for a project, and contact me by phone, WhatsApp or email when my voice may meet a client’s requirements. Vetella will ask for my separate agreement, with the project terms, before my voice is used in any project. I can remove my voice profile at any time.</span></label>'+
      '<div data-sending hidden><p class="sub" data-sending-text>Sending your recording…</p><progress data-upload max="1" value="0"></progress></div>'+
      '<p class="error" data-error></p><div class="actions two"><button data-go="review">← Back</button><button class="primary" data-send disabled>Send my voice</button></div></div>');
  }
  async function send(){
    if(busy)return;busy=true;
    const error=$('[data-error]'),button=$('[data-send]');error.textContent='';button.disabled=true;$('[data-sending]').hidden=false;
    try{
      const slot=await call({op:'upload'});
      await upload(slot.url,slot.headers,result.blob,p=>{const bar=$('[data-upload]');if(bar)bar.value=p;});
      $('[data-sending-text]').textContent='Saving your voice profile…';
      const saved_=await call({op:'save',key:slot.key,consent:true,profile:cleaned(),quality:result.quality});
      context.voice=saved_.voice;busy=false;freeTake();saved('Your voice profile has been added');
    }catch(e){
      busy=false;button.disabled=false;$('[data-sending]').hidden=true;
      error.textContent=(e.message||'Sending failed.')+' Your recording is still here — tap Send to try again.';
    }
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
    if(t.dataset.go==='language'){await closeMic();freeTake();return language();}
    if(t.dataset.go==='read'){return read();}
    if(t.dataset.go==='review')return review();
    if(t.dataset.go==='consent')return consent();
    if(t.hasAttribute('data-mic'))return startMic();
    if(t.hasAttribute('data-record'))return record();
    if(t.hasAttribute('data-again')){freeTake();return read();}
    if(t.hasAttribute('data-send'))return send();
    if(t.hasAttribute('data-play'))return play(t.closest('[data-player]'));
    if(t.hasAttribute('data-share'))return share();
    if(t.hasAttribute('data-drop')){readProfile();profile.others=profile.others.filter(o=>o!==t.dataset.drop);return language();}
    if(t.hasAttribute('data-add-language')){
      readProfile();const value=$('[data-add]').value.trim(),match=allLanguages.find(x=>x.toLowerCase()===value.toLowerCase());
      if(!match){$('[data-error]').textContent='Choose a language from the list.';return;}
      if(!profile.others.includes(match)&&profile.others.length<8)profile.others.push(match);
      return language();
    }
    if(t.hasAttribute('data-remove')){
      if(!confirm('Remove your voice profile and delete your recording?'))return;
      t.disabled=true;
      try{await call({op:'remove'});context.voice=null;profile={native:wanted,dialect:'',gender:'',age:'',others:[]};language();}
      catch(e){t.disabled=false;$('[data-error]').textContent=e.message;}
    }
  });
  root.addEventListener('change',event=>{
    if(event.target.name==='country'&&event.target.closest('[data-contact]')){
      const code=dialCodes[countries[event.target.value]];$('[data-dial]').textContent=code?'+'+code:'+';return;
    }
    if(event.target.name==='native'){readProfile();profile.dialect='';return language();}
    if(event.target.name==='dialect')$('[data-other]')?.toggleAttribute('hidden',event.target.value!==OTHER);
    if(event.target.hasAttribute('data-consent'))$('[data-send]').disabled=!event.target.checked;
  });
  root.addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target.hasAttribute?.('data-add')){event.preventDefault();$('[data-add-language]').click();}});
  root.addEventListener('submit',event=>{
    event.preventDefault();
    if(event.target.hasAttribute('data-contact'))return saveContact();
    readProfile();
    try{cleaned();}catch(e){$('[data-error]').textContent=e.message;return;}
    microphone();
  });
  if(newcomer&&onboard)about();else if(guest)landing();else load();
  return ()=>{void closeMic();freeTake();};
}
