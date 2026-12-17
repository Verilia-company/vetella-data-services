"use client";
import {useEffect,useState} from "react";
import {Bot,Clipboard,Check,ShieldCheck} from "lucide-react";
type Receipt={id:string;title:string;status:string;stage?:string;channel?:string;created?:string};
type Info={recent:Receipt[];expires?:string};
export type AgentApi=(input:object)=>Promise<Info & Receipt & {url?:string;error?:string}>;
const endpoint="https://vetelladata.com/api/mcp";
const template=`Turn my brief into a Vetella task. Ask for missing pay, limits or deadlines. Return only valid JSON, without markdown. Use this example structure and replace all examples. Use mode draft unless I explicitly request upcoming (unconfirmed free reservations, with a 10% early bonus unless I say no bonus: then add "earlyBonus": false) or live (open applications). For upcoming with pay not agreed yet, add "payPending": true and use reward 0 or my estimate; never invent pay. Use USD or UGX. The reward is base pay per approval. Use whole numbers for UGX. Every task requires admin screening. Omit dates if no deadline. Never include private client information.
{"mode":"draft","title":"Speech recording","description":"Record short speech samples.","skill":"Audio collection","instructions":"Record three prompts in a quiet room and check audio quality before submitting.","currency":"USD","reward":4,"peopleCap":20,"submissionLimit":1,"criteria":"Fluent speakers","questions":["What language do you speak?"],"submissionsClose":"2027-03-30"}`;
const button="inline-flex justify-center items-center gap-2 rounded-xl min-h-11 px-4 font-bold bg-[#cdf36b] text-[#102142] disabled:opacity-50";
const card="grid grid-cols-1 gap-3 rounded-3xl bg-panel p-5 shadow-sm";
const fields=["mode","title","description","instructions","skill","currency","reward","peopleCap","submissionLimit","criteria","questions","submissionsOpen","submissionsClose","earlyBonus","payPending"];
function ReceiptLink({row}:{row:Receipt}){
 const url="/workspace/"+(row.stage&&row.stage!=="Confirmed"?"opportunities":"tasks")+"?item="+encodeURIComponent(row.id);
 return <a href={url} className="grid gap-1 border-t py-3"><b>{row.title} ↗</b><span className="text-soft">{row.stage||row.status} · {row.channel==="post"?"MCP":"Admin review"} {row.created?.slice(0,10)}</span></a>
}
export function TaskAgent({api,email}:{api:AgentApi;email:string}){
 const params=Object.fromEntries(new URLSearchParams(location.search));
 const consent=!!params.client_id;
 const [info,show]=useState<Info>(),[busy,lock]=useState(false),[notice,tell]=useState(""),[text,edit]=useState(""),[brief,review]=useState<Record<string,unknown>>(),[copied,copy]=useState("");
 const key="vetella:form:1:taskAgent:"+email;
 useEffect(()=>{
   let mounted=true;
   if(!consent){
     try{edit(sessionStorage.getItem(key)||"")}catch{}
     api({op:"dashboard"}).then(d=>{if(mounted)show(d)}).catch(()=>{if(mounted)tell("Couldn’t load the posting history. Refresh to retry.")});
   }
   return ()=>{mounted=false};
 },[email,consent]);
 async function run(op:string){
   lock(true);tell("");
   try{
     const result=await api({op,params,brief});
     if(result.error)throw Error(result.error);
     if(op==="connect"&&result.url){location.replace(result.url);return}
     if(op==="manual"){
       try{sessionStorage.removeItem(key)}catch{}
       location.assign("/workspace/"+(result.stage==="Upcoming"?"opportunities":"tasks")+"?item="+encodeURIComponent(result.id));return;
     }
     show(await api({op:"dashboard"}));tell("ChatGPT disconnected.");
   }catch(e){tell(e instanceof Error?e.message:"Try again.")}finally{lock(false)}
 }
 function check(){
   try{
     const v=JSON.parse(text.trim().replace(/^\x60{3}(?:json)?/i,"").replace(/\x60{3}$/,""));
     if(!v||Object.keys(v).some(k=>!fields.includes(k))||fields.slice(0,9).some(k=>!Object.hasOwn(v,k))||
       !["draft","upcoming","live"].includes(v.mode)||!["USD","UGX"].includes(v.currency)||
       Object.entries(v).some(([k,a])=>k==="questions"?(!Array.isArray(a)||a.some(q=>typeof q!=="string")):
        ["reward","peopleCap","submissionLimit"].includes(k)?typeof a!=="number":["earlyBonus","payPending"].includes(k)?typeof a!=="boolean":typeof a!=="string"))throw Error();
     review(v);tell("");
   }catch{tell("Check the task JSON against the template. Include the mode, brief, pay, currency and both limits.")}
 }
 async function duplicate(value:string){try{await navigator.clipboard.writeText(value);copy(value)}catch{tell("Select the text and copy it manually.")}}
 return <div className="grid grid-cols-1 gap-4 text-sm [overflow-wrap:anywhere]">
   <section className="rounded-3xl bg-linear-to-br from-[#235ce2] to-[#122852] text-white p-5">
     <Bot size={32} className="text-[#cdf36b]"/><h2 className="my-2 text-xl font-bold">{consent?"Connect ChatGPT to Vetella?":"From conversation to task"}</h2>
     <p>{consent?"Check the account and permissions before connecting.":"Prepare a task in ChatGPT and review it here, or connect a supported workspace via MCP."}</p>
   </section>
   {consent?<section className={card}>
    <strong>{email}</strong>
    <p>Only continue if you just started this connection in ChatGPT. For 30 days, ChatGPT can create drafts, publish tasks and upcoming opportunities, and check your assistant posts. Posting can create payment commitments. Ask it to show you the preview before posting.</p>
    <p>It cannot read contributor details, change existing tasks, approve work or send payouts. Connecting replaces your previous grant. Disconnect anytime from Task assistant.</p>
    <button disabled={busy} className={button} onClick={()=>run("connect")}><ShieldCheck size={18}/>Allow task posting</button>
    <a className="py-3 text-center font-bold" href="/workspace/agent">Cancel</a>
   </section>:<>
    <section className={card}>
     <h2 className="font-bold text-lg">Prepare with ChatGPT</h2>
     <p>Copy the prompt and add your task details in ChatGPT. Paste its JSON response below. Remove any sensitive details first.</p>
     <button className={button} onClick={()=>duplicate(template)}>{copied===template?<Check/>:<Clipboard size={17}/>} {copied===template?"Prompt copied":"Copy task prompt"}</button>
     <details><summary>View template</summary><pre className="whitespace-pre-wrap text-xs py-2">{template}</pre></details>
     <textarea className="rounded-xl border p-3 min-w-0 bg-panel" rows={6} aria-label="Task JSON" placeholder="Paste your task JSON here" maxLength={18000} value={text} onChange={e=>{edit(e.target.value);review(undefined);tell("");try{sessionStorage.setItem(key,e.target.value)}catch{}}}/>
     {!brief?<button className={button} disabled={!text.trim()} onClick={check}>Review task</button>:<>
       <h3 className="font-bold">Review before saving</h3>
       {fields.filter(k=>Object.hasOwn(brief,k)).map(k=><div key={k}><b className="capitalize">{k.replace(/[A-Z]/g,m=>" "+m.toLowerCase())}</b><p className="whitespace-pre-wrap">{Array.isArray(brief[k])?(brief[k] as string[]).join("\n"):String(brief[k])}</p></div>)}
       <p>Admin screening required. {brief.mode==="upcoming"?"Reservations open immediately. "+(brief.payPending?"Pay to be confirmed. ":"")+(brief.earlyBonus===false?"No early bonus.":"Early contributors earn 10% extra on approved work."):brief.mode==="live"?"Applications open immediately.":"Only admins see this draft."}</p>
       <button className={button} disabled={busy} onClick={()=>run("manual")}>{brief.mode==="draft"?"Save draft":brief.mode==="live"?"Publish live task":"Open reservations"}</button>
     </>}
    </section>
    <section className={card}>
      <h2 className="font-bold text-lg">Connect via MCP</h2>
      <p>In ChatGPT Plugins, choose Add custom MCP server if available. Select OAuth with dynamic registration. Paste this URL and approve access as an admin.</p>
      <code>{endpoint}</code><button className={button} onClick={()=>duplicate(endpoint)}>{copied===endpoint?"Copied":"Copy server URL"}</button>
      {info&&<p>{info.expires?"Connected until "+info.expires.slice(0,10):"No active connection"}</p>}
      <button disabled={busy} className="min-h-11 border rounded-xl" onClick={()=>run("revoke")}>Disconnect ChatGPT</button>
    </section>
    <section className={card}><h2 className="font-bold">My recent assistant posts</h2>{info?.recent.map(row=><ReceiptLink key={row.id} row={row}/>)}{info&&!info.recent.length&&<p>No posts yet.</p>}</section>
   </>}
   {notice&&<p role="alert" className="sticky bottom-24 bg-panel p-3 rounded-xl border">{notice}</p>}
 </div>
}
