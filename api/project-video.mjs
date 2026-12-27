import {open} from 'node:fs/promises';
import {validTicket,size,source} from '../server/training.mjs';
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');
 res.setHeader('Cross-Origin-Resource-Policy','same-origin');
 if(!validTicket(req.query.exp,req.query.mac)||!['GET','HEAD'].includes(req.method))return res.status(403).end();
 res.setHeader('Content-Type','video/mp4');
 res.setHeader('Accept-Ranges','bytes');
 if(req.method==='HEAD'){res.setHeader('Content-Length',size);return res.status(200).end()}
 const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'bytes=0-');
 const start=Number(range?.[1]),end=Math.min(size-1,start+2097151,Number(range?.[2]||size-1));
 if(!range||start>end||start>=size){
   res.setHeader('Content-Range','bytes */'+size);return res.status(416).end();
 }
 const file=await open('server/training-media/intro.mp4','r');
 try{
  const buffer=Buffer.alloc(end-start+1);
  let bytesRead;
  if((await file.stat()).size===size)({bytesRead}=await file.read(buffer,0,buffer.length,start));
  else {
    const r=await fetch('https://drive.usercontent.google.com/download?id='+source+'&export=download&confirm=t',{headers:{Range:'bytes='+start+'-'+end},signal:AbortSignal.timeout(15000)});
    if(r.status!==206||r.headers.get('content-range')!=='bytes '+start+'-'+end+'/'+size)throw Error('Training media unavailable');
    bytesRead=Buffer.from(await r.arrayBuffer()).copy(buffer);
  }
  if(bytesRead!==buffer.length)throw Error('Video read failed');
  res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+size);
  res.setHeader('Content-Length',buffer.length);
  return res.status(206).end(buffer);
 }finally{await file.close()}
}
