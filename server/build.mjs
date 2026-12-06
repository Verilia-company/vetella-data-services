import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';

const publicDir=new URL('../public/',import.meta.url);
const development=process.env.WORKSPACE_ENV==='development';
const manifestFile=new URL('workspace-manifest.json',publicDir);
const workspaceFile=new URL('contributor-portal.html',publicDir);
const [manifestText,workspacePage]=await Promise.all([readFile(manifestFile,'utf8'),readFile(workspaceFile,'utf8')]);
const manifest=JSON.parse(manifestText);

await Promise.all(manifest.icons.map(async icon=>{
  const url=new URL(icon.src,'https://vetella.invalid');
  const bytes=await readFile(new URL(url.pathname.slice(1),publicDir));
  url.searchParams.set('v',createHash('sha256').update(bytes).digest('hex').slice(0,12));
  icon.src=url.pathname+url.search;
}));
const appleIcon=manifest.icons.find(icon=>icon.sizes==='192x192');
const workspaceHtml=workspacePage.replace(/(<link rel="apple-touch-icon" href=")[^"]+/,(_,prefix)=>prefix+appleIcon.src);

await Promise.all([
  writeFile(manifestFile,JSON.stringify(manifest,null,2)+'\n'),
  writeFile(workspaceFile,workspaceHtml),
  writeFile(new URL('assets/neon-environment.js',publicDir),'export const developmentBranch='+development+';\n')
]);

if(process.env.VERCEL_ENV==='production' && process.env.NOTIFICATION_EMAIL_VERIFY_COMMIT &&
   process.env.VERCEL_GIT_COMMIT_SHA===process.env.NOTIFICATION_EMAIL_VERIFY_COMMIT){
  await import('./verify-notification-email.mjs');
}
