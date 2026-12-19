import {authenticated,mailEvent} from '../server/mail-log.mjs';
import {database} from '../server/workspace-db.mjs';
export const config={api:{bodyParser:false}};
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST'||process.env.VERCEL_ENV!=='production')return res.status(404).end();
 const chunks=[];let size=0;
 for await(const chunk of req){
   size+=chunk.length;if(size>262144)return res.status(413).end();
   chunks.push(Buffer.from(chunk));
 }
 const raw=Buffer.concat(chunks);
 if(!authenticated(raw,req.headers,process.env.RESEND_WEBHOOK_SECRET))return res.status(401).end();
 try{
   const item=mailEvent(JSON.parse(raw.toString('utf8')));
   if(item)await database('workspace_mail_event',null,{item});
   return res.status(204).end();
 }catch{return res.status(503).end()}
}
