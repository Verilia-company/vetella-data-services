"use client";
import { useState,useEffect } from "react";
import { Activity, Download, ExternalLink, Users, Bell, RefreshCw } from "lucide-react";
type Member={name:string;country:string;email:string;opens:number;login?:string;registered?:string;approved:number;submitted:number;pwa?:{installedAt:string|null;openedAt:string|null};history:{event:string;at:string;count:number}[]};
type Report={setup?:Record<string,number>;alerts:string[];metrics:Record<string,number>;members:Member[];daily:{date:string;count:number}[];tasks:{title:string;submitted:number;approved:number}[]};
type BrowsingSession={id:string;startedAt:string;endedAt:string;app:boolean;visits:{path:string;at:string}[]};
type SessionPage={sessions:BrowsingSession[];hasMore:boolean};
export type Load={
 (days:number):Promise<Report>;
 (days:number,email:string,offset:number):Promise<SessionPage>;
};
const date=(s?:string)=>s?new Date(s).toLocaleString("en-GB",{timeZone:"Africa/Kampala",dateStyle:"medium",timeStyle:"short"}):"—";
const panel="rounded-2xl bg-panel p-4 grid gap-3 min-w-0";
function download(rows:Member[]){
 const csv=[["Name","Country","Last recorded activity EAT","Workspace opens","Submitted","Approved"],...rows.map(u=>[u.name,u.country,date(u.history[0]?.at),u.opens,u.submitted,u.approved])].map(row=>row.map(v=>'"'+String(v).replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"').join(",")).join("\r\n");
 const link=document.createElement("a");
 link.href=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
 link.download="vetella-activity.csv";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
function pwaStatus(u:Member){
 if(u.pwa?.installedAt)return "Install confirmed";
 if(u.pwa?.openedAt)return "Opened as app";
 return "No install or app launch recorded";
}

function BrowsingHistory({email,days,load}:{email:string;days:number;load:Load}){
 const [sessions,setSessions]=useState<BrowsingSession[]>(),[more,setMore]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(false);

 async function show(){
   setBusy(true);setError(false);
   try{
     const page=await load(days,email,sessions?.length??0);
     setSessions([...(sessions??[]),...page.sessions]);setMore(page.hasMore);
   }catch{setError(true)}finally{setBusy(false)}
 }

 return <div className="grid gap-2 rounded-xl border p-3">
  <h3 className="font-semibold">Browsing sessions</h3>
  {sessions?.length===0&&<p className="text-soft">No page visits recorded in this period.</p>}
  {sessions?.map(session=><details key={session.id} className="border-t pt-2">
   <summary className="cursor-pointer">{date(session.startedAt)} · {session.app?"App":"Browser"} · {session.visits.length} {session.visits.length===1?"page visit":"page visits"}</summary>
   <ol className="mt-2 list-decimal space-y-1 pl-5">
    {session.visits.map((visit,index)=><li key={index}><span>{visit.path}</span><span className="block text-xs text-soft">{date(visit.at)}</span></li>)}
   </ol>
  </details>)}
  {error&&<p role="alert">Couldn’t load sessions. Please retry.</p>}
  {(!sessions||more)&&<button className="justify-self-start rounded-lg border px-3 py-2 font-semibold" disabled={busy} onClick={show}>
   {busy?"Loading…":sessions?"Load more sessions":"View browsing sessions"}
  </button>}
 </div>;
}

export default function Analytics({load}:{load:Load}){
 const [days,period]=useState(30),[refresh,reload]=useState(0),[report,set]=useState<Report>(),[error,fail]=useState(false),[filter,search]=useState("");
 useEffect(()=>{
   let live=true;
   set(undefined);fail(false);
   load(days).then(r=>{if(live)set(r)}).catch(()=>{if(live)fail(true)});
   return ()=>{live=false};
 },[days,load,refresh]);
 const people=report?.members.filter(u=>[u.name,u.email,u.country].join(" ").toLowerCase().includes(filter.toLowerCase())).sort((a,b)=>(b.history[0]?.at||"").localeCompare(a.history[0]?.at||""))||[];
 const peak=Math.max(1,...(report?.daily.map(x=>x.count)||[]));
 return <div className="grid min-w-0 gap-4">
  <div className="flex items-center gap-3">
   <select className="bg-panel rounded-xl p-3" aria-label="Report period" value={days} onChange={e=>period(Number(e.target.value))}>
   {[1,7,30,90].map(n=><option key={n} value={n}>{n===1?"Today":"Last "+n+" days"}</option>)}</select>
   <button className="p-3" aria-label="Refresh report" onClick={()=>reload(x=>x+1)}><RefreshCw size={18}/></button>
   <a href="https://us.posthog.com/project/813782/dashboard/2498971" target="_blank" rel="noreferrer" className="ml-auto flex gap-1 items-center text-sm">PostHog <ExternalLink size={15}/></a>
  </div>
  {!report?<p role="status">{error?"Couldn’t load analytics. Refresh to retry.":"Loading activity…"}</p>:<>
  <section className={panel}>
   <h2 className="flex gap-2 items-center font-bold"><Activity size={19}/> Daily active contributors</h2>
   <div className="flex h-28 items-end gap-px" aria-label="Contributors by day">
    {report.daily.map(x=><div className="flex-1 rounded-t-sm" key={x.date} title={x.date+" · "+x.count} style={{height:Math.max(2,100*x.count/peak)+"%",background:x.count?"#52b885":"#8596ac44"}}/>)}
   </div>
   <div className="flex justify-between text-xs text-soft"><span>{report.daily[0]?.date}</span><span>Peak {Math.max(...report.daily.map(x=>x.count))}</span><span>{report.daily.at(-1)?.date}</span></div>
   <p className="text-xs text-soft">Kampala time · Activity starts with this release. Productive contributors have at least one approval in the period. The session total counts retained sign-ins. Browsing sessions below group visits in a tab until 30 minutes pass between pages.</p>
  </section>
  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{Object.entries(report.metrics).map(([k,v])=><div className={panel} key={k}><strong className="text-2xl">{v}</strong><span className="text-sm text-soft">{k}</span></div>)}</div>
  {report.setup&&<section className={panel}><h2 className="font-bold">Onboarding steps</h2>
    <p className="text-xs text-soft">People who first reached each step in the selected period since tracking began. Members can skip equipment or join several tracks.</p>
    {Object.entries({basics:"Opened basics",consent:"Reached consent",profile:"Created contributor profile",joined:"Joined a track",equipment:"Checked equipment",sample:"Submitted a sample"}).map(([k,label])=><div key={k} className="flex justify-between text-sm"><span>{label}</span><strong>{report.setup?.[k]||0}</strong></div>)}
  </section>}
  {!!report.alerts.length&&<section className={panel}><h2 className="flex gap-2 font-bold"><Bell size={19}/>Needs attention</h2>{report.alerts.map(a=><p key={a}>{a}</p>)}</section>}
  <section className={panel}><h2 className="flex items-center gap-2 font-bold"><Users size={19}/> Contributors · {people.length}<button className="ml-auto p-2" onClick={()=>download(people)} aria-label="Download filtered CSV"><Download size={18}/></button></h2>
   <input className="w-full rounded-xl border p-3" type="search" placeholder="Name, email or country" aria-label="Search contributors" value={filter} onChange={e=>search(e.target.value)}/>
   {people.map(u=><details key={u.email} className="border-t pt-3 text-sm break-words">
    <summary className="cursor-pointer"><b>{u.name}</b> · {u.country}<p className="text-soft">Last activity {date(u.history[0]?.at)} · {u.approved} approved</p><p className="text-soft">PWA · {pwaStatus(u)}</p></summary>
    <div className="grid gap-2 pt-3"><p>{u.email}</p><p>Registered {date(u.registered)}<br/>Latest retained sign-in {date(u.login)}</p>
    <p>{u.opens} opens · {u.submitted} submissions</p>
    {u.pwa?.installedAt&&<p>Install first recorded {date(u.pwa.installedAt)}</p>}
    {u.pwa?.openedAt&&<p>App first opened {date(u.pwa.openedAt)}</p>}
    <BrowsingHistory key={days} email={u.email} days={days} load={load}/>
    {u.history.map(h=><p key={h.at+h.event}>{date(h.at)} · {h.event} × {h.count}</p>)}</div>
   </details>)}
   <small className="text-soft">Page history covers up to 90 days from when tracking began. Other workspace actions are grouped by day.</small>
  </section>
  {!!report.tasks.length&&<section className={panel}><h2 className="font-bold">Task outcomes</h2>{report.tasks.map((t,i)=><div key={i}><b>{t.title}</b><p>{t.submitted} submitted · {t.approved} approved</p></div>)}</section>}
  <div className="flex gap-4"><a href="/workspace/payouts">Task finances</a><a href="/workspace/referrals">Referrals</a></div>
  </>}
 </div>
}

export function Preference({option}:{option:{enabled:boolean;save:(value:boolean)=>Promise<unknown>}}){
 const [enabled,set]=useState(option.enabled),[busy,wait]=useState(false),[error,fail]=useState(false);
 return <div className="py-4"><label className="flex items-center justify-between font-semibold">Optional analytics<input className="size-5" type="checkbox" checked={enabled} disabled={busy} onChange={async()=>{
   wait(true);fail(false);
   try{await option.save(!enabled);set(!enabled)}catch{fail(true)}finally{wait(false)}
 }}/></label><p className="text-sm text-soft">Share pseudonymous usage events with PostHog to improve Vetella. Turn off anytime. Vetella separately records signed-in page visits and app use for its own administrators.</p>{error&&<p role="alert">Couldn’t save. Please retry.</p>}</div>
}
