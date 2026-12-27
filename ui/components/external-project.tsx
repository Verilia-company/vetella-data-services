"use client";
import {useEffect,useRef,useState} from "react";
import {CheckCircle2,LockKeyhole,Copy,ArrowUpRight} from "lucide-react";
type DocumentText={title:string;paragraphs:string[]};
export type Journey={steps:{label:string;done:boolean;reported?:boolean}[];current:string;next:string;progress:boolean};
export type External={
 country?:string;chat?:string;journey?:Journey;reminders?:boolean;videoConfirmed?:boolean;
 startProject?:boolean;details?:string;provider:string;version:string;revision:string;eligible:boolean;ready:boolean;withdrawn:boolean;
 documents:DocumentText[];signatures:{at:string;signer:string}[];stages:string[];
 result?:string;status?:string;kit?:{video:string;code:string;ios:string;android:string;steps:string[];guidelines:string[]};
 save:(input:object)=>Promise<void>
};
const primary="inline-flex items-center justify-center gap-2 rounded-xl bg-[#cdf36b] text-[#102142] min-h-12 px-4 font-bold disabled:opacity-50";
const secondary="inline-flex items-center justify-center gap-2 rounded-xl border px-3 min-h-11 font-semibold disabled:opacity-50";
export function ExternalProject({project:p,title,description,feedback}:{project:External;title:string;description:string;feedback?:string}){
 const kit=p.kit;
 const [tab,select]=useState(p.ready?(p.journey?.progress?"Progress":"Resources"):(p.startProject||p.signatures.length)?"Register":"Details"),[adult,confirmAdult]=useState(false);
 const [busy,lock]=useState(false),[error,warn]=useState(""),[copied,copy]=useState(false);
 const [confirmed,confirmSet]=useState(false),[privacy,consent]=useState(false);
 const [stage,choose]=useState(p.status&&p.stages.includes(p.status)?p.status:p.stages[0]);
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
   try{await p.save({operation,revision:p.revision,...fields})}
   catch(e){warn(e instanceof Error?e.message:"Please retry.")}
   finally{lock(false)}
 }
 return <section className="grid min-w-0 grid-cols-1 gap-4 text-sm leading-relaxed [overflow-wrap:anywhere]">
   <header className="external-project-hero rounded-3xl bg-linear-to-br from-[#2055cd] to-[#102452] p-5 text-white">
    <small className="font-bold tracking-wide">IMAGE COLLECTION · 18+</small>
    <h2 className="my-2 text-2xl font-bold">{title}</h2>
    <p>{description}</p><p className="project-reward mt-4 font-bold">$4 USD per approved full set</p>
    <p>One set per person · Until 28 February 2027, subject to availability</p>
          <div className="mt-4 rounded-xl bg-[#cdf36b] p-3 text-sm leading-relaxed" style={{color:"#102142"}}><strong className="block">Vendor code required for payment</strong>Enter Vetella’s vendor code in Train Plex before submitting. Without it, your work won’t be linked to Vetella and we can’t pay you. Find the code in Resources after signing both documents.</div>
   </header>
   <nav ref={nav} className="grid scroll-mt-4 grid-cols-2 gap-1 sm:grid-cols-4" aria-label="Project sections">{["Details",p.ready?"Documents":"Register","Resources","Progress"].map((item,i)=>
     <button type="button" key={item} disabled={i>1&&!p.ready} aria-pressed={tab===item} onClick={()=>{warn("");select(item)}} className={"flex items-center justify-center gap-1 rounded-xl py-3 text-xs font-bold disabled:opacity-60 "+(tab===item?"bg-[#2248ae] text-white":"bg-panel")}>{i>1&&!p.ready&&<LockKeyhole size={13}/>}{item}</button>)}</nav>
   {p.withdrawn?<p>Participation stopped. Contact support about any previous submission or payment.</p>:<>
   {p.ready&&p.chat&&!p.withdrawn&&<a className={secondary+" bg-panel"} href={p.chat}>Open task chat <ArrowUpRight size={16}/></a>}
   {journey&&<article className="grid gap-2 rounded-2xl bg-panel p-4">
     <b aria-live="polite">{journey.current} · {completed} of {journey.steps.length} steps recorded</b>
     <progress className="w-full accent-blue-600" value={completed} max={journey.steps.length}/>
     <strong>{journey.next}</strong>
     {journey.current==="Blocked"&&<a className={secondary} href="/workspace/support">Get help</a>}
     {journey.current==="Paid"&&<a className={secondary} href="/workspace/earnings">View earnings</a>}
     <details><summary className="cursor-pointer py-2 font-semibold">Your project checklist</summary>
       <ol>{journey.steps.map(step=><li className="flex gap-2 py-1" key={step.label}><span aria-label={step.done?"Recorded":"Pending"}>{step.done?"✓":"○"}</span>{step.label}{step.reported&&step.done?" · Self-reported":""}</li>)}</ol>
       <p>Video and Train Plex activity are based on your updates. Vetella verifies approval separately.</p>
     </details>
     {!p.result&&<label className="flex gap-2"><input type="checkbox" disabled={busy} checked={p.reminders!==false} onChange={e=>save("reminders",{enabled:e.target.checked})}/>Remind me if I pause this project</label>}
   </article>}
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
   {tab==="Resources"&&(kit?<div className="grid min-w-0 grid-cols-1 gap-4">
    <section className="grid gap-2 rounded-2xl border-2 border-[#97c533] bg-panel p-4">
     <h3 className="text-lg font-bold">Your Vetella vendor code</h3><div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#102452] text-white p-3"><strong className="select-all text-2xl tracking-wider">{kit.code}</strong>
     <button className={primary} onClick={async()=>{try{await navigator.clipboard.writeText(kit.code);copy(true)}catch{warn("Select the vendor code and copy it manually.")}}}><Copy size={16}/>{copied?"Copied":"Copy code"}</button></div>
     <p>Paste this code in the vendor field when you open the task in Train Plex. Check it before uploading your photos. A referral link alone won’t qualify you for payment.</p>
     <a className="underline" href="/workspace/support">Already submitted without the code? Contact support before submitting again.</a>
    </section>
    <section className="rounded-2xl bg-panel p-4">
     <h3 className="mb-3 text-base font-bold">{p.videoConfirmed?"✓ Introduction watched":"Watch the introduction"}</h3>
     <iframe className="aspect-video w-full rounded-xl border-0 bg-black" title="Project introduction" src={"https://drive.google.com/file/d/"+kit.video+"/preview"} allow="fullscreen; autoplay" allowFullScreen referrerPolicy="no-referrer"/>
     <a href={"https://drive.google.com/file/d/"+kit.video+"/view"} target="_blank" rel="noreferrer" className="mt-3 inline-block underline">Open video in Google Drive ↗</a>
     {!p.videoConfirmed&&!p.result&&<button className={secondary+" mt-3 w-full"} disabled={busy} onClick={()=>save("video-confirmed")}>I watched the introduction</button>}
    </section>
    <section className="grid gap-3 rounded-2xl bg-panel p-4">
     <h3 className="text-base font-bold">Download {p.provider}</h3>
     <div className="flex flex-wrap gap-2">{[[kit.android,"Google Play"],[kit.ios,"App Store"]].map(([href,label])=><a key={label} href={href} target="_blank" rel="noreferrer" className={secondary}>{label}<ArrowUpRight size={16}/></a>)}</div>
     {p.videoConfirmed&&!p.result&&p.status==="Registered"&&<button type="button" className={primary} disabled={busy} onClick={()=>save("progress",{status:"App installed"})}>I installed Train Plex</button>}
    </section>
    <section className="grid gap-3 rounded-2xl bg-panel p-4"><h3 className="text-base font-bold">How to complete your set</h3>
     <ol className="ml-5 list-decimal space-y-3">{kit.steps.map(s=><li key={s}>{s}</li>)}</ol>
     <h3 className="text-base font-bold">Quality and privacy guidelines</h3>
     <ul className="ml-5 list-disc space-y-2">{kit.guidelines.map(s=><li key={s}>{s}</li>)}</ul>
    </section>
    <button className={primary} onClick={()=>select("Progress")}>Update progress</button>
   </div>:<p>Resources are unavailable. Please check the deadline or contact support before starting.</p>)}
   {tab==="Progress"&&<section className="grid gap-4 rounded-2xl bg-panel p-4">
    <h3 className="flex items-center gap-2 text-base font-bold"><CheckCircle2 size={18}/>{p.result||p.status||"Registered"}</h3>
    {feedback&&<p>{feedback}</p>}
    {kit&&(!p.result||p.result==="Revision requested")&&<>
     <button type="button" className={secondary} onClick={()=>select("Resources")}>Video, app links and vendor code</button>
     <label>Where are you now?<select value={stage} className="mt-2 block w-full rounded-xl border bg-panel p-3" onChange={e=>choose(e.target.value)}>{p.stages.map(s=><option key={s}>{s}</option>)}</select></label>
     <button className={secondary} disabled={busy} onClick={()=>save("progress",{status:stage})}>Save progress</button>
     <h3 className="border-t pt-4 font-bold">Request payment review</h3>
     <label className="flex gap-2"><input type="checkbox" checked={privacy} onChange={e=>consent(e.target.checked)}/>I completed participant verification and agreed to the TELUS privacy terms before submitting photos.</label>
     <label className="flex gap-2"><input type="checkbox" checked={confirmed} onChange={e=>confirmSet(e.target.checked)}/>I entered Vetella’s vendor code in Train Plex and submitted my full set. I understand Vetella can only pay for an approved set linked to that code.</label>
     <button className={primary} disabled={busy||!confirmed||!privacy} onClick={()=>save("submit",{fullSet:confirmed,vendorCodeEntered:confirmed,partnerConsent:privacy})}>Request review</button>
    </>}
    <p>Vetella checks the partner’s approval report before crediting your earnings. Do not send images here.</p>
   </section>}
   </>}
   {error&&<p role="alert" className="rounded-xl bg-red-500/10 p-3">{error}</p>}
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
    <label>Intro video · Google Drive link<input className={field} required maxLength={500} name="video" defaultValue={"https://drive.google.com/file/d/"+kit.video+"/view"}/></label>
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
