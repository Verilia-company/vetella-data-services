"use client";
import {useState} from "react";
import {CalendarClock,CheckCircle2,Link2,Search,Users,ArrowUpRight} from "lucide-react";

type Person={id:string;name:string;email:string;availability:string;ready:boolean;pilot?:string;result?:string;pilotPay?:string};
type Opportunity={
 id:string;title:string;description:string;stage:string;skill:string;criteria?:string;cap:number|null;
 count:number;currency:string;roster:Person[];training:{title:string;url:string}[];
 base:string;total:string;extra:string;bonus:boolean;pending:boolean;estimate:string|null;forecast?:{units:number;revenue:string;bonuses:string;retained:string;negative:boolean;referral:string};
 run:(action:string,input:object)=>Promise<void>;
};
export type PipelineModel={admin:boolean;rows:Opportunity[]};
const primary="rounded-xl px-4 min-h-11 inline-flex gap-2 items-center justify-center font-bold bg-[#cdf36b] text-[#102142] disabled:opacity-50";
const secondary="rounded-xl border border-current/25 px-3 min-h-11 inline-flex gap-2 items-center justify-center font-semibold disabled:opacity-50";
const field="block w-full min-w-0 rounded-xl border bg-panel px-3 py-3 mt-1";
const stages:Record<string,string[]>={Upcoming:["Pilot","On hold","Confirmed","Closed"],Pilot:["On hold","Confirmed","Closed"],"On hold":["Upcoming","Pilot","Closed"]};
function Card({t,admin}:{t:Opportunity;admin:boolean}){
 const [busy,lock]=useState(false),[error,warn]=useState(""),[copy,setCopy]=useState(""),[search,setSearch]=useState("");
 const mine=admin?undefined:t.roster[0],f=t.forecast,live=t.stage==="Confirmed",closed=t.stage==="Closed";
 const open=t.stage==="Upcoming"||t.stage==="Pilot",full=t.cap!==null&&t.count>=t.cap;
 async function run(action:string,input:object){
   if(busy)return;
   lock(true);warn("");
   try{await t.run(action,input)}catch(e){warn(e instanceof Error?e.message:"Refresh to check the latest status.")}finally{lock(false)}
 }
 const href="/workspace/tasks?item="+encodeURIComponent(t.id);
 return <article className="rounded-3xl bg-panel p-5 shadow-sm grid grid-cols-1 gap-3 text-sm min-w-0 [overflow-wrap:anywhere]">
  <div className="flex items-center justify-between gap-2">
    <span className="rounded-lg bg-indigo-500/15 px-3 py-1 font-bold">{t.stage}</span>
    <span className="flex gap-1 items-center"><Users size={16}/>{t.count}{t.cap?" / "+t.cap:""} reserved</span>
  </div>
  <div><small className="text-soft">{t.skill}</small><h2 className="text-xl font-bold">{t.title}</h2></div>
  <p>{t.description}</p>
  {t.criteria&&<p className="text-soft">{t.criteria}</p>}
  {t.cap&&<progress aria-label="Reservations" className="w-full h-2 accent-[#235ce2]" value={t.count} max={t.cap}/>}
  {!closed&&<div className="rounded-2xl bg-emerald-500/10 p-4">
    {t.pending?<>
     <p>{t.estimate?"Estimated pay · "+t.estimate+" per approval":"Contributor pay"}</p>
     <strong>Pay to be confirmed</strong>
     <p className="text-xs">{t.bonus?"Early reservations earn 10% extra on approved work once pay is confirmed. ":""}{admin?"Confirm the pay in Edit terms before production.":"You’ll be notified of the final rate before any work starts."}</p>
    </>:t.bonus?<>
     <p>{live?"Base pay":"Estimated base pay"} · {t.base} per approval</p>
     <strong>{live&&!mine&&!admin?"Early reservations ended":t.total+" with the 10% early bonus"}</strong>
     {(admin||mine||!live)&&<p className="text-xs">Includes {t.extra} extra per approved submission.</p>}
    </>:<>
     <p>{live?"Base pay":"Estimated base pay"}</p>
     <strong>{t.base} per approval</strong>
     {admin&&<p className="text-xs">No early bonus on this opportunity.</p>}
    </>}
  </div>}
  {closed?<p>Production cancelled. Existing paid pilot commitments still apply.</p>:!live&&<p className="text-soft">Unconfirmed project. Reserving is free and gives priority consideration for pilots. Selection and earnings aren’t guaranteed. Training purchases never guarantee work.</p>}
  {mine&&<b className="flex items-center gap-2"><CheckCircle2 size={17}/>{closed?"Reservation ended":live?(t.bonus?"Early bonus secured":"Reserved early"):"Reserved"} · {mine.availability}</b>}
  {mine?.pilot&&<a className={secondary} href={"/workspace/tasks?item="+mine.pilot}>Paid pilot · {mine.pilotPay}{t.bonus?" incl. bonus":""} · {mine.result}<ArrowUpRight size={16}/></a>}
  {!admin&&open&&(!full||mine)&&<form className="grid grid-cols-1 gap-3" onSubmit={e=>{
    e.preventDefault();run("reserve",{stage:t.stage,availability:new FormData(e.currentTarget).get("availability")});
  }}>
   <label>When could you start?<select name="availability" className={field} defaultValue={mine?.availability||""} required>
    <option disabled value="">Choose availability</option>{["Now","Within a week","Later"].map(v=><option key={v}>{v}</option>)}
   </select></label>
   <button disabled={busy} className={primary}>{mine?"Update availability":"Reserve for free"}</button>
  </form>}
  {!admin&&open&&full&&!mine&&<p>All reservations taken</p>}
  {mine&&!mine.pilot&&!live&&!closed&&<button disabled={busy} className={secondary} onClick={()=>confirm(t.bonus?"Release your reservation and give up the 10% bonus?":"Release your reservation?")&&run("reserve",{withdraw:true})}>Release reservation</button>}
  {!admin&&!closed&&!live&&t.training.map(r=><a className="underline" key={r.title} href={r.url}>Training for selection · {r.title}</a>)}
  {live&&<a className={primary} href={href}>{admin?"Manage live task":"View confirmed task"}<ArrowUpRight size={16}/></a>}
  {open&&<button className={secondary} onClick={async()=>{
    const url=location.origin+"/workspace/opportunities?item="+encodeURIComponent(t.id);
    try{await navigator.clipboard.writeText(url);setCopy("Link copied")}catch{setCopy(url)}
  }}><Link2 size={16}/>{copy||"Copy opportunity link"}</button>}
  {admin&&f&&<>
   <details><summary className="cursor-pointer py-2 font-bold">Production forecast · {f.units} approvals</summary>
    <dl className="grid grid-cols-2 gap-3 py-3">{Object.entries({"Client revenue":f.revenue,"Early bonuses":f.bonuses,"Referral costs":f.referral,"Vetella after QA":f.retained}).map(([k,v])=><div key={k}><dt>{k}</dt><dd className="font-bold">{v}</dd></div>)}</dl>
    <p className="text-soft">Assumes every unit earns both bonuses. Uses the delivery target or contributor limit × submissions, falling back to current reservations or one person. Pilot costs are separate.</p>
    {f.negative&&<strong>Projected loss. Review client billing before confirmation.</strong>}
   </details>
   {!closed&&!live&&<div className="flex gap-2 flex-wrap">
    <a className={secondary} href={href+"&edit=1"}>Edit terms</a>
    {(stages[t.stage]||[]).filter(stage=>!(t.pending&&stage==="Confirmed")).map(stage=><button disabled={busy} key={stage} className={stage==="Confirmed"?primary:secondary} onClick={()=>{
      if(stage==="Closed"&&!confirm("Close permanently and notify everyone who reserved? Paid pilots remain active."))return;
      if(stage==="Confirmed"&&!confirm("Publish production work now and notify everyone who reserved?"+(t.bonus?" Their 10% bonus will apply to every approval.":"")))return;
      run("opportunity-stage",{stage});
    }}>{({Confirmed:"Confirm & publish",Closed:"Close",Upcoming:"Reopen",Pilot:"Open pilot","On hold":"Put on hold"} as Record<string,string>)[stage]}</button>)}
   </div>}
   {!closed&&!live&&t.pending&&<p className="text-soft">Confirm & publish appears once the pay is confirmed.</p>}
   <details><summary className="cursor-pointer font-bold py-2">{t.count} reserved · {t.roster.filter(r=>r.ready).length} ready for screening · {t.roster.filter(r=>r.pilot).length} invited</summary>
    <p className="text-soft">Readiness checks profile and training. Screening still applies. Earliest reservations appear first.</p>
    <input className={field} type="search" placeholder="Name, email, availability or pilot status" aria-label="Search reservations" value={search} onChange={e=>setSearch(e.target.value)}/>
    {t.roster.filter(r=>[r.name,r.email,r.availability,r.result].join(" ").toLowerCase().includes(search.toLowerCase())).map(r=><div className="border-t mt-3 pt-3" key={r.id}>
     <strong>{r.name}</strong><p>{r.email}</p><p>{r.availability} · {r.ready?"Ready for screening":"Check requirements"}</p>
     {r.pilot?<a className="underline" href={"/workspace/tasks?item="+r.pilot}>Pilot · {r.pilotPay}{t.bonus?" incl. bonus":""} · {r.result}</a>:t.stage==="Pilot"&&r.ready&&<details><summary className="cursor-pointer py-3 font-semibold">Invite to a paid pilot</summary>
      <form className="grid grid-cols-1 gap-3" onSubmit={e=>{
        e.preventDefault();const fields=Object.fromEntries(new FormData(e.currentTarget));
        if(confirm("Assign this paid pilot to "+r.name+" at "+t.currency+" "+fields.rate+(t.bonus?" plus 10%":"")+"? Terms will be locked."))run("invite-pilot",{...fields,reservation:r.id});
      }}>
       <label>Base pay ({t.currency}){t.bonus?" + 10% on approval":""}<input required className={field} type="number" min={t.currency==="USD"?"0.05":"5"} step={t.currency==="USD"?"0.01":"1"} name="rate"/></label>
       <label>Pilot brief, deadline and acceptance criteria<textarea required className={field} minLength={10} maxLength={4000} name="instructions"/></label>
       <p>One submission. The pilot stays payable even if production is cancelled.</p>
       <button disabled={busy} className={primary}>Send pilot invitation</button>
      </form></details>}
    </div>)}
   </details>
  </>}
  {error&&<p role="alert" className="font-semibold">{error}</p>}
 </article>
}
export function Pipeline({model:{admin,rows},focus}:{model:PipelineModel;focus?:string}){
 const [q,search]=useState(""),[stage,filter]=useState("All");
 const confirmed=rows.filter(t=>t.stage==="Confirmed").length;
 const shown=rows.filter(t=>(stage==="All"||(stage==="Mine"?t.roster.length>0:t.stage===stage))&&[t.title,t.skill].join(" ").toLowerCase().includes(q.toLowerCase())).sort((a,b)=>Number(b.id===focus)-Number(a.id===focus)||Number(a.stage==="Closed")-Number(b.stage==="Closed"));
 return <div className="grid grid-cols-1 gap-4 min-w-0">
  <section className="rounded-3xl bg-linear-to-br from-[#235ce2] to-[#122852] text-white p-5">
    <CalendarClock className="text-[#cdf36b]"/><h2 className="text-xl mt-3 font-bold">{admin?"Opportunity pipeline":"Get in early"}</h2>
    <p className="my-2 text-sm">{admin?"Create a task for all contributors. Choose Post as upcoming on the final review screen.":"Reserve your interest while we’re in talks. Many opportunities pay 10% extra to early contributors on approved work."}</p>
    {admin&&<p className="font-bold">{confirmed} of {rows.length} confirmed {rows.length?" · "+Math.round(100*confirmed/rows.length)+"%":""}</p>}
    <a className="underline text-sm" href="/workspace/tasks">{admin?"Go to Tasks":"Browse live tasks"}</a>
  </section>
  <div className="flex min-w-0 items-center gap-2 bg-panel p-3 rounded-xl"><Search size={18}/><input type="search" className="flex-1 min-w-0 w-0" placeholder="Search opportunities" aria-label="Search opportunities" value={q} onChange={e=>search(e.target.value)}/>
   <select aria-label="Stage" className="bg-panel max-w-[38%]" value={stage} onChange={e=>filter(e.target.value)}>{["All",...(!admin?["Mine"]:[]),"Upcoming","Pilot","On hold","Confirmed","Closed"].map(v=><option key={v}>{v}</option>)}</select>
  </div>
  {shown.map(t=><Card key={t.id} t={t} admin={admin}/>)}
  {!shown.length&&<p className="text-soft text-center py-6">{rows.length?"No matching opportunities.":"No opportunities posted yet."}</p>}
 </div>
}
