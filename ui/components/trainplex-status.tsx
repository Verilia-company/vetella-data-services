"use client";
import {useEffect,useState} from 'react';
import {CheckCircle2,RefreshCw} from 'lucide-react';

type PartnerStatus={
 row:null|{trainer:string;stage:'Not started'|'In progress'|'With QC'|'Accepted';selfies:number;poses:number;historical:number;worked:string|null;observed:string;updated:string};
 summary:{total:number;accepted:number;qc:number;started:number;waiting:number;photos:number;latest:string|null;earliest:string|null};
 claim:string|null;
};
export type CheckTrainplex=(trainer?:string)=>Promise<PartnerStatus>;
const day=(v:string)=>new Date(v).toLocaleDateString('en-GB',{timeZone:'Africa/Kampala',day:'numeric',month:'short',year:'numeric'});
const tips={
 'Not started':'Open the existing True Face task in TrainPlex to begin.',
 'In progress':'Continue the existing set in TrainPlex. Check that all required sections are complete.',
 'With QC':'Your set is with quality control. Wait for feedback and keep your existing submission.',
 'Accepted':'TrainPlex has accepted your set. Vetella checks the full set and vendor attribution separately before crediting earnings.'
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
 const row=data?.row,s=data?.summary;
 return <section className="grid min-w-0 gap-3 rounded-2xl border border-blue-400/40 bg-panel p-4" aria-label="TrainPlex status">
   <div className="flex flex-wrap items-center justify-between gap-2">
    <h3 className="text-base font-bold">My TrainPlex status</h3>
    <button type="button" disabled={busy} onClick={()=>load()} className="inline-flex min-h-11 items-center gap-2 font-semibold disabled:opacity-60"><RefreshCw size={15}/>{busy?'Checking…':'Refresh'}</button>
   </div>
   {row?<><div className="rounded-xl bg-emerald-500/10 p-3">
     <b className="flex items-center gap-2"><CheckCircle2 size={17}/>Connected · {row.stage}</b>
     <p className="mt-1 text-xs">{row.trainer} · Report dated {day(row.observed)}</p></div>
     <p>{tips[row.stage]}</p>
     <div className="grid grid-cols-3 gap-2 text-center">{[['Selfies',row.selfies],['Poses',row.poses],['Historical',row.historical]].map(([label,n])=><div key={label} className="rounded-xl bg-blue-500/10 p-2 text-xs"><b className="block text-lg">{n}</b>{label}</div>)}</div>
     <p className="text-xs text-soft">{row.selfies+row.poses+row.historical} photos{row.worked?' · Last worked '+day(row.worked):''} · Updated {day(row.updated)}</p>
   </>:data&&<p className="rounded-xl bg-blue-500/10 p-3"><b className="block">{data.claim?'ID awaiting confirmation':'Connection not confirmed yet'}</b>This does not mean your work was rejected. If you already joined in TrainPlex, keep your existing set.</p>}
   {data&&<>
    {data.claim&&data.claim!==row?.trainer&&<p>Submitted ID · <b>{data.claim}</b> · Awaiting review</p>}
    {edit?<form className="grid gap-2" onSubmit={e=>{e.preventDefault();const id=String(new FormData(e.currentTarget).get('trainer')||'').trim();if(id)void load(id)}}>
     <label className="font-semibold">Your TrainPlex trainer ID<input className="mt-1 block w-full rounded-xl border bg-panel p-3" name="trainer" required maxLength={26} autoComplete="off" defaultValue={data.claim||row?.trainer||''} placeholder="TRNPLX…"/></label>
     <p className="text-xs text-soft">Use the ID under your name in TrainPlex. Do not enter a vendor code, verification code or password.</p>
     <div className="flex gap-3"><button type="submit" className="min-h-11 rounded-xl bg-[#2248ae] px-3 font-bold text-white" disabled={busy}>Send for matching</button><button type="button" disabled={busy} onClick={()=>setEdit(false)}>Cancel</button></div>
    </form>:<button type="button" className="min-h-11 rounded-xl border px-3 font-semibold" disabled={busy} onClick={()=>setEdit(true)}>{row?'Report an ID mismatch':data.claim?'Correct my trainer ID':'Send my TrainPlex ID'}</button>}
   </>}
   {note&&<p role="status">{note}</p>}
   {s&&s.total>0?<details className="border-t border-current/10 pt-3"><summary className="cursor-pointer font-semibold">Project totals · {s.total} listed · {s.photos} photos</summary>
    <p className="mt-2">{s.waiting} not started · {s.started} in progress · {s.qc} with QC · {s.accepted} accepted</p>
    {s.latest&&<p className="text-xs text-soft">Report dates {s.earliest&&s.earliest!==s.latest?day(s.earliest)+' – ':''}{day(s.latest)}</p>}</details>:null}
   <small className="text-soft">Our project team updates this list manually. New activity may take time to appear.</small>
 </section>
}
