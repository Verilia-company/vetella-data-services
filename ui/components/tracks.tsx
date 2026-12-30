"use client";
import {useEffect,useState} from "react";
import {Compass,CheckCircle2,MessagesSquare,GraduationCap,Link2,Send,Users,ClipboardCheck,ArrowUpRight} from "lucide-react";

type Field={key:string;label:string;type:"link"|"text"|"choice"|"quiz";optional?:boolean;area?:boolean;max?:number;help?:string;
 options?:string[];items?:[string,string][];words?:[number,number]};
type Sample={intro:string;passage?:string;responses?:string[];fields:Field[]};
type Mine={alerts:boolean;checked:boolean;id:string;title:string;summary:string;match:boolean;status:string;joined:boolean;forum:string;pinned:number;
 equipment:{id:string;label:string;checked:boolean}[];courses:{id:string;title:string;href:string}[];sample:Sample;
 latest:{status:string;feedback:string;submitted:string;score:string|null}|null;canSubmit:boolean;attemptsLeft:number};
type Review={id:string;name:string;email:string;status:string;submitted:string;feedback:string;score:string|null;
 answers:{label:string;value:string;link:boolean}[]};
type Admin={id:string;title:string;summary:string;forum:string;pinned:number;
 members:{email:string;name:string;joined:string;status:string;equipment:string}[];suggested:{email:string;name:string}[];samples:Review[]};
type Run=(action:string,input:object)=>Promise<void>;
export type TracksModel={admin:false;run:Run;linkSteps:string[];linkNote:string;rows:Mine[]}|{admin:true;run:Run;rows:Admin[]};

const primary="rounded-xl px-4 min-h-11 inline-flex gap-2 items-center justify-center font-bold bg-[#cdf36b] text-[#102142] disabled:opacity-50";
const secondary="rounded-xl border border-current/25 px-3 min-h-11 inline-flex gap-2 items-center justify-center font-semibold disabled:opacity-50";
const field="block w-full min-w-0 rounded-xl border bg-panel px-3 py-3 mt-1";
const card="rounded-3xl bg-panel p-5 shadow-sm grid grid-cols-1 gap-3 text-sm min-w-0 [overflow-wrap:anywhere]";
const day=(d:string)=>new Date(d).toLocaleDateString([], {day:"numeric",month:"short"});

function useRun(run:Run){
 const [busy,lock]=useState(false),[error,warn]=useState(""),[done,tell]=useState("");
 async function go(action:string,input:object,success=""){
   if(busy)return false;
   lock(true);warn("");tell("");
   try{await run(action,input);tell(success);return true}
   catch(e){warn(e instanceof Error?e.message:"Something went wrong. Refresh and try again.");return false}
   finally{lock(false)}
 }
 return {busy,error,done,go};
}

function SampleForm({t,steps,note,run}:{t:Mine;steps:string[];note:string;run:Run}){
 const {busy,error,go}=useRun(run);
 const [quiz,setQuiz]=useState<string[]>([]);
 return <form className="grid grid-cols-1 gap-3" onSubmit={async e=>{
   e.preventDefault();
   const form=new FormData(e.currentTarget),answers:Record<string,unknown>={};
   for(const f of t.sample.fields)answers[f.key]=f.type==="quiz"?quiz:String(form.get(f.key)??"").trim();
   await go("track-sample",{track:t.id,answers});
 }}>
  <p>{t.sample.intro}</p>
  {t.sample.passage&&<blockquote className="rounded-2xl bg-black/5 p-4 italic">{t.sample.passage}</blockquote>}
  {t.sample.responses?.map(r=><blockquote key={r} className="rounded-2xl bg-black/5 p-4">{r}</blockquote>)}
  <details className="rounded-2xl border p-4"><summary className="cursor-pointer font-bold flex items-center gap-2"><Link2 size={16}/>How to share a link</summary>
   <ol className="list-decimal pl-5 mt-2 grid gap-1">{steps.map(s=><li key={s}>{s}</li>)}</ol>
   <p className="mt-2 text-soft">{note} Test it by opening the link in a private browser window.</p>
  </details>
  {t.sample.fields.map(f=>f.type==="quiz"?<fieldset key={f.key} className="grid gap-3"><legend className="font-semibold mb-2">{f.label}</legend>
    {f.items!.map(([sentence],i)=><label key={sentence}>{i+1}. {sentence}
     <select required className={field} value={quiz[i]??""} onChange={e=>{const next=[...quiz];next[i]=e.target.value;setQuiz(next)}}>
      <option value="" disabled>Choose a label</option>{f.options!.map(o=><option key={o}>{o}</option>)}</select></label>)}
   </fieldset>:f.type==="choice"?<label key={f.key}>{f.label}<select name={f.key} required className={field} defaultValue="">
     <option value="" disabled>Choose</option>{f.options!.map(o=><option key={o}>{o}</option>)}</select></label>
   :<label key={f.key}>{f.label}{f.help&&<small className="block text-soft">{f.help}</small>}
     {f.area?<textarea name={f.key} required={!f.optional} maxLength={f.max} rows={5} className={field}/>
      :<input name={f.key} required={!f.optional} maxLength={f.type==="link"?500:f.max} type={f.type==="link"?"url":"text"}
        inputMode={f.type==="link"?"url":undefined} placeholder={f.type==="link"?"https://drive.google.com/…":undefined} className={field}/>}
     {f.words&&<small className="text-soft">{f.words[0]}–{f.words[1]} words</small>}
   </label>)}
  <p className="text-soft">{t.attemptsLeft} {t.attemptsLeft===1?"attempt":"attempts"} left. An admin reviews every sample.</p>
  <button disabled={busy} className={primary}><Send size={16}/>Submit sample</button>
  {error&&<p role="alert" className="font-semibold">{error}</p>}
 </form>;
}

function MyTrack({t,model}:{t:Mine;model:Extract<TracksModel,{admin:false}>}){
 const {busy,error,done,go}=useRun(model.run);
 const [items,setItems]=useState(t.equipment.filter(e=>e.checked).map(e=>e.id));
 const badge=t.joined?t.status:t.match?"Good match":"Build your match";
 return <article id={t.id} data-track={t.id} className={card}>
  <div className="flex items-center justify-between gap-2 flex-wrap">
   <span className={"rounded-lg px-3 py-1 font-bold "+(t.status==="Qualified"?"bg-emerald-500/20":t.match||t.joined?"bg-indigo-500/15":"bg-amber-500/15")}>{badge}</span>
   {t.pinned>0&&<a className="underline" href={t.forum}>{t.pinned} open {t.pinned===1?"task":"tasks"}</a>}
  </div>
  <div><h2 className="text-xl font-bold">{t.title}</h2><p>{t.summary}</p></div>
  {!t.joined?<>
   {!t.match&&<div className="rounded-2xl bg-amber-500/10 p-4"><p className="font-semibold">This track doesn’t match your profile yet. You can still join. These courses help you build the skills:</p>
    <ul className="mt-2 grid gap-1">{t.courses.map(c=><li key={c.id}><a className="underline inline-flex items-center gap-1" href={c.href}><GraduationCap size={15}/>{c.title}</a></li>)}</ul></div>}
   <p className="text-soft">When you join, your first name appears in Community and this forum. We send practice announcements by push, or by email if push is unavailable. You can mute them here.</p>
   <button disabled={busy} className={primary} onClick={()=>go("track-join",{track:t.id},"Joined. Check your equipment and send a sample.")}>Join track</button>
  </>:<>
   <div className="grid gap-2">
    <strong>{t.latest?"3 of 3 · Sample sent":t.checked?"2 of 3 · Try your sample":"1 of 3 · You’ve joined"}</strong>
    <progress className="w-full h-2 accent-emerald-500" aria-label="Track preparation" value={t.latest?3:t.checked?2:1} max={3}/>
    <p>Use what you have. You can practise and update your equipment later.</p>
    <label className="flex items-center gap-2"><input type="checkbox" checked={t.alerts} disabled={busy} onChange={e=>go("track-alerts",{track:t.id,enabled:e.target.checked})}/>Receive practice announcements</label>
   </div>
   <details className="rounded-2xl border p-4" open={!t.checked}>
    <summary className="cursor-pointer font-bold flex items-center gap-2"><ClipboardCheck size={16}/>Equipment you’ll need · {items.length} of {t.equipment.length}</summary>
    <div className="grid gap-2 mt-3">{t.equipment.map(e=><label key={e.id} className="flex gap-3 items-start">
     <input type="checkbox" className="mt-1 size-5" checked={items.includes(e.id)} onChange={x=>setItems(x.target.checked?[...items,e.id]:items.filter(i=>i!==e.id))}/>{e.label}</label>)}</div>
    <button disabled={busy} className={secondary+" mt-3"} onClick={()=>go("track-equipment",{track:t.id,items},"Equipment saved.")}>Save equipment</button>
   </details>
   <section className="rounded-2xl border p-4 grid gap-3">
    <h3 className="font-bold">Your sample</h3>
    {t.latest&&<div className="rounded-2xl bg-black/5 p-3">
     <p className="font-semibold">{t.latest.status==="Submitted"?"Waiting for review":t.latest.status==="Qualified"?"Qualified":"Needs another try"} · sent {day(t.latest.submitted)}{t.latest.score?" · quiz "+t.latest.score:""}</p>
     {t.latest.feedback&&<p>{t.latest.feedback}</p>}
    </div>}
    {t.canSubmit?<SampleForm t={t} steps={model.linkSteps} note={model.linkNote} run={model.run}/>:
     !t.latest||t.latest.status==="Try again"?<p>You’ve used all three attempts. Contact Support for another review.</p>:null}
   </section>
   <details className="rounded-2xl border p-4"><summary className="cursor-pointer font-bold flex items-center gap-2"><GraduationCap size={16}/>Suggested courses</summary>
    <ul className="mt-2 grid gap-1">{t.courses.map(c=><li key={c.id}><a className="underline" href={c.href}>{c.title}</a></li>)}</ul></details>
   <button className={secondary} type="button" onClick={()=>window.dispatchEvent(new CustomEvent("vetella-guide",{detail:t.id}))}>Ask the guide privately</button>
   <a className={primary} href={t.forum}><MessagesSquare size={16}/>Open the {t.title} forum</a>
   <button disabled={busy} className="underline text-soft justify-self-start" onClick={()=>confirm("Leave "+t.title+"? Your samples stay on record.")&&go("track-leave",{track:t.id})}>Leave track</button>
  </>}
  {done&&<p role="status" className="font-semibold">{done}</p>}
  {error&&<p role="alert" className="font-semibold">{error}</p>}
 </article>;
}

function ReviewForm({s,run}:{s:Review;run:Run}){
 const {busy,error,go}=useRun(run);
 return <form className="grid gap-2" onSubmit={e=>{
   e.preventDefault();
   const f=new FormData(e.currentTarget),decision=String((e.nativeEvent as SubmitEvent).submitter?.getAttribute("value"));
   go("track-review",{id:s.id,decision,feedback:String(f.get("feedback")??"")});
 }}>
  <label>Feedback for the contributor<textarea name="feedback" maxLength={1000} rows={3} className={field} placeholder="Required for Try again"/></label>
  <div className="flex gap-2 flex-wrap">
   <button disabled={busy} name="decision" value="Qualified" className={primary}><CheckCircle2 size={16}/>Qualified</button>
   <button disabled={busy} name="decision" value="Try again" className={secondary}>Try again</button>
  </div>
  {error&&<p role="alert" className="font-semibold">{error}</p>}
 </form>;
}

function AdminTrack({t,run}:{t:Admin;run:Run}){
 const [q,search]=useState("");
 const waiting=t.samples.filter(s=>s.status==="Submitted"),qualified=t.members.filter(m=>m.status==="Qualified").length;
 return <article id={t.id} data-track={t.id} className={card}>
  <div className="flex items-center justify-between gap-2 flex-wrap"><h2 className="text-xl font-bold">{t.title}</h2>
   <a className="underline inline-flex items-center gap-1" href={t.forum}>Forum<ArrowUpRight size={15}/></a></div>
  <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3">{Object.entries({Members:t.members.length,Qualified:qualified,"Samples to review":waiting.length,"Pinned tasks":t.pinned})
   .map(([k,v])=><div key={k} className="rounded-2xl bg-black/5 p-3"><dt className="text-soft">{k}</dt><dd className="text-xl font-bold">{v}</dd></div>)}</dl>
  <details open={!!waiting.length}><summary className="cursor-pointer font-bold py-2">Samples · {waiting.length} waiting · {t.samples.length} total</summary>
   {t.samples.map(s=><div key={s.id} className="border-t pt-3 mt-3 grid gap-2">
    <div className="flex justify-between gap-2 flex-wrap"><strong>{s.name}</strong><span>{s.status} · {day(s.submitted)}</span></div>
    <p className="text-soft">{s.email}</p>
    {s.score&&<p>Quiz score · {s.score}</p>}
    <dl className="grid gap-2">{s.answers.map(a=><div key={a.label}><dt className="font-semibold">{a.label}</dt>
     <dd className="whitespace-pre-wrap">{a.link?<a className="underline" href={a.value} target="_blank" rel="noopener noreferrer nofollow">{a.value}</a>:a.value}</dd></div>)}</dl>
    {s.status==="Submitted"?<ReviewForm s={s} run={run}/>:s.feedback&&<p>Feedback · {s.feedback}</p>}
   </div>)}
   {!t.samples.length&&<p className="text-soft">No samples yet.</p>}
  </details>
  <details><summary className="cursor-pointer font-bold py-2 flex items-center gap-2"><Users size={16}/>Members · {t.members.length}</summary>
   <input className={field} type="search" placeholder="Name, email or status" aria-label={"Search "+t.title+" members"} value={q} onChange={e=>search(e.target.value)}/>
   {t.members.filter(m=>[m.name,m.email,m.status].join(" ").toLowerCase().includes(q.toLowerCase())).map(m=><div key={m.email} className="border-t mt-3 pt-3">
    <strong>{m.name}</strong><p>{m.email}</p><p>{m.status} · joined {day(m.joined)} · equipment {m.equipment}</p></div>)}
  </details>
  <details><summary className="cursor-pointer font-bold py-2">Profile matches not yet joined · {t.suggested.length}</summary>
   <p className="text-soft">Contributors whose specialty fits this track.</p>
   {t.suggested.map(p=><p key={p.email} className="border-t mt-2 pt-2">{p.name} · {p.email}</p>)}
  </details>
 </article>;
}

export function Tracks({model}:{model:TracksModel}){
 // Emails and notifications link to /workspace/tracks?item=<track>: open that track, and its samples for admins.
 useEffect(()=>{
  const id=new URLSearchParams(location.search).get("item");
  const target=id&&document.querySelector<HTMLElement>('[data-track="'+CSS.escape(id)+'"]');
  if(!target)return;
  if(model.admin){const samples=target.querySelector("details");if(samples)samples.open=true;}
  requestAnimationFrame(()=>target.scrollIntoView({block:"start"}));
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[]);
 const rows=model.admin?model.rows:[...model.rows].sort((a,b)=>Number(b.joined)-Number(a.joined)||Number(b.match)-Number(a.match));
 return <div className="grid grid-cols-1 gap-4 min-w-0">
  <section className="rounded-3xl bg-linear-to-br from-[#235ce2] to-[#122852] text-white p-5">
   <Compass className="text-[#cdf36b]"/><h2 className="text-xl mt-3 font-bold">{model.admin?"Tracks":"Choose your tracks"}</h2>
   <p className="my-2 text-sm">{model.admin?"Who is in each kind of work, their samples and their forums. New tasks are pinned to the matching forum automatically.":
    "Join the kinds of work you want. Each track lists the equipment you need, asks for a short sample and has its own forum where new tasks are pinned. Tracks marked Good match fit your profile, but you can join any track."}</p>
  </section>
  {model.admin?rows.map(t=><AdminTrack key={t.id} t={t as Admin} run={model.run}/>):rows.map(t=><MyTrack key={t.id} t={t as Mine} model={model}/>)}
 </div>;
}
