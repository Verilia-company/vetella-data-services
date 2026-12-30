import {createHash} from 'node:crypto';
import {voiceLanguages,languageOf} from '../public/assets/voice-options.js';
// Link preview for the native speaker sign-up: title, description and a 1200×630 flyer, one per language.
const origin='https://vetelladata.com';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function voiceCard(lang){
 const focus=languageOf(lang),code=focus?.code||'';
 const names=voiceLanguages.map(l=>l.name);
 const list=names.slice(0,-1).join(', ')+' and '+names.at(-1);
 const info={voice:true,lang:code,name:focus?.name||'',
   title:(focus?focus.name+' speakers wanted':'Native speakers wanted')+' · Vetella voice talent',
   description:'Sign up with Google, build your language profile and record a 2-minute reading from your phone. '+(focus?'Join our '+focus.name+' voice talent pool.':'Recruiting '+list+' speakers.')};
 const version=createHash('sha256').update('voice-v1'+JSON.stringify(info)).digest('hex').slice(0,14);
 return {...info,url:origin+'/workspace/voice'+(code?'?lang='+code:''),
   image:origin+'/api/project-flyer?item=voice'+(code?'&lang='+code:'')+'&v='+version};
}
const width=(s,size)=>[...s].reduce((n,c)=>n+(/[MW@mw]/.test(c)?.86:/[A-Z]/.test(c)?.68:/[ .,'’·il]/.test(c)?.3:.56),0)*size;
export function voiceArtwork(c){
 const lime='#d0fa68',navy='#0a1b47';
 const text=(x,y,s,size,color='#fff',w=0,anchor='start')=>'<text font-family="Geist, DejaVu Sans" x="'+x+'" y="'+y+'" fill="'+color+'" stroke="'+color+'" stroke-width="'+w+'" stroke-linejoin="round" font-size="'+size+'" text-anchor="'+anchor+'">'+esc(s)+'</text>';
 const [line1,line2]=c.name?[c.name,'speakers wanted']:['Native speakers','wanted'];
 const big=Math.min(84,Math.floor(600/Math.max(1,width(line1,1))));
 // Greetings float around the microphone; the language this link is for is highlighted.
 const spots=[[790,122],[958,92],[1112,128],[1122,258],[1130,392],[1088,516],[952,548],[806,522],[770,404],[760,262]];
 const chips=voiceLanguages.map((l,i)=>{
   const [x,y]=spots[i],on=l.code===c.lang,size=on?24:20,w=Math.round(width(l.greeting,size)+(on?36:30)),h=on?48:40;
   return '<g><rect x="'+(x-w/2)+'" y="'+(y-h/2)+'" width="'+w+'" height="'+h+'" rx="'+h/2+'" fill="'+(on?lime:'#15378f')+'" stroke="'+(on?lime:'#7396f0')+'" stroke-width="2"/>'+
     text(x,y+size*.36,l.greeting,size,on?navy:'#eef3ff',on?1.1:.4,'middle')+'</g>';
 }).join('');
 const mic=`<g transform="translate(958 318)">
 <circle r="158" fill="#628dff"/><circle r="128" fill="#4f7cf3"/>
 <path d="M-100 -42Q-116 0 -100 42M-124 -70Q-150 0 -124 70M100 -42Q116 0 100 42M124 -70Q150 0 124 70" stroke="${lime}" stroke-width="9" fill="none" stroke-linecap="round"/>
 <rect x="-40" y="-104" width="80" height="136" rx="40" fill="white"/>
 <path d="M-40 -60H40M-40 -38H40M-40 -16H40" stroke="#b8c9f5" stroke-width="6"/><rect x="-40" y="-104" width="80" height="136" rx="40" fill="none" stroke="${navy}" stroke-width="6"/>
 <path d="M-66 -6Q-66 70 0 70Q66 70 66 -6" stroke="white" stroke-width="11" fill="none" stroke-linecap="round"/>
 <path d="M0 70V102M-42 106H42" stroke="white" stroke-width="11" stroke-linecap="round"/></g>`;
 return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
 <defs><linearGradient id="b" x2="1" y2=".55"><stop stop-color="#071737"/><stop offset="1" stop-color="#163994"/></linearGradient></defs>
 <rect width="1200" height="630" fill="url(#b)"/>
 <circle cx="958" cy="318" r="226" fill="none" stroke="#3f66c4" stroke-width="2"/><circle cx="958" cy="318" r="278" fill="none" stroke="#2f55b3" stroke-width="2"/>
 ${mic}${chips}
 ${text(65,170,'VETELLA VOICE TALENT',26,lime,1)}
 ${text(62,258,line1,big,'#fff',2.6)}${text(62,326,line2,line1===c.name?60:big,'#fff',2.2)}
 ${text(65,382,'Read aloud for 2 minutes, from your phone',27,'#dfebff',.4)}
 <rect x="62" y="418" width="566" height="88" rx="22" fill="${lime}"/>
 ${text(90,474,'Join the voice talent pool',36,navy,1.3)}
 <path d="M560 462H596L582 448M596 462L582 476" stroke="${navy}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" fill="none"/>
 ${text(65,574,'Free to join · 10 languages · vetelladata.com',26,'white',.5)}
 </svg>`;
}
