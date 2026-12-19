// A click or seek is not evidence of playback.
export function meter(send,clock=()=>performance.now()){
 let previous=null,spans=[],duration=0,part='',title='',last=clock(),started=false;
 function flush(){
   if(!spans.length)return;
   const batch=spans;spans=[];last=clock();
   send({spans:batch,duration,part,title});
 }
 function sample(at,total,playing,video='',name=''){
   if(!Number.isFinite(total)||!Number.isFinite(at)||total<1||at<0)return;
   if(part!==video||Math.abs(total-duration)>2){flush();previous=null;started=false;}
   duration=total;part=video;title=name;
   const now=clock();
   if(playing&&previous){
     const delta=at-previous.at,elapsed=(now-previous.time)/1000;
     if(delta>0&&delta<=Math.min(5,elapsed*2.5+0.25)){
       const end=spans.at(-1);
       if(end&&Math.abs(end[1]-previous.at)<.04)end[1]=at;
       else spans.push([previous.at,at]);
       if(!started||now-last>30000||spans.length>=30){flush();started=true;}
     }
   }
   if(!playing)flush();
   previous=playing?{at,time:now}:null;
 }
 return {sample,flush};
}
export function observeLessons(root,keys,send){
 if(!window.IntersectionObserver)return;
 const timers=new Map(),seen=new Set();
 const observer=new IntersectionObserver(entries=>{
   for(const e of entries){
     const el=e.target,index=Number(el.id.slice(7))-1;
     clearTimeout(timers.get(el));
     if(!e.isIntersecting||seen.has(index))continue;
     timers.set(el,setTimeout(()=>{
       if(document.hidden||!keys[index])return;
       seen.add(index);send({kind:'lesson',index,key:keys[index]});
     },5000));
   }
 },{rootMargin:'-20% 0px -35% 0px'});
 root.querySelectorAll('section[id^="lesson-"]').forEach(el=>observer.observe(el));
}
let ytReady;
function youtube(){
 if(window.YT?.Player)return Promise.resolve(window.YT);
 if(!ytReady)ytReady=new Promise((resolve,reject)=>{
   const previous=window.onYouTubeIframeAPIReady;
   window.onYouTubeIframeAPIReady=()=>{resolve(window.YT);previous?.()};
   const tag=document.createElement('script');
   tag.src='https://www.youtube.com/iframe_api';
   tag.onerror=()=>{ytReady=null;reject(Error('Player API unavailable'))};
   document.head.append(tag);
 });
 return ytReady;
}
export function observePlayer(el,index,data,send){
 const source=data.file||data.playlist||data.vimeo||data.videoId;
 const {flush,sample}=meter(batch=>send({kind:'video',source,index,...batch}));
 const controller=new AbortController();
 const on=(target,event,fn)=>target.addEventListener(event,fn,{signal:controller.signal});
 on(window,'pagehide',flush);
 on(document,'visibilitychange',()=>{if(document.hidden)flush()});
 let interval,player;
 if(data.file){
   on(el,'timeupdate',()=>sample(el.currentTime,el.duration,!el.paused&&!el.seeking));
   for(const event of ['seeking','pause','ended'])on(el,event,()=>sample(el.currentTime,el.duration,false));
 }else if(data.vimeo){
   const origin='https://player.vimeo.com';
   const connect=()=>{for(const value of ['timeupdate','pause','ended','seeking','play'])
     el.contentWindow?.postMessage(JSON.stringify({method:'addEventListener',value}),origin)};
   let playing=true,total;
   on(el,'load',connect);
   on(window,'message',e=>{
     if(e.source!==el.contentWindow||e.origin!==origin)return;
     let m=e.data;
     if(typeof m==='string'){try{m=JSON.parse(m)}catch{return}}
     if(!m)return;
     if(m.event==='ready')connect();
     if(m.event==='play')playing=true;
     if(['pause','ended','seeking'].includes(m.event)){flush();if(m.event!=='seeking')playing=false;sample(0,total,false);}
     if(m.event==='timeupdate'){total=m.data?.duration;sample(m.data?.seconds,total,playing);}
   });
 }else{
   youtube().then(YT=>{
     if(controller.signal.aborted||!el.isConnected)return;
     player=new YT.Player(el,{events:{onReady:({target})=>{
       if(controller.signal.aborted)return;
       interval=setInterval(()=>{
         const item=target.getVideoData?.()||{};
         if(data.playlist&&!item.video_id&&target.getVideoUrl?.()){
           try{item.video_id=new URL(target.getVideoUrl()).searchParams.get('v')}catch{}
         }
         if(data.playlist&&!item.video_id)return;
         sample(target.getCurrentTime(),target.getDuration(),target.getPlayerState()===1,item.video_id,item.title);
       },750);
     },onStateChange:({data:state})=>{if(state!==1)flush()}}});
   }).catch(()=>{});
 }
 return ()=>{controller.abort();clearInterval(interval);flush();player?.destroy?.()};
}
