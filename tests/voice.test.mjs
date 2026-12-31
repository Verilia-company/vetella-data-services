import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {encodeFlac,analyze,toInt16} from '../public/assets/voice-audio.js';
import {cleanVoice,voiceLanguages,scriptId} from '../public/assets/voice-options.js';
import {scripts} from '../public/assets/voice-scripts.js';
import {languages} from '../public/assets/profile-options.js';
import {signedUrl,presign,readStreamInfo} from '../server/voice-storage.mjs';
import {voiceAction,purgeVoices,cleanQuality} from '../server/voice.mjs';
import {voiceCard,voiceArtwork} from '../server/voice-card.mjs';
import {toCsv,matches} from '../public/assets/voice-review.js';

const config={endpoint:'https://br-x.storage.example.neon.tech',keyId:'nak_test',secret:'nsk_test',region:'eu-central-1',bucket:'voice-profiles'};
const key='voices/0f8fad5b-d9cb-469f-a165-70867728950e.flac';
function speech(seconds,rate=48000){
  const x=new Int16Array(Math.round(seconds*rate));let seed=3;
  const rnd=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
  for(let i=0;i<x.length;i++){const t=i/rate,talk=Math.floor(t/1.2)%3!==2;
    x[i]=Math.round((rnd()-.5)*40+(talk?7000*Math.sin(2*Math.PI*190*t)*Math.sin(2*Math.PI*2.5*t)+(rnd()-.5)*600:0));}
  return x;
}
const hasFfmpeg=(()=>{try{execFileSync('ffmpeg',['-version'],{stdio:'ignore'});return true;}catch{return false;}})();

test('FLAC output is lossless and its header describes the stream',async()=>{
  const x=speech(3.3);x.fill(0,48000,52000);x[60000]=32767;x[60001]=-32768;
  const flac=await encodeFlac(x,48000,{pause:()=>Promise.resolve()});
  assert.deepEqual(readStreamInfo(flac.subarray(0,42)),{flac:true,rate:48000,channels:1,bits:16,samples:x.length,seconds:3.3});
  assert.ok(flac.length<x.length*2*.8,'compresses speech');
  if(!hasFfmpeg)return;
  const dir=mkdtempSync(join(tmpdir(),'flac-'));
  try{
    writeFileSync(join(dir,'a.flac'),flac);
    execFileSync('ffmpeg',['-v','error','-y','-i',join(dir,'a.flac'),'-f','s16le','-acodec','pcm_s16le',join(dir,'a.raw')]);
    const back=new Int16Array(readFileSync(join(dir,'a.raw')).buffer.slice(0));
    assert.equal(back.length,x.length);assert.ok(back.every((v,i)=>v===x[i]),'decodes to identical samples');
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test('16-bit conversion clamps and the quality check blocks short or silent takes',()=>{
  assert.deepEqual([...toInt16([new Float32Array([0,1.5,-1.5,.5])],()=>.5)],[0,32767,-32768,16384]);
  const good=analyze(speech(95),48000);
  assert.equal(good.blocked,false);assert.ok(good.snrDb>30);assert.ok(['Excellent','Good'].includes(good.label));
  assert.equal(analyze(speech(40),48000).blocked,true);
  const silent=analyze(new Int16Array(48000*100),48000);
  assert.equal(silent.blocked,true);assert.match(silent.notes.join(' '),/hardly hear/);
});

test('storage links use AWS Signature V4 and only sign recording keys',()=>{
  const url=signedUrl({method:'GET',origin:'https://examplebucket.s3.amazonaws.com',path:'/test.txt',region:'us-east-1',
    keyId:'AKIAIOSFODNN7EXAMPLE',secret:'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',expires:86400,now:new Date('2013-05-24T00:00:00Z')});
  assert.ok(url.endsWith('X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404'));
  const put=presign('PUT',key,{config,contentType:'audio/flac'});
  assert.ok(put.startsWith('https://br-x.storage.example.neon.tech/voice-profiles/voices/'));
  assert.match(put,/X-Amz-SignedHeaders=content-type%3Bhost/);
  assert.throws(()=>presign('GET','../secret',{config}),/Invalid recording key/);
  assert.throws(()=>presign('GET',key,{config:{...config,secret:''}}),/not available/);
});

test('language profiles need a dialect only for the languages that have them',()=>{
  const base={gender:'Female',age:'25–34',others:['Luganda','Swahili','Swahili']};
  assert.deepEqual(cleanVoice({...base,native:'lg'},languages),{native:'lg',dialect:null,gender:'Female',age:'25–34',others:['Swahili']});
  assert.throws(()=>cleanVoice({...base,native:'ar'},languages),/Arabic dialect/);
  assert.equal(cleanVoice({...base,native:'ar',dialect:'Egyptian'},languages).dialect,'Egyptian');
  assert.equal(cleanVoice({...base,native:'fr',dialect:'Other · Lyonnais'},languages).dialect,'Other · Lyonnais');
  assert.throws(()=>cleanVoice({...base,native:'fr',dialect:'Made up'},languages),/Name your French dialect/);
  assert.throws(()=>cleanVoice({...base,native:'xx'}),/native language/);
  assert.throws(()=>cleanVoice({...base,native:'en',dialect:'Kenyan',age:'12'}),/age range/);
  assert.throws(()=>cleanVoice({...base,native:'sw',others:['Klingon']},languages),/other languages/);
  assert.deepEqual(voiceLanguages.filter(l=>l.dialects).map(l=>l.code),['ar','en','es','de','fr','it']);
  for(const l of voiceLanguages){
    const s=scripts[l.code];
    assert.ok(s?.title&&s.paragraphs.length>=5,l.name+' has a script');
    assert.ok(s.paragraphs.join(' ').length>1200,l.name+' script is long enough for 90 seconds');
  }
  assert.equal(scripts.ar.dir,'rtl');
});

test('saving checks consent and measures the uploaded file on the server',async()=>{
  const calls=[],call=async r=>{calls.push(r);return r.op==='reserve'?{key}:{ok:true};};
  const profile={native:'sw',gender:'Male',age:'35–44',others:[]};
  const inspect=async()=>({flac:true,channels:1,bits:16,bytes:7340032,rate:48000,seconds:131.2});
  await assert.rejects(voiceAction({op:'save',key,profile,consent:false},call,{inspect}),/consent/);
  await assert.rejects(voiceAction({op:'save',key:'voices/x.flac',profile,consent:true},call,{inspect}),/Record again/);
  await assert.rejects(voiceAction({op:'save',key,profile,consent:true},call,{inspect:async()=>null}),/did not finish uploading/);
  await assert.rejects(voiceAction({op:'save',key,profile,consent:true},call,{inspect:async()=>({flac:true,channels:1,bits:16,bytes:9,rate:48000,seconds:40})}),/Read for between/);
  await voiceAction({op:'save',key,profile,consent:true,quality:{snrDb:41.234,label:'Excellent',evil:'<x>',noiseDb:-70},seconds:999},call,{inspect});
  const saved=calls.at(-1);
  assert.equal(saved.seconds,131.2);assert.equal(saved.bytes,7340032);assert.equal(saved.sampleRate,48000);
  assert.equal(saved.script,scriptId('sw'));assert.deepEqual(saved.quality,{noiseDb:-70,snrDb:41.234,label:'Excellent'});
  const slot=await voiceAction({op:'upload'},call,{ready:()=>true,sign:(m,k,o)=>m+' '+k+' '+o.contentType});
  assert.deepEqual(slot,{key,url:'PUT '+key+' audio/flac',headers:{'Content-Type':'audio/flac'}});
  await assert.rejects(voiceAction({op:'upload'},call,{ready:()=>false}),/not available yet/);
  await assert.rejects(voiceAction({op:'review',email:'a@b.co',status:'Hired'},call),/Choose a status/);
  assert.deepEqual(cleanQuality({clipped:-4,speaking:2,processing:'yes'}),{clipped:0,speaking:1});
});

test('cleanup deletes queued recordings and tells the database which went',async()=>{
  const queue=[key,'voices/not-a-key','voices/1f8fad5b-d9cb-469f-a165-70867728950e.flac'],seen=[];
  const database=async(name,token,{done})=>{seen.push(done);const left=queue.filter(k=>!done.includes(k)&&k!=='voices/not-a-key');queue.length=0;queue.push(...left);return seen.length>3?[]:left;};
  const removed=await purgeVoices(database,{ready:()=>true,remove:async()=>true});
  assert.equal(removed,2);assert.deepEqual(seen[1],[key,'voices/1f8fad5b-d9cb-469f-a165-70867728950e.flac']);
  assert.equal(await purgeVoices(database,{ready:()=>false}),0);
});

test('each language link has its own preview and flyer',()=>{
  const lg=voiceCard('lg'),all=voiceCard('nope');
  assert.equal(lg.title,'Luganda speakers wanted · Vetella voice talent');
  assert.equal(lg.url,'https://vetelladata.com/workspace/voice?lang=lg');
  assert.match(lg.image,/^https:\/\/vetelladata\.com\/api\/project-flyer\?item=voice&lang=lg&v=[0-9a-f]{14}$/);
  assert.equal(all.url,'https://vetelladata.com/workspace/voice');assert.match(all.description,/Luganda, Swahili, Kinyarwanda, Hindi, Arabic, English, Spanish, German, French and Italian/);
  const svg=voiceArtwork(lg);
  assert.match(svg,/Luganda<\/text>/);assert.match(svg,/Oli otya/);assert.ok(!svg.includes('undefined'));
});

test('the talent list filters and exports safely to a spreadsheet',()=>{
  const v={name:'=HYPERLINK("x")',email:'a@b.co',phone:'+256 700 000000',country:'Uganda',native:'lg',gender:'Female',age:'25–34',others:['English'],seconds:125,quality:{label:'Good'},status:'New',note:'warm, clear',updated:'2026-12-30T10:00:00Z'};
  const csv=toCsv([v]).split('\n')[1];
  assert.ok(csv.startsWith('"\'=HYPERLINK(""x"")"'));assert.match(csv,/"'\+256 700 000000"/);assert.match(csv,/Luganda/);assert.match(csv,/2:05/);
  const f={native:'',dialect:'',gender:'',age:'',status:'',q:''};
  assert.ok(matches(v,f));assert.ok(matches(v,{...f,native:'lg',q:'clear'}));assert.ok(!matches(v,{...f,gender:'Male'}));
});

test('social app browsers are sent to a real browser before Google sign-in',async()=>{
  globalThis.navigator??={userAgent:'node'};
  const {inAppBrowser,chromeIntent}=await import('../public/assets/voice.js');
  assert.deepEqual(inAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [LinkedInApp]/9.30'),{app:'LinkedIn',android:false});
  assert.deepEqual(inAppBrowser('Mozilla/5.0 (Linux; Android 14; SM-A146B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0.0]'),{app:'Facebook',android:true});
  assert.equal(inAppBrowser('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'),null);
  assert.equal(inAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'),null);
  assert.equal(chromeIntent('https://vetelladata.com/workspace/voice?lang=lg'),
    'intent://vetelladata.com/workspace/voice?lang=lg#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Fvetelladata.com%2Fworkspace%2Fvoice%3Flang%3Dlg;end');
});

test('the contact step builds full WhatsApp numbers and catches incomplete ones',async()=>{
  globalThis.navigator??={userAgent:'node'};
  const {fullPhone,phoneLooksRight,guessCountry}=await import('../public/assets/voice.js');
  assert.equal(fullPhone('0772 123 456','Uganda'),'+256772123456');
  assert.equal(fullPhone('772-123456','Uganda'),'+256772123456');
  assert.equal(fullPhone('+254 712 345678','Uganda'),'+254712345678');
  assert.equal(fullPhone('00250788123456','Rwanda'),'+250788123456');
  assert.equal(phoneLooksRight('+256772123456','Uganda'),true);
  assert.equal(phoneLooksRight('+25677212','Uganda'),false);
  assert.equal(phoneLooksRight('+254712345678','Uganda'),true);
  assert.equal(phoneLooksRight('+919876543210','India'),true);
  assert.equal(guessCountry('Africa/Kigali'),'Rwanda');
  assert.equal(guessCountry('Etc/UTC',['sw-TZ']),'Tanzania');
  assert.equal(guessCountry('Etc/UTC',['en']),'');
});
