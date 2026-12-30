import {readFile} from 'node:fs/promises';
import {loadCard} from '../server/card-loader.mjs';
import {metadata} from '../server/project-card.mjs';
const shell=readFile('server/card-assets/workspace.html','utf8');
export default async function handler(req,res){
 res.setHeader('Content-Type','text/html; charset=utf-8');
 res.setHeader('Cache-Control','no-store');
 const c=await loadCard(req.query.item,req.query.lang).catch(()=>null);
 return res.status(200).send(metadata(await shell,c));
}
