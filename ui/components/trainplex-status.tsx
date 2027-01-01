"use client";
import {useEffect,useState} from 'react';
import {RefreshCw} from 'lucide-react';

type Stage='Not yet joined'|'Not started'|'In progress'|'Awaiting review'|'Sent to QC'|'Sent back'|'Approved & paid'|'Rejected';
type PartnerStatus={
 row:null|{trainer:string|null;stage:Stage;selfies:number;poses:number;historical:number;returned:number;worked:string|null;observed:string;updated:string};
 summary:{people:number;total:number;photos:number;stages:Partial<Record<Stage,number>>;latest:string|null};
 claim:string|null;
};
export type CheckTrainplex=(trainer?:string)=>Promise<PartnerStatus>;
const day=(v:string)=>new Date(v).toLocaleDateString('en-GB',{timeZone:'Africa/Kampala',day:'numeric',month:'short',year:'numeric'});
const tips:Record<Stage,string>={
 'Not yet joined':'Join TrainPlex with the vendor code in Resources. Already joined? Send us your TrainPlex ID so we can update this.',
 'Not started':'Open the True Face task in TrainPlex to begin.',
 'In progress':'Continue the same set in TrainPlex and check that every section is complete.',
 'Awaiting review':'You submitted your set. Wait for feedback and keep your existing submission.',
 'Sent to QC':'TrainPlex accepted your set, so it counts as earned. It’s now in their quality control and isn’t paid yet.',
 'Sent back':'TrainPlex sent your set back. Open it, fix what they marked and submit the same set again.',
 'Approved & paid':'TrainPlex approved your set. Vetella checks it separately before crediting your earnings.',
 'Rejected':'TrainPlex did not accept this set. Message your follow-up admin before doing anything else.'
};
export function TrainplexStatus({check,account}:{check:CheckTrainplex;account:string}){
 const [data,setData]=useState<PartnerStatus|null>(null);
 const [busy,setBusy]=useState(true),[note,setNote]=useState(''),[edit,setEdit]=useState(false);
 useEffect(()=>{
   let active=true;
   setData(null);setBusy(true);setNote('');setEdit(false);
   check().then(value=>{if(active)setData(value)}).catch(()=>{if(active)setNote('Could not check TrainPlex status. Tap Refresh to try again.')})
     .finally(()=>{if(active)setBusy(false)});
   return ()=>{active=false};
 },[account]);
 async function load(id?:string){
   if(busy)return;
   setBusy(true);setNote('');
   try{
    setData(await check(id));setEdit(false);
    if(id)setNote('ID sent to the project team. We’ll check it against the TrainPlex report.');
   }catch(e){setNote(e instanceof Error?e.message:'Could not update. Please try again.')}
   finally{setBusy(false)}
 }
 const row=data?.row,s=data?.summary,stage:Stage=row?.stage||'Not yet joined',photos=row?row.selfies+row.poses+row.historical:0;
 return <section className="grid min-w-0 gap-3 rounded-2xl border border-blue-400/40 bg-panel p-4" aria-label="TrainPlex status">
   <div className="flex flex-wrap items-center justify-between gap-2">
    <h3 className="text-base font-bold">My TrainPlex status</h3>
    <button type="button" disabled={busy} onClick={()=>load()} className="inline-flex min-h-11 items-center gap-2 font-semibold disabled:opacity-60"><RefreshCw size={15}/>{busy?'Checking…':'Refresh'}</button>
   </div>
   {data&&<>
     <dl className="grid grid-cols-3 gap-2 text-xs">{[['Status',stage],['Uploads',photos?photos+(photos===1?' photo':' photos'):'No uploads made'],['Money',stage==='Approved & paid'?'$4 earned · TrainPlex paid':stage==='Sent to QC'?'$4 earned · not paid yet':'No money earned']].map(([label,value])=>
       <div key={label} className="min-w-0 rounded-xl bg-blue-500/10 p-3"><dt className="text-soft">{label}</dt><dd className="m-0 break-words text-sm font-bold">{value}</dd></div>)}</dl>
     {!!row?.returned&&<p className="rounded-xl bg-amber-500/15 p-3"><b>{row.returned} {row.returned===1?'photo':'photos'} sent back.</b> Open your set in TrainPlex, replace {row.returned===1?'it':'them'} and submit the same set again.</p>}
     <p>{tips[stage]}</p>
     {row&&<p className="text-xs text-soft">{photos?row.selfies+' selfies · '+row.poses+' poses · '+row.historical+' historical · ':''}{row.worked?'Last worked '+day(row.worked)+' · ':''}Updated {day(row.updated)}</p>}
   </>}
   {data&&<>
    {data.claim&&!row&&<p>ID sent · <b>{data.claim}</b> · We’re checking it</p>}
    {edit?<form className="grid gap-2" onSubmit={e=>{e.preventDefault();const id=String(new FormData(e.currentTarget).get('trainer')||'').trim();if(id)void load(id)}}>
     <label className="font-semibold">Your TrainPlex trainer ID<input className="mt-1 block w-full rounded-xl border bg-panel p-3" name="trainer" required maxLength={26} autoComplete="off" defaultValue={data.claim||row?.trainer||''} placeholder="TRNPLX…"/></label>
     <p className="text-xs text-soft">Use the ID under your name in TrainPlex. Do not enter a vendor code, verification code or password.</p>
     <div className="flex gap-3"><button type="submit" className="min-h-11 rounded-xl bg-[#2248ae] px-3 font-bold text-white" disabled={busy}>Send for matching</button><button type="button" disabled={busy} onClick={()=>setEdit(false)}>Cancel</button></div>
    </form>:<button type="button" className="min-h-11 rounded-xl border px-3 font-semibold" disabled={busy} onClick={()=>setEdit(true)}>{row?'Send a different TrainPlex ID':data.claim?'Correct my trainer ID':'Send my TrainPlex ID'}</button>}
   </>}
   {note&&<p role="status">{note}</p>}
   {s&&s.total>0?<details className="border-t border-current/10 pt-3"><summary className="cursor-pointer font-semibold">Project totals · {s.total} of {s.people} joined · {s.photos} photos</summary>
    <p className="mt-2">{Object.entries(s.stages).map(([name,n])=>n+' '+name.toLowerCase().replace('qc','QC')).join(' · ')}</p>
    {s.latest&&<p className="text-xs text-soft">Latest update {day(s.latest)}</p>}</details>:null}
   <small className="text-soft">Our project team updates this list manually. New activity may take time to appear.</small>
 </section>
}
