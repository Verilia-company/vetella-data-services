"use client";
import {useEffect,useState} from "react";
import {ChartColumn,RefreshCw} from "lucide-react";
type Row={price:number;views:number;checkouts:number;orders:number;buyers:number;pending:number;points:number;refunds:number;revenue:number};
type Arm={arm:"choose"|"name"|"half";requests:number;accepted:number;expired:number;orders:number;buyers:number;pending:number;refunds:number;revenue:number;chosen:number;completions:number};
type Sponsor={arms:Arm[];requests:Record<string,number>};
type Report={testId:string;courses:{id:string;title:string;active:boolean;rows:Row[]}[];sponsorship?:{testId:string;all:Sponsor;courses:Record<string,Sponsor>}};
const armNames={choose:"Choose an amount",name:"Name your amount",half:"50% sponsorship"};
const percent=(part:number,whole:number)=>whole?(part/whole*100).toFixed(1)+"%":"—";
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
     const sum=rows.get(r.price)??{price:r.price,views:0,checkouts:0,orders:0,buyers:0,pending:0,points:0,refunds:0,revenue:0};
     for(const k of ["views","checkouts","orders","buyers","pending","points","refunds","revenue"] as const)sum[k]+=r[k];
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
    {Object.entries({"Saw price":r.views,"Opened checkout":r.checkouts,"Ordered":r.orders,"Paid":r.buyers,"Pending":r.pending,"Points only":r.points,"Refunds":r.refunds,"Revenue":ugx(r.revenue),"Per view":r.views?ugx(r.revenue/r.views):"—"}).map(([k,v])=><div key={k}><dt className="text-xs text-soft">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
    </dl>
   </article>)}
  </div>
  {data.sponsorship&&<Sponsorship report={course?data.sponsorship.courses[course]:data.sponsorship.all} views={rows}/>}
  <p className="text-sm text-soft">All-time results. Each signed-in learner counts once per course, the first time their price is on screen in the catalogue, learning list, a recommendation or checkout. Views recorded before this change were counted at checkout only. Orders also count as views. Paid conversion counts buyers who paid money and kept access. Revenue is the amount paid after discounts and points, excluding refunds and before provider fees. Compare one course at a time and allow for small samples.</p>
 </section>
}

function Sponsorship({report,views}:{report?:Sponsor;views:Map<number,Row>}){
 const arms=report?.arms??[];
 const asked=[...views.values()].filter(r=>r.price>10000);
 return <section className="grid gap-3">
  <h2 className="text-lg font-bold">Sponsorship options</h2>
  <p className="text-sm text-soft">Learners assigned more than UGX 10,000 can request sponsorship. Each gets one of three options, valid for 24 hours, with a UGX 5,000 floor.</p>
  <div className="grid gap-2 sm:grid-cols-3">
   {asked.map(r=>{const n=report?.requests[r.price]??0;return <div key={r.price} className="bg-panel rounded-2xl p-3 text-sm">
    <div className="text-soft">{ugx(r.price)}</div><strong className="text-lg">{n} requests</strong>
    <div className="text-soft">{percent(n,r.views)} of learners who saw this price</div></div>})}
  </div>
  <div className="grid gap-3 sm:grid-cols-3">
   {arms.map(a=><article className="bg-panel rounded-2xl p-4" key={a.arm}>
    <h3 className="font-bold">{armNames[a.arm]}</h3>
    <div className="flex justify-between mt-3 text-sm"><span>Paid after request</span><strong>{percent(a.buyers,a.requests)}</strong></div>
    <progress className="w-full h-2 accent-[#258565]" max={a.requests||1} value={a.buyers} aria-label="Paid after request"/>
    <dl className="grid grid-cols-2 gap-3 mt-3">
    {Object.entries({"Requests":a.requests,"Accepted":a.accepted,"Expired unused":a.expired,"Ordered":a.orders,"Paid":a.buyers,"Pending":a.pending,
      "Refunds":a.refunds,"Average price":a.chosen?ugx(a.chosen):"—","Revenue":ugx(a.revenue),"Per request":a.requests?ugx(a.revenue/a.requests):"—",
      "Completed course":a.completions}).map(([k,v])=><div key={k}><dt className="text-xs text-soft">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
    </dl>
   </article>)}
  </div>
  {!arms.some(a=>a.requests)&&<p className="text-sm text-soft">No sponsorship requests yet.</p>}
 </section>
}
