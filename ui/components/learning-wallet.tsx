"use client";
import { Gift, GraduationCap, ArrowUpRight, Link2 } from "lucide-react";
import { useState } from "react";

export type WalletView = {
 available:number; spent:number; reserved:number; reversed:number; value:string;
 goal?:{title:string; cost:number; points:number; url:string; id:string};
 rows:{id:string;title:string;points:number;date:string;status:string;referrer:string}[];
 invite:(id:string)=>Promise<{path:string}>;
};

export function LearningWallet({wallet:w,history=false,admin=false}:{wallet:WalletView;history?:boolean;admin?:boolean}){
 const [url,setUrl]=useState(""), [message,setMessage]=useState("");
 const target=w.goal;
 const left=target?Math.max(0,target.cost-w.available):0;
 async function share(){
   if(!target)return;
   try{
     setMessage("Preparing link…");
     const result=await w.invite(target.id);
     const link=new URL(result.path,location.origin).href;
     setUrl(link);
     try{await navigator.clipboard.writeText(link);setMessage("Course invitation copied.")}
     catch{setMessage("Copy your invitation below.")}
   }catch(e){setMessage(e instanceof Error?e.message:"Try again.")}
 }
 return <section className="mb-5 grid min-w-0 gap-3 rounded-3xl bg-panel p-5">
   <div className="flex items-center gap-3">
     <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#cdf36b] text-[#102142]"><Gift size={23}/></span>
     <div><h2 className="font-bold">{admin?"Course referrals":"Refer & learn"}</h2>
     {!admin&&<p className="text-sm text-soft">Learning wallet · {w.value}</p>}</div>
     {!admin&&<strong className="ml-auto text-lg">{w.available} pts</strong>}
   </div>
   {!admin&&<>
     {target&&<div className="grid gap-2">
       <a href={target.url} className="flex items-center justify-between gap-2 font-semibold">{target.title}<ArrowUpRight size={18}/></a>
       <progress className="h-2 w-full accent-[#218569]" value={Math.min(target.cost,w.available)} max={target.cost}/>
       <p className="text-sm">{left?left+" of "+target.cost+" points left · "+Math.ceil(left/target.points)+" more full-price referrals":"You have enough points. Redeem at checkout."}</p>
     </div>}
     <p className="text-sm text-soft">Earn 20% of each referred course payment in points or 25 points per free course certificate. 1 point = UGX 100 in course credit.</p>
     {w.reserved>0&&<p>{w.reserved} points reserved for pending orders.</p>}
     {w.reversed>0&&<p>Future rewards will cover {w.reversed} reversed points first.</p>}
     <div className="flex flex-wrap items-center gap-3 text-sm font-semibold">
      {target&&left>0&&<button className="flex min-h-11 items-center gap-2 rounded-xl bg-[#cdf36b] px-4 text-[#102142]" onClick={share}><Link2 size={16}/>Refer & earn {target.points} pts</button>}
      <a className="flex min-h-11 items-center gap-2" href={target&&!left?target.url:"/academy"}><GraduationCap size={19}/>{target&&!left?"Redeem points":"All courses"}</a>
      {!history&&<a href="/workspace/referrals">History</a>}
     </div>
     {message&&<p role="status">{message}</p>}
     {url&&<input className="w-full min-w-0 rounded-xl border p-2" aria-label="Course referral link" readOnly value={url} onFocus={e=>e.target.select()}/>}
   </>}
   {history&&<>
    <h3 className="font-semibold">Course referral history</h3>
    {!admin&&<a className="text-sm" href="/workspace/purchases">{w.spent} points used · View orders</a>}
    {!w.rows.length&&<p className="text-sm text-soft">No course referrals yet.</p>}
    {w.rows.map(r=><div key={r.id} className="border-t pt-3 text-sm">
      <strong>{r.title}</strong>
      {admin&&<p className="break-all">{r.referrer}</p>}
      <p>{r.status} · {r.points} pts · {r.date.slice(0,10)}</p>
    </div>)}
   </>}
 </section>;
}
