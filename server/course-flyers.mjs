import sharp from 'sharp';
import {resolve} from 'node:path';
import {mkdir} from 'node:fs/promises';
import {preview} from '../public/assets/course-preview.js';
import catalogue from '../public/assets/academy-index.js';

const esc=v=>v.replaceAll('&','&amp;').replaceAll('<','&lt;');
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const text=(x,y,size,label,color='white',weight=1,align='middle')=>
  `<text x="${x}" y="${y}" fill="${color}" font-family="Geist" stroke="${color}" stroke-width="${weight}" stroke-linejoin="round" text-anchor="${align}" font-size="${size}">${esc(label)}</text>`;
const lime='#ceff61';
function specimen(kind){
 const wave=repeat(47,i=>{
   const h=10+Math.abs(Math.sin(i*.34)*Math.cos(i*.8))*145;
   return `<rect x="${-185+i*8}" y="${-h/2}" width="5" height="${h}" rx="2.5" fill="${i>15&&i<34?lime:'#69d8ff'}"/>`;
 });
 const words=repeat(5,i=>`<rect x="-165" y="${-85+i*38}" width="${320-(i*87)%104}" height="16" fill="#a3c6ff" rx="6"/>`);
 const scene=`<g clip-path="url(#window)">
   <rect x="-216" y="-135" width="432" height="270" fill="url(#sky)"/>
   <circle cx="62" cy="-37" r="57" fill="#fff9ad"/>
   <path fill="#fa8461" d="M-220 20L-113 -66L-50 -15L-16 -42L88 32L149 -9L226 19V140H-220Z"/>
   <path fill="#ae528a" d="M-220 46L-143 -3L-55 48L10 3L49 21L106 -6L137 5L222 -58V140H-220Z"/>
   <path fill="#4f49b5" d="M-220 82L-145 46L-74 71L11 31L62 58L168 5L222 33V140H-220Z"/>
   <path fill="#14277e" d="M-220 40L-96 94L4 66L63 87L222 23V140H-220Z"/>
   <path fill="#071c53" d="M-220 71L-96 111L-20 99L74 123L222 61V140H-220Z"/>
   </g>`;
 const box=`<rect x="1" y="-98" width="122" height="122" fill="none" stroke="${lime}" stroke-width="4"/>
    ${[1,123].map(x=>[-98,24].map(y=>`<rect x="${x-6}" y="${y-6}" width="12" height="12" fill="${lime}"/>`).join('')).join('')}
    <rect x="119" y="-131" width="79" height="37" fill="${lime}" rx="7"/>${text(158,-104,23,'SUN','#102347',1.4)}`;
 const art={
  image:scene+box,
  video:scene+'<circle r="54" fill="#0b225b" fill-opacity=".83" stroke="white" stroke-width="4"/><path d="M-14 -25L27 0L-14 25Z" fill="white"/>',
  audio:wave+`<path d="M-68 -98V98M85 -98V98" stroke="${lime}" stroke-width="3"/>`,
  text:words+`<rect x="-108" y="-55" width="155" height="32" rx="6" fill="${lime}"/>${text(-30,-31,21,'ENTITY','#102347',1)}`,
  chart:repeat(6,i=>`<rect x="${-157+i*55}" y="${48-i*28}" width="37" height="${42+i*28}" rx="8" fill="${i>3?lime:'#68baff'}"/>`),
  cube:`<g fill="#1fbaff" fill-opacity=".28" stroke="${lime}" stroke-width="4"><path d="M0 -108L112 -57V54L0 109L-112 54V-57Z M0 109V-5L-112 -57M0 -5L112 -57"/>${repeat(142,i=>`<circle cx="${Math.sin(i*234)*91}" cy="${Math.cos(i*16)*69}" r="1.8" stroke="none" fill-opacity="1" fill="#8dfaff"/>`)}</g>`
 };
 function panel(x,y,angle,scale,body){
   return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">
     <rect x="-240" y="-151" width="480" height="318" rx="40" fill="#071654" opacity=".6"/>
     <rect x="-240" y="-159" width="480" height="318" rx="40" fill="url(#glass)" stroke="#aad8ff" stroke-width="4"/>
     <rect x="-216" y="-135" width="432" height="270" rx="22" fill="#071d61"/>
     ${body}</g>`;
 }
 return panel(342,385,-15,.79,kind==='audio'?scene:wave)+panel(858,385,15,.79,kind==='text'?wave:words)+panel(600,341,0,1,art[kind])+
  `<g transform="translate(716 361) rotate(-12)"><path d="M0 0V121L33 92L54 144L82 133L61 81L104 80Z" fill="#102053" stroke="#0a2051" stroke-width="14" stroke-linejoin="round"/><path d="M0 0V121L33 92L54 144L82 133L61 81L104 80Z" fill="${lime}" stroke="white" stroke-width="5" stroke-linejoin="round"/></g>`;
}
function poster(c){
 const size=Math.min(107,Math.floor(1870/Math.max(c.first.length,c.second.length)));
 return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200">
 <defs>
  <radialGradient id="bg" cx=".5" cy=".26" r=".8"><stop stop-color="#337dff"/><stop offset=".48" stop-color="#163ed0"/><stop offset="1" stop-color="#05194e"/></radialGradient>
  <linearGradient id="glass" x2="0.8" y2="1"><stop stop-color="#9cd7ff"/><stop offset=".45" stop-color="#517af9"/><stop offset="1" stop-color="#2134bc"/></linearGradient>
  <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#ff6651"/><stop offset=".5" stop-color="#ffd06a"/></linearGradient>
  <clipPath id="window"><rect x="-216" y="-135" width="432" height="270" rx="22"/></clipPath>
  <pattern id="grid" width="38" height="38" patternUnits="userSpaceOnUse"><circle cx="8" cy="8" r="2" fill="#cedfff" opacity=".33"/></pattern>
 </defs>
 <rect width="1200" height="1200" fill="url(#bg)"/>
 <rect y="158" width="1200" height="406" fill="url(#grid)"/>
 <path d="M281 50V113" stroke="white" stroke-opacity=".55" stroke-width="2"/>
 ${text(309,95,35,'Academy','white',1.1,'start')}
 ${text(1130,95,34,c.facts,'white',1,'end')}
 ${specimen(c.art)}
 ${text(600,688,size,c.first,'white',4.8)}
 ${text(600,688+size*1.1,size,c.second,'white',4.8)}
 <g transform="translate(305 882)" stroke="${lime}" stroke-width="4" fill="none" stroke-linejoin="round">
 <path d="M-12 9L-17 33L0 26L17 33L12 9"/><circle cy="-4" r="19" fill="#1438a7"/><path d="M-9 -4L-2 3L10 -10"/></g>
 ${text(638,898,39,'Pass to earn your certificate','#e1ecff',.8)}
 <rect x="292" y="967" width="616" height="121" rx="61" fill="${lime}"/>
 ${text(557,1046,52,'View course','#0b1e4d',2.6)}
 <path d="M744 1028H802M778 1004L802 1028L778 1052" stroke="#0b1e4d" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
 ${text(600,1157,33,'vetelladata.com','#cbdcff',.5)}
 </svg>`);
}

export async function buildFlyers(out){
 // Register Geist with the renderer even on a minimal Linux build machine.
 const fontfile=resolve('node_modules/next/dist/compiled/@vercel/og/Geist-Regular.ttf');
 await sharp({text:{text:'Vetella',font:'Geist 24',fontfile}}).png().toBuffer();
 const logo=await sharp('public/assets/vetella-logo.webp').resize(205).greyscale().negate().linear(1.24,-4).png().toBuffer();
 await mkdir(out+'/assets/course-cards',{recursive:true});
 for(const id of [...Object.keys(catalogue),'classroom']){
   const c=preview(id);
   await sharp(poster(c)).composite([{input:logo,left:52,top:42,blend:'screen'}])
     .jpeg({quality:89,mozjpeg:true}).toFile(out+c.image);
 }
}
