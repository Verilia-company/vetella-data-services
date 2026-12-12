"use client";
import {useEffect, useRef, useState} from "react";
import {Download, FileText, LoaderCircle, X} from "lucide-react";
import type {ChatApi} from "./chats";

export type Attachment = {name:string; mime:string; size:number};
export type Upload = Attachment & {data:string};
const limit=2097152;
export const accept=".jpg,.jpeg,.png,.webp,.pdf,.docx,.xlsx,.pptx,.csv,.txt";
const size=(bytes:number)=>bytes>=1048576?(bytes/1048576).toFixed(1)+" MB":Math.ceil(bytes/1024)+" KB";

export async function prepare(file:File):Promise<Upload>{
  let blob:Blob=file, name=file.name;
  if(!/\.(jpe?g|png|webp|pdf|docx|xlsx|pptx|csv|txt)$/i.test(name))
    throw Error("Choose a JPG, PNG, WebP, PDF, Office, CSV or TXT file.");
  if(/\.(jpe?g|png|webp)$/i.test(name)){
    if(file.size>32*1048576) throw Error("Choose a smaller photo.");
    const image=await createImageBitmap(file);
    try{
      if(file.size>limit || image.width*image.height>16000000){
        const scale=Math.min(1,1800/Math.max(image.width,image.height));
        const canvas=document.createElement("canvas");
        canvas.width=Math.max(1,Math.round(image.width*scale));
        canvas.height=Math.max(1,Math.round(image.height*scale));
        const ctx=canvas.getContext("2d")!;
        ctx.fillStyle="white";
        ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(image,0,0,canvas.width,canvas.height);
        blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("Unable to resize photo.")),"image/jpeg",0.82));
        name=name.replace(/\.[^.]+$/,".jpg");
      }
    } finally { image.close(); }
  }
  if(!blob.size || blob.size>limit) throw Error("Choose a non-empty file up to 2 MB.");
  const data=await new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result).split(",")[1]);
    reader.onerror=()=>reject(Error("Couldn’t read this file."));
    reader.readAsDataURL(blob);
  });
  return {data,name:name.slice(-120),size:blob.size,mime:blob.type};
}

export function PendingFile({file,remove,disabled}:{file:Upload;remove:()=>void;disabled:boolean}){
  return <div className="pending-file">
    {file.mime.startsWith("image/")?<img alt="Photo preview" src={`data:${file.mime};base64,${file.data}`}/>:<FileText/>}
    <span>{file.name}<small>{size(file.size)}</small></span>
    <button aria-label="Remove attachment" onClick={remove} disabled={disabled}><X size={18}/></button>
  </div>;
}

export function ChatFile({file,id,task,api}:{file:Attachment;id:string;task:string;api:ChatApi}){
  const photo=file.mime.startsWith("image/");
  const ref=useRef<HTMLDivElement>(null);
  const [requested,setRequested]=useState(false);
  const [failed,setFailed]=useState(false);
  const [url,setUrl]=useState("");
  useEffect(()=>{
    if(!photo || requested || !ref.current || failed) return;
    const observer=new IntersectionObserver(([entry])=>{if(entry.isIntersecting)setRequested(true)});
    observer.observe(ref.current);
    return ()=>observer.disconnect();
  },[photo,requested,failed]);
  useEffect(()=>{
    if(!requested)return;
    let alive=true, src="";
    api("chat-file",{task,id}).then(({data})=>{
      if(!alive)return;
      const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
      src=URL.createObjectURL(new Blob([bytes],{type:photo?file.mime:"application/octet-stream"}));
      setUrl(src);
      if(!photo){
        const link=document.createElement("a");
        link.href=src;
        link.download=file.name;
        link.click();
      }
    }).catch(()=>{if(alive){setFailed(true);setRequested(false)}});
    return ()=>{alive=false;if(src)URL.revokeObjectURL(src)};
  },[requested,api,file.mime,photo,id,task,file.name]);
  const label=<><span>{file.name}<small>{size(file.size)}</small></span><Download size={17}/></>;
  return <div ref={ref} className="chat-file">
    {photo && !failed && (url?<a href={url} target="_blank" rel="noopener noreferrer"><img src={url} alt={file.name}/></a>:<div className="photo-loading"><LoaderCircle className="animate-spin"/></div>)}
    {url?<a download={file.name} href={url}>{label}</a>:
      <button disabled={requested} onClick={()=>{setFailed(false);setRequested(true)}}>
        {failed?"Retry download":requested?"Loading…":label}
      </button>}
  </div>;
}
