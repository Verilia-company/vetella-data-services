"use client";
import {useState} from "react";
import {ArrowLeftRight, Bell, BriefcaseBusiness, Camera, Download, PenLine, Save, Trash2, UserRound} from "lucide-react";
import {regions} from "../../public/assets/profile-regions.js";
import {countries,languages,specialties,choices} from "../../public/assets/profile-options.js";
import {agreements,policyVersion} from "../../public/assets/workspace-consent.js";
import {readDraft,writeDraft} from "../../public/assets/tab-drafts.js";

type Fields=Record<string,unknown>;
export type StaffControls={
  photo?:string;
  memberRole:string;
  switchMode:(fields:Fields)=>Promise<void>;
  save:(fields:Fields)=>Promise<void>;
  signature:()=>Promise<string>;
};
const topics={tasks:"Task applications and blockers",reviews:"Submission reviews",assessments:"Assessments",projects:"Client projects",orders:"Course payments"};
const problem=(e:unknown)=>e instanceof Error?e.message:"Please try again.";
function pick(name:string,label:string,values:string[],value:string,required=true){
  return <label>{label}<select name={name} required={required} defaultValue={value||""}>
    <option value="">Choose {label.toLowerCase()}</option>
    {values.map(v=><option key={v}>{v}</option>)}
  </select></label>;
}
function basics(form:HTMLFormElement){
  return Object.fromEntries(Array.from(new FormData(form)).filter(([k,v])=>typeof v==="string"&&
    !agreements.some(([key])=>key===k)&&k!=="topic"));
}
export function WorkspaceSwitch({staff,admin,email,name}:{staff:StaffControls;admin:boolean;email:string;name:string}){
  const key=["staffSetup",email];
  const [open,setOpen]=useState(()=>!!readDraft(key));
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const draft=readDraft(key)||{};
  const [country,setCountry]=useState<string>(draft.country||"");
  const setup=admin&&staff.memberRole==="new";
  async function enter(fields:Fields){
    setBusy(true);setError("");
    try{await staff.switchMode({...fields,workspace:admin?"contributor":"admin"});}
    catch(e){setError(problem(e));setBusy(false);}
  }
  return <section className="py-4">
    <div className="flex items-center justify-between gap-2">
      <div><p className="text-xs text-soft">Active workspace</p><strong>{admin?"Administrator":"Contributor"}</strong></div>
      {staff.memberRole!=="client"&&<button type="button" className="button outline" disabled={busy}
        aria-expanded={setup?open:undefined} onClick={()=>setup?setOpen(!open):enter({})}>
        <ArrowLeftRight size={17}/>{busy?"Switching…":open&&setup?"Close setup":admin?"Switch to contributor":"Switch to admin"}</button>}
    </div>
    {staff.memberRole==="client"&&<p>This email already has a client profile.</p>}
    {setup&&open&&<form className="work-row mt-3" onChange={e=>{
      const fields=basics(e.currentTarget);
      if(fields.country!==country){fields.region="";fields.city="";setCountry(String(fields.country));}
      writeDraft(key,fields);
    }}
      onSubmit={e=>{e.preventDefault();enter(Object.fromEntries(new FormData(e.currentTarget)));}}>
      <h2>Set up your contributor profile</h2>
      <p>Use the same login. Your admin profile stays separate. Switching applies across devices.</p>
      <label>Full name<input name="name" required maxLength={80} defaultValue={draft.name??name}/></label>
      {pick("country","Country",Object.keys(countries),draft.country)}
      <div key={country}>
        {regions(country).length?pick("region","Region or district",regions(country),draft.region):
          <label>Region or district<input name="region" required maxLength={80} defaultValue={draft.region}/></label>}
        <label>City or town<input name="city" required maxLength={80} defaultValue={draft.city}/></label>
      </div>
      <label>Phone with country code<input type="tel" name="phone" required maxLength={26} defaultValue={draft.phone}/></label>
      {pick("contact","Preferred contact",choices.contact,draft.contact)}
      {pick("availability","Availability",choices.availability,draft.availability)}
      {pick("languages","Primary language",languages,draft.languages)}
      {pick("proficiency","Language proficiency",choices.proficiency,draft.proficiency)}
      {pick("skill","Specialty",specialties,draft.skill)}
      {pick("level","Skill level",choices.level,draft.level)}
      {pick("paid","Have you done paid work in this specialty?",choices.paid,draft.paid)}
      {agreements.map(([k,text,title,url])=><div key={k}>
        <a href={url} target="_blank" rel="noopener noreferrer" className="underline">{title}</a>
        <label className="staff-toggle"><input type="checkbox" name={k} required value={policyVersion}/>{text}</label>
      </div>)}
      <button className="button primary" disabled={busy}>Create profile and switch</button>
    </form>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}

async function resize(file:File,photo:boolean){
  if(file.size>5*1024*1024||!["image/png","image/jpeg","image/webp"].includes(file.type))throw Error("Choose a JPG, PNG or WebP up to 5 MB.");
  const image=await createImageBitmap(file);
  try{
    const canvas=document.createElement("canvas");
    const width=canvas.width=photo?180:420,height=canvas.height=photo?180:140;
    const ctx=canvas.getContext("2d")!;
    ctx.fillStyle="white";ctx.fillRect(0,0,width,height);
    const scale=(photo?Math.max:Math.min)(width/image.width,height/image.height);
    const w=image.width*scale,h=image.height*scale;
    ctx.drawImage(image,(width-w)/2,(height-h)/2,w,h);
    for(const quality of [.9,.75,.55]){
      const result=canvas.toDataURL("image/jpeg",quality);
      if(result.length<=(photo?52000:75000))return result;
    }
    throw Error("Choose a simpler image.");
  }finally{image.close();}
}

function SignedCopy({signature,name,jobTitle}:{signature:string;name:string;jobTitle:string}){
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [record,setRecord]=useState<{title:string;name:string}|null>(null);
  return <details className="work-row">
    <summary className="cursor-pointer font-bold">Sign a certificate copy</summary>
    <form className="grid gap-3" onSubmit={async e=>{
      e.preventDefault();setBusy(true);setError("");
      try{
        const url=new URL(String(new FormData(e.currentTarget).get("link")));
        const proof=url.searchParams.get("proof");
        if(url.origin!=="https://vetelladata.com"||url.pathname!=="/certificate"||!proof)throw Error("Paste a Vetella certificate sharing link.");
        const response=await fetch("/api/certificate?"+new URLSearchParams({proof}),{cache:"no-store"});
        if(!response.ok)throw Error("We couldn’t verify that certificate.");
        setRecord(await response.json());
      }catch(e){setError(problem(e));}finally{setBusy(false);}
    }}>
      <label>Certificate link<input type="url" required name="link" onChange={()=>setRecord(null)}/></label>
      <button className="button outline" disabled={busy}>Verify certificate</button>
      {record&&<><p>{record.name} · {record.title}</p>
        <p>Only the downloaded PDF will include your signature.</p>
        <button className="button primary" type="button" disabled={busy} onClick={async()=>{
          setBusy(true);
          try{const {downloadCertificate}=await import("../../public/assets/certificate-art.js");
            await downloadCertificate({...record,signer:{signature,name,jobTitle}});}
          catch(e){setError(problem(e));}finally{setBusy(false);}
        }}><Download size={17}/> Sign and download PDF</button></>}
      {error&&<p role="alert">{error}</p>}
    </form>
  </details>;
}

export function StaffProfile({person,email,staff}:{person:Record<string,string>;email:string;staff:StaffControls}){
  const key=["staff",email];
  const [p]=useState(()=>({...person,...readDraft(key)}));
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [images,setImages]=useState<{photo?:string;signature?:string}>({});
  const [saved,setSaved]=useState("");
  const photo=images.photo??person.photo;
  const signature=images.signature??saved;
  function fields(form:HTMLFormElement){
    const checked=new FormData(form).getAll("topic");
    return {...basics(form),muted:Object.keys(topics).filter(k=>!checked.includes(k))};
  }
  function upload(k:"photo"|"signature",label:string){
    return <label className="button outline cursor-pointer">
      {k==="photo"?<Camera size={16}/>:<PenLine size={16}/>}{label}
      <input type="file" hidden disabled={busy} accept="image/png,image/jpeg,image/webp" onChange={async e=>{
        const file=e.target.files?.[0];if(!file)return;
        e.target.value="";setBusy(true);setError("");
        try{const value=await resize(file,k==="photo");setImages(prev=>({...prev,[k]:value}));}
        catch(e){setError(problem(e));}finally{setBusy(false);}
      }}/>
    </label>;
  }
  function remove(k:"photo"|"signature"){
    return <button type="button" className="button outline" aria-label={"Remove "+k} onClick={()=>setImages({...images,[k]:""})}><Trash2 size={17}/></button>;
  }
  function field(k:string,label:string,max:number){
    return <label>{label}{max>120?<textarea name={k} rows={3} maxLength={max} defaultValue={p[k]}/>:
      <input name={k} type={k==="phone"?"tel":"text"} defaultValue={p[k]} maxLength={max} required={k==="name"}/>}</label>;
  }
  return <>
    <form className="work-row" onChange={e=>writeDraft(key,fields(e.currentTarget))}
      onSubmit={async e=>{
        e.preventDefault();setBusy(true);setError("");
        try{await staff.save({...fields(e.currentTarget),...images});}
        catch(e){setError(problem(e));setBusy(false);}
      }}>
      <div className="flex flex-wrap items-center gap-3">
        {photo?<img src={photo} alt="Profile" className="size-16 rounded-full"/>:
          <span className="grid size-16 place-items-center rounded-full bg-[#364e80] text-white"><UserRound size={30}/></span>}
        {upload("photo",photo?"Change photo":"Add photo")}{photo&&remove("photo")}
      </div>
      <p className="break-all">{email}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {field("name","Full name",80)}{field("phone","Phone number",35)}
        {pick("country","Country",Object.keys(countries),p.country,false)}{field("location","City or location",120)}
      </div>
      <h2><BriefcaseBusiness size={19}/> Professional details</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {field("department","Department",80)}{field("jobTitle","Job title",100)}
      </div>
      {field("responsibilities","Responsibilities",600)}{field("bio","Professional bio",750)}
      <h2><Bell size={19}/> In-app notifications</h2>
      <div>{Object.entries(topics).map(([k,v])=><label className="staff-toggle" key={k}>
        <input type="checkbox" name="topic" value={k} defaultChecked={!p.muted?.includes(k)}/>{v}</label>)}</div>
      <h2><PenLine size={19}/> Signature</h2>
      <p>Upload a signature on a plain background. Save it to sign individual certificate copies or download it for official documents.</p>
      {signature&&<img src={signature} className="w-full max-w-xs rounded-xl" alt="Signature preview"/>}
      <div className="flex flex-wrap items-center gap-2">
        {person.hasSignature&&images.signature===undefined&&!saved&&<button type="button" className="button outline" disabled={busy} onClick={async()=>{
          setBusy(true);setError("");
          try{setSaved(await staff.signature());}catch(e){setError(problem(e));}finally{setBusy(false);}
        }}>View saved signature</button>}
        {upload("signature","Upload signature")}
        {(signature||person.hasSignature&&images.signature===undefined)&&remove("signature")}
        {saved&&images.signature===undefined&&<a className="button outline" download="signature.jpg" href={saved}><Download size={17}/> Download</a>}
      </div>
      {error&&<p role="alert">{error}</p>}
      <button className="button primary" disabled={busy}><Save size={17}/>{busy?"Please wait…":"Save profile"}</button>
    </form>
    {saved&&images.signature===undefined&&<SignedCopy signature={saved} name={person.name} jobTitle={person.jobTitle}/>}
  </>;
}
