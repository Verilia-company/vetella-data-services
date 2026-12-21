"use client";
import {useEffect,useRef,useState} from "react";
import {Bot,Send,X} from "lucide-react";
import {readDraft,writeDraft} from "../../public/assets/tab-drafts.js";

export type Guide={open:string;ask:(track:string,text:string)=>Promise<{answer:string}>};
const tips:Record<string,[string,string]>={
 community:["Vetella","Choose a track that interests you. You can start with everyday skills, like speaking another language or taking clear photos."],
 language:["Language & Transcription","Try recording a greeting in a language you speak at home. Play it back. Can you hear every word?"],
 annotation:["Annotation","Pick a photo of a table. Count each object, then decide how you’d label two items that overlap."],
 video:["Video Collection","Try filming yourself packing a bag for 15 seconds. Are both hands in view? Keep faces and personal details out of frame."],
 evaluation:["AI Evaluation","Imagine two answers to the same question. One sounds confident and the other gives evidence. What would you check first?"]
};
type Line={mine:boolean;text:string};
export function GuideChat({guide,email,name}:{guide:Guide;email:string;name:string}){
 const [room,select]=useState(guide.open||"community"), [title,tip]=tips[room]||tips.community;
 const opened=useRef(false);
 const ref=useRef<HTMLDialogElement>(null),feed=useRef<HTMLDivElement>(null);
 const key=["private-guide",email,room];
 const [lines,setLines]=useState<Line[]>(()=>guide.open?[]:readDraft(key)||[]);
 const [text,edit]=useState(""),[busy,lock]=useState(false);
 useEffect(()=>{
   if(guide.open&&!ref.current?.open&&!opened.current){opened.current=true;ref.current?.showModal();}
   function reopen(event:Event){
     const id=(event as CustomEvent<string>).detail;
     if(!Object.hasOwn(tips,id)||busy)return;
     if(id!==room){setLines(readDraft(["private-guide",email,id])||[]);edit("");select(id)}
     ref.current?.showModal();
   }
   window.addEventListener("vetella-guide",reopen);
   return ()=>window.removeEventListener("vetella-guide",reopen);
 },[guide.open,room,busy,email]);
 useEffect(()=>{writeDraft(key,lines);if(feed.current)feed.current.scrollTop=feed.current.scrollHeight},[lines,room]);
 async function send(){
   if(!text.trim()||busy)return;
   const question=text.trim();
   lock(true);edit("");setLines(old=>[...old,{mine:true,text:question}]);
   try{
     const reply=await guide.ask(room,question);
     setLines(old=>[...old.slice(-19),{mine:false,text:reply.answer}]);
   }catch(e){edit(question);setLines(old=>[...old.slice(-19),{mine:false,text:e instanceof Error?e.message:"Please try again."}])}
   finally{lock(false)}
 }
 return <>
  <button className="mb-4 flex items-center gap-2 rounded-xl bg-panel px-4 py-3 text-sm font-bold shadow-sm" onClick={()=>ref.current?.showModal()}><Bot size={18}/>Chat privately with Vetella Guide</button>
  <dialog ref={ref} aria-label="Private chat with Vetella Guide" className="m-auto w-[min(94vw,26rem)] rounded-3xl bg-panel text-inherit shadow-xl backdrop:bg-black/50">
   <div className="flex max-h-[85dvh] flex-col">
    <div className="flex items-center gap-3 bg-[#163783] px-4 py-3 text-white"><Bot/><div className="flex-1"><b>Vetella Guide</b><p className="text-xs">Private AI chat · {title}</p></div><button aria-label="Close guide" onClick={()=>ref.current?.close()}><X/></button></div>
    <div ref={feed} role="log" className="flex-1 overflow-y-auto p-4 text-sm">
     <p className="rounded-2xl bg-indigo-500/10 p-3">Hi {name.trim().split(/\s+/)[0]}! Welcome to {title}. {tip}</p>
     <div className="my-3 flex flex-wrap gap-2 font-semibold">
      <a className="rounded-xl border px-3 py-2" href={room==="community"?"/workspace/tracks":"/workspace/community?item="+encodeURIComponent("@track:"+room)}>{room==="community"?"Choose a track":"Meet the group"}</a>
      <a className="rounded-xl border px-3 py-2" href={room==="community"?"/workspace/profile?step=languages":"/workspace/tracks#"+room}>{room==="community"?"Add languages":"Check equipment"}</a>
      <a className="rounded-xl border px-3 py-2" href="/academy">Explore Academy</a>
     </div>
     {lines.map((l,i)=><p key={i} className={"my-2 w-fit max-w-[90%] rounded-2xl p-3 whitespace-pre-wrap break-words "+(l.mine?"ml-auto bg-[#235ce2] text-white":"bg-indigo-500/10")}>{l.text}</p>)}
     {busy&&<p>Thinking…</p>}
    </div>
    <form className="border-t p-4" onSubmit={e=>{e.preventDefault();void send()}}>
     <p className="text-xs mb-2">Send one question at a time to Groq AI. Only this tab keeps the conversation. Leave out personal details. AI can make mistakes.</p>
     <div className="flex gap-2"><input className="w-full min-w-0 rounded-xl border p-3" aria-label="Private question" placeholder="How do I start?" maxLength={400} value={text} onChange={e=>edit(e.target.value)}/><button disabled={busy||!text.trim()} className="rounded-xl bg-[#cdf36b] p-3 text-[#102142] disabled:opacity-50" aria-label="Send to Groq"><Send size={18}/></button></div>
    </form>
   </div>
  </dialog>
 </>;
}
