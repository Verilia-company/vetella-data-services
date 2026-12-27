"use client";
import {useRef,useState} from "react";
import {CloudCheck,PlayCircle,ShieldCheck} from "lucide-react";

export function TrainingPlayer({src,seconds,minimum,save,finish,busy}:{src?:string;seconds:number;minimum:number;save:(s:number)=>Promise<{seconds:number}>;finish:(answers:object)=>void;busy:boolean}){
 const [saved,setSaved]=useState(seconds),[error,report]=useState(""),[syncing,sync]=useState(false);
 const high=useRef(seconds),ack=useRef(seconds),pending=useRef(false),started=useRef(false);
 const [credit,pick]=useState(""),[photos,choose]=useState(""),[confirm,check]=useState(false);
 const ready=saved>=minimum;
 async function update(v:HTMLVideoElement,force=false){
   if(pending.current||ack.current>=minimum)return;
   const at=high.current;
   if(!force&&at-ack.current<12&&at<minimum)return;
   pending.current=true;sync(true);
   try{
     const result=await save(at);
     if(!Number.isFinite(result.seconds))throw Error();
     started.current=true;
     ack.current=result.seconds;setSaved(result.seconds);report("");
   }catch{
     v.pause();high.current=ack.current;v.currentTime=ack.current;
     report("We couldn’t save playback. Check your connection and press play to resume.");
   }finally{pending.current=false;sync(false)}
   if(at<minimum&&high.current>=minimum)void update(v,true);
 }
 const stamp=(s:number)=>Math.floor(s/60)+":"+String(Math.floor(s%60)).padStart(2,"0");
 if(!src)return <p role="alert">The introduction is unavailable. You can continue with the written instructions.</p>;
 return <div className="grid min-w-0 gap-3">
   <h3 className="flex items-center gap-2 font-bold"><PlayCircle size={20}/>Watch the introduction</h3>
   <video aria-label="True Face training video" className="aspect-video w-full rounded-2xl bg-black" src={src} controls controlsList="nodownload noplaybackrate" playsInline preload="none"
     onLoadedMetadata={e=>{e.currentTarget.currentTime=ack.current}}
     onPlaying={e=>{if(!started.current)void update(e.currentTarget,true)}}
     onRateChange={e=>{if(e.currentTarget.playbackRate>1.25)e.currentTarget.playbackRate=1.25}}
     onSeeking={e=>{const v=e.currentTarget;if(!ready&&v.currentTime>high.current+.25)v.currentTime=high.current}}
     onTimeUpdate={e=>{const v=e.currentTarget;if(!v.seeking&&!v.paused&&!ready){
       if(v.currentTime>high.current+3){v.currentTime=high.current;return}
       high.current=Math.max(high.current,v.currentTime);void update(v)
     }}}
     onPause={e=>{if(started.current&&high.current>ack.current)void update(e.currentTarget,true)}}
     onEnded={e=>void update(e.currentTarget,true)}
     onError={()=>report("The video could not load. Try the Google Drive link or continue without the video.")}/>
   <div className="flex items-center gap-2 text-xs"><CloudCheck size={16}/>{syncing?"Saving…":stamp(saved)+" saved"}<span className="ml-auto">{ready?"Knowledge check unlocked":"Watch to "+stamp(minimum)+" for the quiz"}</span></div>
   <progress aria-label="Training playback" className="w-full accent-blue-600" max={minimum} value={Math.min(saved,minimum)}/>
   {error&&<p role="alert">{error}</p>}
   {ready?<div className="grid gap-3 border-t pt-4">
    <h3 className="flex items-center gap-2 font-bold"><ShieldCheck size={18}/>Quick check</h3>
    <label>What links your submission to Vetella?<select className="mt-1 w-full rounded-xl border bg-panel p-3" value={credit} onChange={e=>pick(e.target.value)}>
     <option value="">Select an answer</option><option value="link">Opening a referral link</option><option value="vendor">Entering the Vetella vendor code in Train Plex</option></select></label>
    <label>Where should you upload your photos?<select className="mt-1 w-full rounded-xl border bg-panel p-3" value={photos} onChange={e=>choose(e.target.value)}>
     <option value="">Select an answer</option><option value="partner">Only in Train Plex</option><option value="chat">In the project chat</option></select></label>
    <label className="flex items-start gap-2"><input type="checkbox" className="size-5 shrink-0" checked={confirm} onChange={e=>check(e.target.checked)}/>I watched the introduction and understand the instructions.</label>
    <button disabled={busy||!confirm||!credit||!photos||syncing} className="min-h-12 rounded-xl bg-[#cdf36b] px-4 font-bold text-[#102142] disabled:opacity-50" onClick={()=>finish({credit,photos,confirm})}>Check my answers</button>
   </div>:<p className="text-soft">Watch at least 95% to try the optional quiz. You can pause and return to your saved position.</p>}
 </div>
}

export function StepsArt(){
 return <svg viewBox="0 0 148 120" width="116" aria-hidden="true" className="shrink-0">
  <circle cx="78" cy="62" r="53" fill="#4878ee"/><circle cx="78" cy="62" r="46" fill="none" stroke="#97b7ff" strokeDasharray="3 5"/>
  <g transform="rotate(10 80 60)"><rect x="51" y="9" width="63" height="102" rx="13" fill="#0b214a"/><rect x="56" y="14" width="53" height="92" rx="9" fill="#f3f7ff"/>
  <rect x="63" y="25" width="39" height="32" rx="5" fill="#264ec7"/><path d="M79 34l11 7-11 7Z" fill="#fff"/>
  {[67,80,93].map(y=><g key={y}><circle cx="68" cy={y} r="4" fill="#36ac92"/><path d={'M77 '+y+'h22'} stroke="#95ace2" strokeWidth="4" strokeLinecap="round"/></g>)}</g>
  <circle cx="43" cy="80" r="20" fill="#cdf36b"/><path d="M34 80l6 6 12-13" stroke="#102452" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
  <path d="M26 13l3 11 10 3-10 3-3 11-3-11-10-3 10-3ZM125 69l2 7 7 2-7 2-2 7-2-7-7-2 7-2Z" fill="#cdf36b"/>
 </svg>
}
