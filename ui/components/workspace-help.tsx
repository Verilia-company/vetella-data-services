"use client";
import {useEffect,useState} from "react";
import {Gift,ArrowRight,ChevronDown,Search,Headphones,BookOpen,LifeBuoy,GraduationCap,Wallet,Briefcase,UserRound,MessagesSquare,Settings2,FolderOpen} from "lucide-react";
import {guidesFor,type Role} from "./workspace-guides";

const icons:Record<string,typeof BookOpen>={Referrals:Gift,Learning:GraduationCap,Account:UserRound,Tasks:Briefcase,Earnings:Wallet,Chats:MessagesSquare,Operations:Settings2,Finance:Wallet,Projects:FolderOpen};
const normal=(text:string)=>text.toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
export function WorkspaceHelp({role}:{role?:Role}){
 const [audience,setAudience]=useState<Role>(role||"contributor");
 const [query,search]=useState("");
 const [category,filter]=useState("All");
 useEffect(()=>{
   if(role!=="client" && new URLSearchParams(window.location.search).get("topic")==="referrals")filter("Referrals");
 },[role]);
 const articles=guidesFor(role||audience);
 const terms=normal(query).split(" ");
 const matches=articles.filter(([group,title,steps,,label,tags])=>{
   const text=normal([group,title,...steps,label,tags].join(" "));
   return (category==="All"||group===category)&&terms.every(term=>text.includes(term));
 });
 const support=role?"/workspace/support":"/support";
 return <div className="help-center">
  <div className="help-banner">
   <div><BookOpen size={18}/> Workspace guides</div>
   <h2>How can we help?</h2>
   <label><Search size={20}/><input type="search" aria-label="Search guides" value={query} onChange={e=>search(e.target.value)} placeholder="Search by question or keyword"/></label>
  </div>
  {!role&&<div className="help-audience">{(["contributor","admin","client"] as const).map(r=><button key={r} aria-pressed={audience===r} onClick={()=>{setAudience(r);filter("All")}}>{r==="admin"?"Admin":r==="client"?"Client":"Contributor"}</button>)}</div>}
  <div className="help-filter">{["All",...new Set(articles.map(a=>a[0]))].map(name=><button key={name} aria-pressed={category===name} onClick={()=>filter(name)}>{name}</button>)}</div>
  <div className="help-line"><span role="status">{matches.length} {matches.length===1?"guide":"guides"}</span><a href={support}><Headphones size={18}/>Contact support</a></div>
  <div className="help-list">
   {!matches.length&&<div>No matching guides. Try a shorter search or <button onClick={()=>{search("");filter("All")}}>show all guides</button>.</div>}
   {matches.map(([group,title,steps,url,action])=>{
     const Icon=icons[group]||BookOpen;
     return <details key={title}>
       <summary><Icon size={19}/>{title}<ChevronDown size={17}/></summary>
       <ol>{steps.map(step=><li key={step}>{step}</li>)}</ol>
       <a href={url==="support"?support:url.startsWith("/")?url:"/workspace/"+url}>{action}<ArrowRight size={16}/></a>
     </details>
   })}
  </div>
 </div>
}

export function Support({email,bind}:{email?:string,bind?:(form:HTMLFormElement|null)=>void}){
 return <div className="help-center">
   <div className="help-banner"><div><LifeBuoy size={18}/>Vetella support</div>
     <h2>Tell us what happened</h2>
     <p>Our team can follow up by email. Keep your reference number for any follow-up.</p>
   </div>
   <div className="help-line"><a href={email?"/workspace/help":"/help"}><BookOpen size={17}/>Search Help</a><a href="mailto:info@vetella.tech">info@vetella.tech</a></div>
   <form className="help-request" data-support="" ref={bind} method="post">
    <fieldset>
     <label>Topic<select name="topic" required defaultValue=""><option value="" disabled>Choose a topic</option>{["Account and sign-in","Tasks and submissions","Earnings and referrals","Courses and certificates","Payments and refunds","Chats and files","Client projects","Privacy or safety","Technical issue","Other"].map(t=><option key={t}>{t}</option>)}</select></label>
     <label>Reply email<input type="email" name="email" autoComplete="email" required defaultValue={email} maxLength={254}/></label>
     <label>Subject<input required name="subject" minLength={3} maxLength={110} placeholder="Summarise your issue"/></label>
     <label>Details<textarea required name="details" rows={5} minLength={10} maxLength={4000} placeholder="What did you try? Include the page, task or order reference if relevant."/></label>
     <small>Only include details needed to resolve your request. Never share passwords, PINs, verification codes or private project files.</small>
     <button disabled type="submit">Send request <ArrowRight size={18}/></button>
    </fieldset>
    <p role="status" tabIndex={-1}></p>
    <button type="button" hidden data-another="">Send another request</button>
   </form>
 </div>
}
