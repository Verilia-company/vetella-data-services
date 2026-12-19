"use client";
import {useState,useEffect} from "react";
import {RefreshCw,Mail,ShieldCheck,CheckCircle2,Clock3} from "lucide-react";

const stamp=new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Kampala',dateStyle:'medium',timeStyle:'short'});
const date=(x:any)=>x?stamp.format(new Date(x)):'Unknown';
const box="grid min-w-0 gap-3 rounded-3xl bg-panel p-4 sm:p-5 [overflow-wrap:anywhere]";
const input="min-h-12 w-full min-w-0 rounded-xl border border-slate-400/40 bg-panel px-3 text-base";
const button="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#2049bc] px-4 py-2 text-sm font-bold text-white disabled:opacity-50";
const small="text-sm text-soft";
const failed=['bounced','failed','suppressed'];
const labels:Record<string,string>={delivery_delayed:'Delayed',accepted:'Accepted by provider',sent:'Sent',unknown:'Unconfirmed',delivered:'Delivered',failed:'Failed',bounced:'Bounced',complained:'Complaint',suppressed:'Suppressed'};
function Badge({label,ok,warn}:{label:string;ok:boolean;warn:boolean}){
 return <span className={'inline-flex w-fit items-center gap-1 rounded-full px-3 py-1 text-xs font-bold '+(ok?'bg-emerald-100 text-emerald-900':warn?'bg-amber-100 text-amber-950':'bg-blue-100 text-blue-900')}>{ok?<CheckCircle2 size={14}/>:<Clock3 size={14}/>}{label}</span>
}
function Progress({r,send,busy}:{r:any;send:()=>void;busy:boolean}){
 const seen=r.videos.filter((v:any)=>v.percent!=null).length;
 return <article className={box}>
   <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><h3 className="font-bold">{r.name}</h3><p className={small}>{r.email}</p></div><Badge label={r.status} ok={r.done} warn={r.due}/></div>
   <b>{r.title}</b>
   <progress aria-label="Lessons marked complete" className="h-2 w-full accent-[#278360]" value={r.count} max={r.lessons.length||1}/>
   <div className="flex flex-wrap justify-between gap-1 text-sm"><span>{r.count} of {r.lessons.length} lessons marked complete</span><span>{seen} videos played</span></div>
   <div className={small}>Last study activity · {date(r.last)}{!r.last&&!!r.enrolled&&<p>Order recorded · {date(r.enrolled)}</p>}
   <p>{r.done?(r.certificate?'Certificate issued':'Course complete')+(r.finished?' · '+date(r.finished):''):r.label}</p></div>
   <details><summary className="cursor-pointer py-2 font-semibold">Lessons, videos & assessments</summary>
     <h4 className="mt-3 font-bold">Lessons</h4>
     {r.lessons.map((l:any,i:number)=><div key={i} className="border-b border-slate-400/20 py-3">
       <p>{i+1}. {l.title}</p>
       <p className={small}>{l.done?'Marked complete'+(l.completed?' · '+date(l.completed):' · date unavailable'):l.opened?'Viewed · '+date(l.opened):'No recorded activity'}</p></div>)}
     <h4 className="mt-4 font-bold">Video playback</h4>
     {!r.videos.length&&<p className={small}>No videos in this course.</p>}
     {r.videos.map((v:any,i:number)=><div key={i} className="border-b border-slate-400/20 py-3">
       <p>{v.lesson?'Lesson '+v.lesson+' · ':''}{v.title}</p>
       <p className={small}>{v.percent==null?'No recorded playback':v.percent+'% played · '+v.seconds+' of '+v.duration+' seconds · '+date(v.last)}</p>
       {v.percent!=null&&<progress className="h-2 w-full accent-blue-600" aria-label={v.title} max="100" value={v.percent}/>}</div>)}
     <h4 className="mt-4 font-bold">Practical & assessments</h4>
     <p>Practical · {r.reviewed?'Self-reviewed':'Pending'}</p>
     {r.tests.map((t:any,i:number)=><p className={small} key={i}>{t.title}{t.optional?' (optional)':''} · {t.score==null?'Not attempted':t.score+'/'+t.total+(t.passed?' passed':' retry')}</p>)}
   </details>
   {!!r.reminded&&<p className={small}>Last learner reminder · {date(r.reminded)}</p>}
   {r.ready?<button className={button} disabled={busy} onClick={send}><Mail size={18}/>Send course reminder</button>:r.due?<small>Reminder cooldown · Next available {date(r.reminded+72*3600000)}</small>:null}
 </article>
}
type Props={mode?:string;api?:(action:string,input?:object)=>Promise<any>;request?:(input?:{email:string;id:string})=>Promise<any>};
export default function Learners({mode='learners',api,request}:Props){
 const mail=mode==='deliveries',access=mode==='permissions';
 const [rows,setRows]=useState<any[]>([]),[q,query]=useState(''),[filter,choose]=useState(''),[course,select]=useState('');
 const [pending,setPending]=useState(true),[message,tell]=useState(''),[error,report]=useState('');
 const [limit,show]=useState(25),[target,pick]=useState(''),[confirmation,confirm]=useState(''),[more,setMore]=useState(false);
 async function refresh(append=false){
   setPending(true);report('');
   try{
     const result=request?await request():await api!(mail?'delivery-log':'admin-directory',append?{before:rows.at(-1).sent}:{});
     if(!Array.isArray(result))throw Error('No report available.');
     if(request)result.sort((a,b)=>Number(b.ready)-Number(a.ready)||(b.last||0)-(a.last||0));
     setRows(append?[...rows,...result]:result);setMore(mail&&result.length===500);
   }catch(e:any){report(e.message)}finally{setPending(false)}
 }
 useEffect(()=>{void refresh()},[mode]);
 async function action(r:any){
   if(request&&!window.confirm('Send an email and workspace reminder to '+r.email+' for '+r.title+'?'))return;
   setPending(true);report('');tell('');
   try{
     if(request){
       const result=await request({email:r.email,id:r.id});
       tell(result.emailAccepted?'Workspace reminder saved. Email accepted by Resend. Check Email delivery for the final status.':'Workspace reminder saved. Email delivery was not confirmed. Check Email delivery.');
     }else{
       const response=await api!('promote-user',{email:r.email,id:r.id,confirmation});
       tell(response.promoted+' now has admin access. They can refresh their workspace.');pick('');confirm('');
     }
     await refresh();
   }catch(e:any){report(e.message);setPending(false)}
 }
 const status=(r:any)=>access?r.admin?'Admin':r.eligible?'Eligible':'Unavailable':r.status;
 const [testMode,setTestMode]=useState(false);
 const visible=mail?rows.filter(r=>Boolean(r.is_test||/@resend\.dev$/i.test(r.recipient)||r.subject.startsWith('[SIMULATION]')||r.subject==='Test Email - vetella-data-services')===testMode):rows;
 const matches=visible.filter(r=>(!course||course===r.id)&&(!filter||filter===status(r)||filter==='Failures'&&failed.includes(r.status)||filter==='Due now'&&r.ready)&&
   [r.name,r.email,r.title,r.recipient,r.subject,r.message_id].join(' ').toLowerCase().includes(q.trim().toLowerCase()));
 const stats=mail?[['Delivered',visible.filter(r=>r.status==='delivered').length],['Failures',visible.filter(r=>failed.includes(r.status)).length],['Unconfirmed',visible.filter(r=>['unknown','sent','accepted','delivery_delayed'].includes(r.status)).length]]:
   access?[['Admins with profiles',rows.filter(r=>r.admin).length],['Eligible',rows.filter(r=>r.eligible).length]]:
   [['Learners',new Set(rows.map(r=>r.email)).size],['Due now',rows.filter(r=>r.ready).length],['Completed',rows.filter(r=>r.done).length]];
 return <div className="grid min-w-0 gap-4">
   <section className={box}>
    <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-bold">{mail?'Delivery history':access?'Manage admin access':'Learner activity'}</h2>
    <button aria-label="Refresh list" disabled={pending} className="p-3" onClick={()=>{tell('');void refresh()}}><RefreshCw size={20}/></button></div>
    {mail&&<div className="flex flex-wrap gap-2">{[false,true].map(test=><button key={String(test)} aria-pressed={testMode===test} className={testMode===test?button:"min-h-11 rounded-xl border border-slate-400/40 px-4"} onClick={()=>{setTestMode(test);choose('');query('');show(25)}}>{test?'Test messages':'Live messages'}</button>)}</div>}
    <div className="flex flex-wrap gap-5">{stats.map(([label,n])=><div key={label}><strong className="block text-2xl">{n}</strong><span className={small}>{label}</span></div>)}</div>
    <p className={small}>{mail?'Kampala time. Delivered means accepted by the receiving mail server. Failures include bounces and suppressions. Counts cover loaded messages.':access?'Only active, verified contributors and clients can be promoted. Existing profiles and course records are preserved.':'Kampala time. Reminders become available after 48 hours without activity, limited to one per learner every 72 hours. Earlier progress may have no date. Video percentages estimate distinct playback within Vetella.'}</p>
    <input type="search" className={input} placeholder={mail?'Search recipient or subject':'Search name or email'} aria-label="Search records" value={q} onChange={e=>query(e.target.value)}/>
    {request&&<select aria-label="Course" className={input} value={course} onChange={e=>select(e.target.value)}><option value="">All courses</option>{Array.from(new Map<string,string>(rows.map(r=>[r.id,r.title] as [string,string]))).map(([id,title])=><option key={id} value={id}>{title}</option>)}</select>}
    <select aria-label="Status" className={input} value={filter} onChange={e=>choose(e.target.value)}><option value="">All statuses</option>
    {[...(mail?['Failures']:request?['Due now']:[]),...new Set<string>(visible.map(status))].map(k=><option key={k} value={k}>{labels[k]||k}</option>)}</select>
   </section>
   <div role="status" className="empty:hidden">{pending?'Updating…':message}</div>
   {error&&<div role="alert" className="rounded-xl bg-amber-100 p-3 text-amber-950">{error}</div>}
   {!pending&&!error&&!matches.length&&<p>No matching records.</p>}
   {matches.slice(0,limit).map(r=>request?<Progress key={r.email+'/'+r.id} r={r} busy={pending} send={()=>action(r)}/>:mail?
    <article key={r.message_id} className={box}><Badge label={labels[r.status]||r.status} ok={r.status==='delivered'} warn={failed.includes(r.status)||['delivery_delayed','complained','unknown'].includes(r.status)}/>
     <b>{r.subject}</b><p>{r.recipient}</p><small>{date(r.sent)}</small>{r.reason&&<p>{r.reason}</p>}
     <details><summary>Delivery reference</summary><small>{r.message_id} · Last update {date(r.updated)}</small></details></article>:
    <article key={r.email} className={box}><strong>{r.name}</strong><span>{r.email}</span><small>{r.role} · {status(r)}</small>
    {r.eligible&&(target!==r.email?<button className={button} onClick={()=>{pick(r.email);confirm('')}}><ShieldCheck size={18}/>Promote to admin</button>:<>
     <p className="rounded-xl bg-amber-100 p-3 text-amber-950">Full administrator access includes personal records, financial operations, course editing and inviting other admins. Type {r.email} to confirm.</p>
     <input aria-label="Confirm account email" className={input} autoComplete="off" value={confirmation} onChange={e=>confirm(e.target.value)}/>
     <button className={button} disabled={pending||confirmation!==r.email} onClick={()=>action(r)}>Grant full admin access</button>
     <button onClick={()=>pick('')}>Cancel</button></>)}</article>)}
   {limit<matches.length?<button className={button} onClick={()=>show(limit+25)}>Show more</button>:more&&<button disabled={pending} className={button} onClick={()=>refresh(true)}>Load older messages</button>}
 </div>
}
