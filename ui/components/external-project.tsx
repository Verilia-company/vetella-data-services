"use client";
import {useEffect,useRef,useState} from "react";
import {TrainplexStatus,type CheckTrainplex} from "./trainplex-status";
import {StepsArt,TrainingPlayer} from "./training-player";
import {Camera,ClipboardCheck,BookOpenCheck,Smartphone,KeyRound,FileCheck2,ChevronRight,Circle,CheckCircle2,LockKeyhole,Copy,ArrowUpRight} from "lucide-react";
type DocumentText={title:string;paragraphs:string[]};
export type Journey={steps:{label:string;done:boolean;reported?:boolean}[];current:string;next:string;progress:boolean};
export type External={
 trainplex?:CheckTrainplex;trainplexAccount?:string;
 helpTopics?:{id:string;label:string;tip:string}[];helpTopic?:string;
 country?:string;chat?:string;journey?:Journey;reminders?:boolean;videoConfirmed?:boolean;
 registerIntent?:()=>void;startProject?:boolean;details?:string;provider:string;version:string;revision:string;eligible:boolean;ready:boolean;withdrawn:boolean;
 documents:DocumentText[];signatures:{at:string;signer:string}[];stages:string[];
 result?:string;status?:string;kit?:{reviewed:boolean;seconds:number;minimum:number;passed:boolean;player?:string;alternate?:string;codeAccess:boolean;appAccess:boolean;code:string;ios:string;android:string;steps:string[];guidelines:string[]};
 pulse:(seconds:number,revision:string)=>Promise<{seconds:number}>;
 save:(input:object)=>Promise<void>
};
const primary="inline-flex items-center justify-center gap-2 rounded-xl bg-[#cdf36b] text-[#102142] min-h-12 px-4 font-bold disabled:opacity-50";
const secondary="inline-flex items-center justify-center gap-2 rounded-xl border px-3 min-h-11 font-semibold disabled:opacity-50";
export function ExternalProject({project:p,title,description,feedback}:{project:External;title:string;description:string;feedback?:string}){
 const kit=p.kit;
 const [tab,select]=useState(p.ready?(p.journey?.progress?"Progress":"Resources"):(p.startProject||p.signatures.length)?"Register":"Details"),[adult,confirmAdult]=useState(false);
 const [busy,lock]=useState(false),[error,warn]=useState(""),[copied,copy]=useState(false);
 const [confirmed,confirmSet]=useState(false),[privacy,consent]=useState(false);
 const [read,accept]=useState(false);
 const [topicId,pickTopic]=useState("");
 const intentSent=useRef(false);
 useEffect(()=>{
   if(tab==="Register"&&p.eligible&&!p.withdrawn&&!p.signatures.length&&!intentSent.current){
     intentSent.current=true;
     p.registerIntent?.();
   }
 },[tab,p]);
 const activeHelp=p.helpTopics?.find(t=>t.id===p.helpTopic);
 const chosen=activeHelp||p.helpTopics?.find(t=>t.id===topicId);
 const journey=p.journey;
 const completed=journey?.steps.filter(step=>step.done).length??0;
 const nav=useRef<HTMLElement>(null);
 const previousCount=useRef(p.signatures.length);
 useEffect(()=>{
   const advanced=p.signatures.length>previousCount.current;
   previousCount.current=p.signatures.length;
   if(!advanced||p.withdrawn)return;
   select(p.ready?"Resources":"Register");
   const frame=requestAnimationFrame(()=>nav.current?.scrollIntoView({block:"start"}));
   return ()=>cancelAnimationFrame(frame);
 },[p.signatures.length,p.ready,p.withdrawn]);
 async function save(operation:string,fields:object={}){
   if(busy)return;
   lock(true);warn("");
   try{await p.save({operation,revision:p.revision,...fields});
     if(operation==="submit")select("Progress");
     if(["guidelines","video-confirmed","submit"].includes(operation))requestAnimationFrame(()=>nav.current?.scrollIntoView({block:"start"}));
   }
   catch(e){warn(e instanceof Error?e.message:"Please retry.");nav.current?.scrollIntoView({block:"start"})}
   finally{lock(false)}
 }
 return <section className="grid min-w-0 grid-cols-1 gap-4 text-sm leading-relaxed [overflow-wrap:anywhere]">
   {p.ready&&journey?<header className="rounded-3xl bg-linear-to-br from-[#2557c7] to-[#102452] p-5 text-white">
    <div className="flex items-center justify-between gap-2"><div><span className="text-xs font-bold tracking-widest text-[#cdf36b]">TRUE FACE · 18+</span>
    <h2 className="my-2 text-xl font-bold" style={{color:"white"}}>{journey.next}</h2>
    <span className="text-xs">US$4 per approved full set · Vendor code required</span></div><StepsArt/></div>
    <div className="mb-1 mt-3 flex justify-between text-xs font-bold"><span>{completed} of {journey.steps.length} steps recorded</span><span>{Math.round(completed*100/journey.steps.length)}%</span></div>
    <div className="h-2 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-[#cdf36b]" style={{width:(completed*100/journey.steps.length)+"%"}}/></div>
   </header>:<header className="external-project-hero rounded-3xl bg-linear-to-br from-[#2055cd] to-[#102452] p-5 text-white">
    <small className="font-bold tracking-wide">IMAGE COLLECTION · 18+</small>
    <h2 className="my-2 text-2xl font-bold">{title}</h2>
    <p>{description}</p><p className="project-reward mt-4 font-bold">$4 USD per approved full set</p>
    <p>One set per person · Until 28 February 2027, subject to availability</p>
          <div className="mt-4 rounded-xl bg-[#cdf36b] p-3 text-sm leading-relaxed" style={{color:"#102142"}}><strong className="block">Vendor code required for payment</strong>Enter Vetella’s vendor code in Train Plex before submitting. Without it, your work won’t be linked to Vetella and we can’t pay you. Review the guidelines in Resources to unlock the code.</div>
   </header>}
   <nav ref={nav} className="grid scroll-mt-4 grid-cols-2 gap-1 sm:grid-cols-4" aria-label="Project sections">{["Details",p.ready?"Documents":"Register","Resources","Progress"].map((item,i)=>
     <button type="button" key={item} disabled={i>1&&!p.ready} aria-pressed={tab===item} onClick={()=>{warn("");select(item)}} className={"flex items-center justify-center gap-1 rounded-xl py-3 text-xs font-bold disabled:opacity-60 "+(tab===item?"bg-[#2248ae] text-white":"bg-panel")}>{i>1&&!p.ready&&<LockKeyhole size={13}/>}{item}</button>)}</nav>
   {p.withdrawn?<p>Participation stopped. Contact support about any previous submission or payment.</p>:<>
   {error&&<p role="alert" className="rounded-xl border border-red-400 bg-red-500/10 p-3">{error}</p>}
   {p.ready&&p.trainplex&&p.trainplexAccount&&(tab==="Resources"||tab==="Progress")&&<TrainplexStatus key={p.trainplexAccount} account={p.trainplexAccount} check={p.trainplex}/>}
   {p.ready&&p.helpTopics?.length&&(!p.result||p.result==="Revision requested")&&(tab==="Progress"||tab==="Resources")?
    <section className="grid gap-3 rounded-2xl border border-blue-400/40 bg-panel p-4">
     {activeHelp?<div role="status">
       <h3 className="font-bold">Help requested · {activeHelp.label}</h3>
       <p>Our team has your request. Check Notifications for a reply. Project reminders are paused while this is open.</p>
     </div>:<label className="grid gap-2 font-semibold">Where are you stuck?
      <select className="min-h-11 w-full min-w-0 rounded-xl border bg-panel px-2 text-sm font-normal" value={topicId} onChange={e=>pickTopic(e.target.value)} disabled={busy}>
       <option value="">Choose a step for help</option>
       {p.helpTopics.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}
      </select>
     </label>}
     {chosen&&<div className="grid gap-2" aria-live="polite">
       <p>{chosen.tip}</p>
       {chosen.id==="review"&&tab!=="Progress"&&<button type="button" className={primary} onClick={()=>select("Progress")}>Open Progress</button>}
       {activeHelp?<button type="button" className={secondary} disabled={busy} onClick={()=>save("project-help",{topic:null})}>I’ve resolved this</button>:<>
         <p className="text-xs text-soft">Still stuck? Send just this topic to our admins with your Vetella profile. Nothing is posted in the group.</p>
         <button type="button" className={secondary} disabled={busy} onClick={()=>save("project-help",{topic:chosen.id})}>Ask Vetella privately</button>
       </>}
     </div>}
    </section>:null}
   {tab==="Details"&&<article className="grid gap-4 rounded-2xl bg-panel p-5">
     <h3 className="font-bold">Project details</h3>
     <p className="whitespace-pre-line">{p.details}</p>
     <button type="button" className={primary} onClick={()=>select(p.ready?"Resources":"Register")}>{p.ready?"Open resources":"Review documents and register"}</button>
   </article>}
   {(tab==="Register"||tab==="Documents")&&<div className="grid gap-3">
    <div className="rounded-2xl bg-panel p-4"><b aria-live="polite">{p.signatures.length} of 2 documents signed</b>
    <p>{p.ready?"Both documents are signed. You can review them here.":p.signatures.length?"Read the second document before signing. Signing opens the project resources.":"Read the first document before signing. The second document will appear after you sign the first."} Signing is voluntary and applies only to this project.</p>
    {!p.eligible&&<p className="mt-2">Confirm your country of residence to register. <a className="underline" href="/workspace/profile">Check your profile</a></p>}</div>
    {p.documents.slice(0,p.signatures.length+1).map((d,i)=>{
      const signed=p.signatures[i];
      return <details key={d.title} open={!signed&&i===p.signatures.length} className="rounded-2xl bg-panel p-4">
       <summary className="cursor-pointer font-bold">{i+1}. {d.title} {signed&&"✓"}</summary>
       <p className="my-2 text-xs text-soft">Version {p.version}</p>
       {d.paragraphs.map((line,j)=><p key={j} className="mb-3">{line}</p>)}
       {signed?<p className="font-bold">Signed by {signed.signer} · {new Date(signed.at).toLocaleString("en-GB",{timeZone:"Africa/Kampala"})} EAT</p>:p.eligible&&i===p.signatures.length&&<>
        {i===0&&<label className="flex gap-2 py-3"><input type="checkbox" className="size-5 shrink-0" checked={adult} onChange={e=>confirmAdult(e.target.checked)}/>I am 18 or older, live in {p.country} and am participating for myself.</label>}
        <p className="mb-3">By clicking Sign document I agree to this document and sign electronically using my Vetella account.</p>
        <button type="button" disabled={busy||(!i&&!adult)} className={primary} onClick={()=>save("sign",{index:i,country:p.country,adult:adult||!!p.signatures[0],locationConfirmed:adult||!!p.signatures[0]})}>Sign document</button>
       </>}
      </details>
    })}
    {p.ready&&<button className={primary} onClick={()=>select("Resources")}>Open resources</button>}
    {!!p.signatures.length&&<button className="underline" disabled={busy} onClick={()=>window.confirm("Stop participating and lock resources? Contact the partner separately about data already submitted.")&&save("withdraw")}>Stop participating</button>}
   </div>}
   {tab==="Resources"&&p.result&&p.result!=="Revision requested"?<section className="grid gap-3 rounded-2xl bg-panel p-4"><b>Your existing submission is saved.</b><p>No further training is needed while your submission is under review or approved.</p><button className={secondary} onClick={()=>select("Progress")}>See review status</button></section>:tab==="Resources"&&(kit?<div className="grid min-w-0 gap-4">
    {p.result==="Revision requested"&&<p className="rounded-2xl bg-panel p-4">Your original submission is saved. {feedback} Correct your existing set in Train Plex.</p>}
    <section className="grid min-w-0 gap-3 rounded-2xl bg-panel p-4">
     <details open={!kit.reviewed}><summary className="cursor-pointer font-bold"><BookOpenCheck className="mr-2 inline" size={19}/>{kit.reviewed?"Guidelines reviewed":"Read the guidelines"}</summary>
       <ul className="my-4 space-y-3">{kit.guidelines.map((s,i)=><li className="flex gap-3" key={i}><span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#e6edff] font-bold text-[#163279]">{i+1}</span>{s}</li>)}</ul>
       <p>Use the Vetella vendor code to qualify for payment. Only upload photos in Train Plex after reviewing the TELUS privacy agreement.</p>
     </details>
     {!kit.reviewed&&<><label className="flex gap-2"><input className="size-5 shrink-0" type="checkbox" checked={read} onChange={e=>accept(e.target.checked)}/>I’ve read the guidelines and understand how to protect my photos.</label>
     <button disabled={busy||!read} className={primary} onClick={()=>save("guidelines",{agreed:read})}>Show steps and vendor code <ChevronRight size={18}/></button></>}
    </section>
    {!kit.reviewed?<div className="grid gap-3 rounded-2xl bg-panel p-4 text-soft">
      <span><LockKeyhole size={15} className="mr-2 inline"/>Vendor code and Train Plex links</span>
      <span><LockKeyhole size={15} className="mr-2 inline"/>Request review</span>
    </div>:<>
     <section id="train-plex-download" className="grid scroll-mt-4 gap-3 rounded-2xl bg-panel p-4">
       <h3 className="flex items-center gap-2 text-base font-bold"><Smartphone size={20}/>1. Download Train Plex</h3>
       <p>Choose your phone below. Install Train Plex, sign in or create your account, then return here for the vendor code.</p>
       <p className="rounded-xl bg-blue-500/10 p-3"><b>No verification code?</b> If sign-up is incomplete, choose Google in the TrainPlex app with the same email. If you already have an account, sign in to keep your draft.</p>
       <div className="grid gap-2 sm:grid-cols-2">{[[kit.android,"Android · Google Play","android"],[kit.ios,"iPhone · App Store","ios"]].map(([href,label,store])=><a key={store} href={href} target="_blank" rel="noreferrer" onClick={()=>void save("app-access",{store})} className={secondary}>{label}<ArrowUpRight size={16}/></a>)}</div>
       {!kit.appAccess?<button disabled={busy} className="min-h-11 underline" onClick={()=>save("app-access",{store:"existing"})}>I already have Train Plex</button>:<span className="flex items-center gap-2 text-soft"><CheckCircle2 size={16}/>App step recorded</span>}
     </section>
     <section id="train-plex-code" className="grid scroll-mt-4 gap-3 rounded-2xl border-2 border-[#97c533] bg-panel p-4">
       <h3 className="flex items-center gap-2 text-base font-bold"><KeyRound size={20}/>2. Enter Vetella’s vendor code</h3>
       <p>Open the True Face task in Train Plex. Paste this code into the vendor code field and check that it matches before submitting.</p>
       <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#102452] p-3 text-white">
        <strong className="select-all text-2xl tracking-wider" style={{color:"white"}}>{kit.code}</strong>
        <button disabled={busy} className={primary} onClick={async()=>{
          try{await navigator.clipboard.writeText(kit.code);copy(true);await save("code-access",{method:"copy"})}
          catch{copy(false);warn("Copy is unavailable. Enter the code manually in Train Plex, then choose the manual entry option.")}
        }}><Copy size={16}/>{copied?"Copied":"Copy code"}</button>
       </div>
       {!kit.codeAccess&&<button disabled={busy} className="min-h-11 underline" onClick={()=>save("code-access",{method:"reveal"})}>I’ll enter the code manually</button>}
       <p><b>Required for payment.</b> Copying the code alone is not enough. Vetella can only pay for an approved set linked to this code.</p>
       <p>Only seeing a referral field, or already submitted without the code? Keep your existing set. <button type="button" className="underline" onClick={()=>{pickTopic("vendor");nav.current?.scrollIntoView({block:"start"})}}>Get private help</button></p>
     </section>
     <section className="grid gap-3 rounded-2xl bg-panel p-4">
       <h3 className="flex items-center gap-2 text-base font-bold"><Camera size={20}/>3. Complete your photo set</h3>
       <p>Review the TELUS privacy agreement in Train Plex. If you agree, complete verification and follow the app’s instructions for selfies, head poses and older photos. Upload your own photos only in Train Plex.</p>
       <details><summary className="cursor-pointer py-2 font-semibold">Detailed instructions</summary>
        <ol className="ml-5 list-decimal space-y-3">{kit.steps.map((s,i)=><li key={i}>{s}</li>)}</ol>
       </details>
       <button className={secondary} onClick={()=>{const video=document.getElementById("true-face-intro") as HTMLDetailsElement|null;if(video){video.open=true;video.scrollIntoView({block:"start"})}}}>Watch the optional guide <ChevronRight size={16}/></button>
     </section>
     <section className="grid gap-3 rounded-2xl bg-panel p-4">
       <h3 className="flex items-center gap-2 text-base font-bold"><ClipboardCheck size={20}/>4. Submit and request review</h3>
       <p>If you see Draft, reopen the same set and check for unfinished steps. After Train Plex confirms submission, return to Vetella and request review once. We’ll check the full set and vendor attribution before crediting $4.</p>
       {!kit.appAccess?<a className={secondary} href="#train-plex-download">Complete step 1 · Get the app</a>:!kit.codeAccess?<a className={secondary} href="#train-plex-code">Complete step 2 · Get the code</a>:<button disabled={busy} className={primary} onClick={()=>{select("Progress");requestAnimationFrame(()=>nav.current?.scrollIntoView({block:"start"}))}}>Go to payment review <ChevronRight size={18}/></button>}
       <a className="text-center underline" href="/workspace/earnings">Track approved earnings</a>
     </section>
     <details id="true-face-intro" className="min-w-0 scroll-mt-4 rounded-2xl bg-panel p-4">
      <summary className="cursor-pointer font-semibold">{kit.passed?"✓ Replay introduction":"Watch the introduction · Optional"}</summary>
      <p className="my-3">You can use the vendor code and continue without watching the video or taking the quiz.</p>
      {kit.alternate&&<a className="mb-3 inline-flex items-center gap-1 underline" target="_blank" rel="noreferrer" href={kit.alternate}>Watch on Google Drive <ArrowUpRight size={16}/></a>}
      {kit.passed?<video src={kit.player} controls playsInline preload="none" className="aspect-video w-full rounded-xl bg-black"/>:
       <TrainingPlayer src={kit.player} seconds={kit.seconds} minimum={kit.minimum} busy={busy}
        save={seconds=>p.pulse(seconds,p.revision)} finish={answers=>save("video-confirmed",answers)}/>}
     </details>
    </>}
   </div>:<p>Resources are unavailable. Please check the deadline or contact support.</p>)}
   {tab==="Progress"&&journey&&<section className="grid gap-4 rounded-2xl bg-panel p-4">
    <h3 className="flex items-center gap-2 font-bold"><FileCheck2 size={20}/>Project checklist</h3>
    <ol>{journey.steps.map((step,i)=>{
      const active=i===journey.steps.findIndex(s=>!s.done);
      const Icon=step.done?CheckCircle2:active?Circle:LockKeyhole;
      const dest=i<2?"Documents":i<5&&(!p.result||p.result==="Revision requested")?"Resources":"";
      const content=<><Icon size={19} className={step.done?"shrink-0 text-emerald-600":"shrink-0 text-soft"}/><span className="flex-1 text-left">{step.label}</span><span className="text-xs text-soft">{step.done?"Recorded":active?"Next":"Pending"}</span></>;
      return <li className="border-b border-current/10" key={step.label}>{dest&&i<=completed?<button className="flex min-h-12 w-full items-center gap-3" onClick={()=>select(dest)}>{content}<ChevronRight size={16}/></button>:<div className="flex min-h-12 items-center gap-3">{content}</div>}</li>
    })}</ol>
    {feedback&&<p>{feedback}</p>}
    {p.result&&<b>{p.result}</b>}
    {p.result==="Submitted"&&<p>We have your review request. No further upload is needed. We’ll check client approval and the link to Vetella before crediting your <a className="underline" href="/workspace/earnings">Earnings</a>.</p>}
    {(!p.result||p.result==="Revision requested")&&(kit?.appAccess&&kit.reviewed&&kit.codeAccess?<div className="grid gap-4">
     <h3 className="font-bold">Request payment review</h3>
     <label className="flex gap-2"><input className="size-5 shrink-0" type="checkbox" checked={privacy} onChange={e=>consent(e.target.checked)}/>I completed verification and agreed to the TELUS terms before uploading.</label>
     <label className="flex gap-2"><input className="size-5 shrink-0" type="checkbox" checked={confirmed} onChange={e=>confirmSet(e.target.checked)}/>I entered Vetella’s vendor code and submitted my full set in Train Plex.</label>
     <button className={primary} disabled={busy||!confirmed||!privacy} onClick={()=>save("submit",{fullSet:confirmed,vendorCodeEntered:confirmed,partnerConsent:privacy})}>Request review</button>
    </div>:<button className={primary} onClick={()=>select("Resources")}>Continue in Resources</button>)}
    {p.result==="Approved"&&<a href="/workspace/earnings" className={primary}>View earnings</a>}
    <p className="text-soft">Opening a link doesn’t verify an installation or a submission. Vetella checks the partner report for approval and vendor attribution.</p>
   </section>}
   {p.ready&&!p.result&&<label className="flex items-center gap-2"><input className="size-5" type="checkbox" disabled={busy} checked={p.reminders!==false} onChange={e=>save("reminders",{enabled:e.target.checked})}/>Remind me if I pause this project</label>}
   {p.ready&&p.chat&&<a className={secondary+" bg-panel"} href={p.chat}>Open task chat <ArrowUpRight size={16}/></a>}
   </>}

   <a href="/workspace/support" className="underline">Get project support</a>
 </section>
}

export type EditableProject={
 id:string;updated:string;title:string;description:string;projectDetails:string;status:string;
 projectGuidance?:{steps:string[];guidelines:string[];video:string};
};
export function ProjectEditor({project:t,actions}:{project:EditableProject;actions:{close:()=>void;save:(input:object)=>Promise<void>}}){
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const kit=t.projectGuidance;
 const field="mt-1 block w-full rounded-xl border bg-panel p-3 font-normal";
 return <form className="mx-auto grid w-full min-w-0 max-w-3xl gap-5 p-4 text-sm" onSubmit={async e=>{
   e.preventDefault();
   if(busy)return;
   const values=Object.fromEntries(new FormData(e.currentTarget));
   setBusy(true);setError("");
   try{await actions.save({...values,mode:"project-details",id:t.id,expected:t.updated})}
   catch(e){setError(e instanceof Error?e.message:"Could not save. Please retry.")}
   finally{setBusy(false)}
 }}>
   <header><h2 className="text-xl font-bold">Edit project details</h2>
    <p>Payment, eligibility, deadline and signed documents stay unchanged. Keep the details consistent with those terms.</p>
   </header>
   <fieldset className="grid min-w-0 gap-4 rounded-2xl bg-panel p-4">
    <h3 className="font-bold">Visible before registration</h3>
    <label>Project title<input className={field} required maxLength={100} name="title" defaultValue={t.title}/></label>
    <label>Short description<textarea className={field} required maxLength={300} rows={3} name="description" defaultValue={t.description}/></label>
    <label>Project details<textarea className={field} required maxLength={4000} rows={9} name="projectDetails" defaultValue={t.projectDetails}/></label>
   </fieldset>
   {kit?<fieldset className="grid min-w-0 gap-4 rounded-2xl bg-panel p-4">
    <h3 className="font-bold">Resources after signing</h3>
    <label>Tracked video · Contact operations to change the recording<input readOnly className={field} required maxLength={500} name="video" defaultValue={"https://drive.google.com/file/d/"+kit.video+"/view"}/></label>
    <label>Steps · one per line<textarea className={field} required maxLength={8000} rows={8} name="steps" defaultValue={kit.steps.join("\n")}/></label>
    <label>Guidelines · one per line<textarea className={field} required maxLength={8000} rows={8} name="guidelines" defaultValue={kit.guidelines.join("\n")}/></label>
   </fieldset>:<p role="alert">Project resources are unavailable. Reload before editing.</p>}
   {error&&<p role="alert">{error}</p>}
   <div className="flex flex-wrap gap-3">
    <button className={primary} disabled={!kit||busy}>{busy?"Saving…":t.status==="published"?"Save live changes":"Save draft"}</button>
    <button type="button" className={secondary} disabled={busy} onClick={actions.close}>Cancel</button>
   </div>
 </form>
}
