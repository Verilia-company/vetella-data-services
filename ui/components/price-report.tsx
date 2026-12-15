"use client";
import {useEffect,useState} from "react";
import {ChartColumn,RefreshCw} from "lucide-react";
type Row={price:number;views:number;orders:number;buyers:number;pending:number;points:number;refunds:number;revenue:number};
type Report={testId:string;courses:{id:string;title:string;active:boolean;rows:Row[]}[]};
export type LoadPrices=()=>Promise<Report>;
const ugx=(n:number)=>"UGX "+Math.round(n).toLocaleString("en");
export function PriceReport({load}:{load:LoadPrices}){
 const [data,setData]=useState<Report>(),[course,choose]=useState(""),[reload,refresh]=useState(0),[error,fail]=useState(false);
 useEffect(()=>{
   let current=true;
   fail(false);setData(undefined);
   load().then(r=>{if(current)setData(r)}).catch(()=>{if(current)fail(true)});
   return ()=>{current=false};
 },[load,reload]);
 const retry=<button className="flex items-center gap-2 min-h-11 font-semibold" onClick={()=>refresh(n=>n+1)}><RefreshCw size={16}/>Refresh</button>;
 if(!data)return <div role="status">{error?<>Couldn’t load price results.{retry}</>:"Loading prices…"}</div>;
 const rows=new Map<number,Row>();
 for(const c of data.courses){
   if(course&&course!==c.id)continue;
   for(const r of c.rows){
     const sum=rows.get(r.price)??{price:r.price,views:0,orders:0,buyers:0,pending:0,points:0,refunds:0,revenue:0};
     for(const k of ["views","orders","buyers","pending","points","refunds","revenue"] as const)sum[k]+=r[k];
     rows.set(r.price,sum);
   }
 }
 return <section className="grid gap-4">
  <div className="help-banner"><div><ChartColumn size={19}/>Course pricing</div>
   <h2>{data.courses.filter(c=>c.active).length} courses in testing</h2>
   <p>Each learner has an equal chance of receiving one of four prices per course. Their offer stays the same across visits.</p>
  </div>
  <label className="font-semibold">Compare prices for
   <select value={course} onChange={e=>choose(e.target.value)} className="mt-2 block w-full min-w-0 rounded-xl bg-panel p-3">
    <option value="">All courses</option>
    {data.courses.map(c=><option key={c.id} value={c.id}>{c.title}{c.active?"":" · inactive"}</option>)}
   </select>
  </label>
  <div className="flex items-center justify-between text-sm"><a href="/workspace/courses" className="underline">Manage pricing in Courses</a>{retry}</div>
  <div className="grid gap-3 sm:grid-cols-2">
   {[...rows.values()].map(r=><article className="bg-panel rounded-2xl p-4" key={r.price}>
    <h3 className="text-xl font-bold">{ugx(r.price)}</h3>
    <div className="flex justify-between mt-3 text-sm"><span>Paid conversion</span><strong>{r.views?(r.buyers/r.views*100).toFixed(1)+"%":"No views yet"}</strong></div>
    <progress className="w-full h-2 accent-[#258565]" max={r.views||1} value={r.buyers} aria-label="Paid conversion"/>
    <dl className="grid grid-cols-2 gap-3 mt-3">
    {Object.entries({"Checkout views":r.views,"Ordered":r.orders,"Paid":r.buyers,"Pending":r.pending,"Points only":r.points,"Refunds":r.refunds,"Revenue":ugx(r.revenue),"Per view":r.views?ugx(r.revenue/r.views):"—"}).map(([k,v])=><div key={k}><dt className="text-xs text-soft">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
    </dl>
   </article>)}
  </div>
  <p className="text-sm text-soft">All-time results. Each signed-in learner counts once per course at checkout. Orders also count as views. Paid conversion counts buyers who paid money and kept access. Revenue is the amount paid after discounts and points, excluding refunds and before provider fees. Compare one course at a time and allow for small samples.</p>
 </section>
}
