"use client";
import {useState} from "react";
import {Share2} from "lucide-react";
import {invitations} from "../../public/assets/invitations.js";
export function ShareInvite({academy=false,partner=false,label="Share"}:{academy?:boolean,partner?:boolean,label?:string}){
 const [status,setStatus]=useState("");
 const path=partner?"partner":academy?"academy":"contributors";
 const url="https://vetelladata.com/"+path;
 async function share(){
   setStatus("");
   if(navigator.share){
     try{await navigator.share({title:invitations[path].headline,url});return}
     catch(e){if(e instanceof Error&&e.name==="AbortError")return}
   }
   try{await navigator.clipboard.writeText(url);setStatus("Link copied")}
   catch{setStatus(url)}
 }
 return <div className="invite-share"><button type="button" onClick={share}><Share2 size={18} aria-hidden/>{label}</button><span role="status">{status===url?<input aria-label="Link to copy" readOnly value={url} onFocus={e=>e.target.select()}/>:status}</span></div>
}
