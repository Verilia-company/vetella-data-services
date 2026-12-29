import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
process.env.WORKSPACE_ENV='development';
const {default:handler}=await import('../api/workspace.mjs');
const {default:certificate}=await import('../api/certificate.mjs');
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const mime={'.jpg':'image/jpeg','.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.mp4':'video/mp4','.vtt':'text/vtt','.pdf':'application/pdf','.csv':'text/csv'};
http.createServer(async(req,res)=>{
 try{
 const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 if(pathname.startsWith('/api/auth/')){
   let body='';req.setEncoding('utf8');
   for await(const chunk of req){body+=chunk;if(body.length>32768){res.writeHead(413).end();return;}}
   req.body=body;
   return await (await import('../api/auth.mjs')).default(req,res);
 }
 if(pathname==='/api/workspace'||pathname==='/api/certificate'){
   if(process.env.SERVE_DIST){res.writeHead(403).end('Design preview only');return;}
   let data='';for await(const b of req){data+=b;if(data.length>2850000){res.writeHead(413).end();return;}}
   req.body=data;res.status=code=>{res.statusCode=code;return res;};res.json=v=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(v));};return await (pathname==='/api/certificate'?certificate:handler)(req,res);
 }
 if(['/course-studio','/course-studio.html'].includes(pathname)){
   res.writeHead(308,{Location:'/workspace/courses'+new URL(req.url,'http://localhost').search}).end();return;
 }
 if(['/collaborate','/collaborate.html'].includes(pathname)){
   res.writeHead(308,{Location:'/partner'+new URL(req.url,'http://localhost').search}).end();return;
 }
 const alias=pathname.match(/^\/(?:mobile|(?:admin|client|contributor)-portal)(?:\/([a-z-]+))?\/?$/);
 if(alias){res.writeHead(308,{Location:'/workspace'+(alias[1]?'/'+alias[1]:'')+new URL(req.url,'http://localhost').search}).end();return;}
 let f=path.resolve(root,'.'+pathname);if(f!==path.resolve(root)&&!f.startsWith(root)){res.writeHead(403).end();return;}
 if(['/auth/callback','/onboarding'].includes(pathname))f=path.join(root,'auth.html');else if(pathname==='/')f=path.join(root,'index.html');else if(pathname==='/workspace/learning')f=path.join(root,'workspace/learning.html');else if(/^\/workspace(?:\/[a-z-]+)?\/?$/.test(pathname))f=path.join(root,'workspace.html');else if(!path.extname(f))f+='.html';
 await stat(f);res.setHeader('Content-Type',mime[path.extname(f)]??'application/octet-stream');res.end(await readFile(f));
 }catch{res.writeHead(404).end('Not found');}
}).listen(3000,'127.0.0.1',()=>console.log('Open http://localhost:3000/workspace'));
