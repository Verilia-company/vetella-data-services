import {createHash} from 'node:crypto';
const origin='https://vetelladata.com';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const clean=s=>String(s||'').replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim();
const date=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Africa/Kampala'});
export function card(t,today=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Kampala'}).format(new Date())){
 if(!t?.title)return null;
 const face=t.id==='true-face-2026';
 const closed=t.submissionsClose&&today>t.submissionsClose;
 const later=t.submissionsOpen&&today<t.submissionsOpen;
 const timing=closed?'Project closed':t.full?'All places filled':later?'Opens '+date(t.submissionsOpen):face?'Click to Make $4 Now':t.submissionsClose?'Closes '+date(t.submissionsClose):'View project details';
 const amount=t.reward>0&&['USD','UGX'].includes(t.currency)?(t.currency==='USD'?'$':'UGX ')+Number(t.reward).toLocaleString('en-US',{maximumFractionDigits:2}):'';
 const reward=closed||t.full?'Submissions closed':amount?amount+(face?' per approved full set':' per approval'):t.id==='practice-labels'?'Practice task':'Explore project';
 const location=Array.isArray(t.countries)?t.countries.map(clean).join(' / '):'';
 const title=clean(t.title),[name,...subtitle]=title.split(' · ');
 const category=subtitle.join(' · ')||clean(t.skill)||'AI data project';
 const audience=face?'18+ · Vendor code required':location;
 const info={id:t.id,title,name,category,audience,reward,timing,face};
 const version=createHash('sha256').update('v3'+JSON.stringify(info)).digest('hex').slice(0,14);
 return {...info,description:[reward,face?'18+ · Enter Vetella’s vendor code in Train Plex to qualify for payment':audience,timing].filter(Boolean).join(' · '),
   url:origin+'/workspace/tasks?item='+encodeURIComponent(t.id),
   image:origin+'/api/project-flyer?item='+encodeURIComponent(t.id)+'&v='+version};
}
export function metadata(html,c){
 if(!c)return html;
 const title=c.title+' | Vetella',alt=c.title+'. '+c.description;
 const tags={'og:title':title,'og:description':c.description,'og:type':'website','og:site_name':'Vetella AI Data Services','og:url':c.url,
 'og:image':c.image,'og:image:width':1200,'og:image:height':630,'og:image:type':'image/jpeg','og:image:alt':alt,
 'twitter:card':'summary_large_image','twitter:title':title,'twitter:description':c.description,'twitter:image':c.image,'twitter:image:alt':alt,description:c.description};
 const head=Object.entries(tags).map(([k,v])=>'<meta '+(k.startsWith('og:')?'property':'name')+'="'+k+'" content="'+esc(v)+'"/>').join('');
 return html.replace(/<meta\s+(?:property|name)=["'](?:og:[^"']*|twitter:[^"']*|description)["'][^>]*>/gi,'')
 .replace(/<title>.*?<\/title>/i,()=>'<title>'+esc(title)+'</title>'+head);
}

export function publicFields(t){
 if(!t||t.status!=='published'||t.assignee||t.private||t.pilotOf||t.projectId||t.stage&&t.stage!=='Confirmed')return null;
 const {id,title,skill,reward,currency,submissionsOpen,submissionsClose}=t;
 return {id,title,skill,reward,currency,submissionsOpen,submissionsClose,countries:t.external?.countries,
 full:Boolean(t.peopleCap&&t.joined>=t.peopleCap||t.deliveryCap&&t.received>=t.deliveryCap)};
}
export const key=id=>'project-preview-v1:'+id;
export async function sync(cache,rows){
 await Promise.all(rows.filter(([kind,id])=>kind==='task'&&id!=='true-face-2026').map(async ([,id,,t])=>{
  const value=publicFields(t);
  await cache.set(key(id),value||{hidden:true},{ttl:86400*7});
 }));
}
const short=(s,n)=>s.length<=n?s:s.slice(0,n-1).trimEnd()+'…';
export function artwork(c){
 const text=(x,y,str,size,color='#fff',w=0)=>'<text font-family="Geist, DejaVu Sans" x="'+x+'" y="'+y+'" fill="'+color+'" stroke="'+color+'" stroke-width="'+w+'" stroke-linejoin="round" font-size="'+size+'">'+esc(str)+'</text>';
 const lime='#d0fa68';
 const title=short(c.name,32);
 const split=title.length>16?(title.lastIndexOf(' ',17)>=8?title.lastIndexOf(' ',17):16):0;
 const lines=split?[title.slice(0,split),title.slice(split).trim()]:[title];
 const line=(s,y)=>text(62,y,s,Math.min(split?72:105,Math.floor(628/Math.max(1,[...s].reduce((n,a)=>n+(/[MW@]/.test(a)?1:/[A-Z]/.test(a)?.74:.59),0)))),undefined,2.8);
 const portrait=`<g transform="translate(950 296)">
 <circle cy="-106" r="118" fill="#101538"/><circle cx="-72" cy="-120" r="64" fill="#101538"/><circle cx="74" cy="-116" r="60" fill="#101538"/>
 <circle cx="-59" cy="-163" r="46" fill="#101538"/><circle cx="15" cy="-171" r="67" fill="#101538"/>
 <path d="M-199 281Q-182 151 -71 141L71 141Q182 151 199 281" fill="#cebfff"/>
 <path d="M-50 54L-62 142Q0 215 62 142L50 54" fill="#a94c34"/><path d="M-55 99L-51 46H51L57 113Q0 160 -55 99" fill="#70322f"/>
 <ellipse cx="-99" cy="5" rx="23" ry="34" fill="#c46342"/><ellipse cx="99" cy="5" rx="23" ry="34" fill="#c46342"/>
 <path d="M-105 -64Q-92 -114 -19 -134Q19 -89 104 -78L98 22Q90 103 0 123Q-85 105 -99 22Z" fill="#d87b51"/>
 <path d="M0 -116Q41 -86 104 -78L98 22Q90 103 0 123Q45 93 48 47Q65 12 64 -69Z" fill="#c46545"/>
 <path d="M0 -8L-14 34Q0 42 13 33" fill="#9a432f"/>
 <path d="M-78 -33Q-55 -47 -24 -34M24 -34Q55 -47 78 -33" fill="none" stroke="#321b2e" stroke-width="8" stroke-linecap="round"/>
 ${[-1,1].map(d=>`<g transform="scale(${d} 1)"><path d="M21 -5Q48 -28 75 -6Q50 9 21 -5" fill="white"/><circle cx="48" cy="-9" r="10" fill="#18152d"/><circle cx="45" cy="-12" r="3" fill="#fff"/><circle cx="108" cy="39" r="12" stroke="#ffdb66" stroke-width="6" fill="none"/></g>`).join('')}
 <path d="M-38 58Q0 68 38 58Q0 104 -38 58" fill="#7e2534"/><path d="M-32 60Q0 66 32 60Q0 82 -32 60" fill="white"/>
 <path d="M-116 152L-34 281H-90L-153 174M116 152L34 281H90L153 174" fill="#9b88ef"/></g>`;
 const symbol=`<g transform="translate(951 296) rotate(-12)"><rect x="-142" y="-148" width="280" height="299" rx="32" fill="#102364"/><rect x="-120" y="-121" width="236" height="181" rx="16" fill="#81e3ff"/><circle cx="53" cy="-67" r="32" fill="#ffe989"/><path d="M-120 19L-44 -66L17 6L54 -28L116 34V60H-120Z" fill="#6457eb"/><path d="M-120 60L-18 -13L50 60Z" fill="#cefa69"/><path d="M-100 92H92M-100 120H35" stroke="white" stroke-width="11" stroke-linecap="round"/></g>`;
 return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
 <defs><linearGradient id="b" x2="1" y2=".5"><stop stop-color="#071737"/><stop offset="1" stop-color="#163994"/></linearGradient><clipPath id="clip"><circle cx="950" cy="304" r="227"/></clipPath></defs>
 <rect width="1200" height="630" fill="url(#b)"/>
 <circle cx="950" cy="304" r="306" fill="none" stroke="#4771cb" stroke-width="2"/><circle cx="950" cy="304" r="265" fill="none" stroke="#5582df" stroke-width="2"/>
 <circle cx="950" cy="304" r="227" fill="#628dff"/><g clip-path="url(#clip)">${c.face?portrait:symbol}</g>
 <path d="M792 194V154H832M1068 154H1108V194M1108 407V447H1068M832 447H792V407" stroke="${lime}" stroke-width="8" fill="none" stroke-linecap="round"/>
 ${text(65,176,short(c.audience||'CONTRIBUTOR PROJECT',33).toUpperCase(),28,lime,1)}
 ${split?line(lines[0],251)+line(lines[1],325):line(title,302)}
 ${text(65,381,short(c.category,32),33,'#dfebff',.5)}
 <rect x="62" y="421" width="596" height="90" rx="22" fill="${lime}"/>
 ${text(90,479,c.reward,Math.min(41,Math.floor(850/c.reward.length)),'#0a1b47',1.4)}
 <path d="M590 466H625L611 452M625 466L611 480" stroke="#0a1b47" stroke-width="5" stroke-linejoin="round" fill="none"/>
 ${text(65,579,c.timing,30,'white',.65)}${text(846,579,'vetelladata.com',28,'white',.5)}
 </svg>`;
}
