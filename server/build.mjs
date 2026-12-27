import {createHash} from 'node:crypto';
import {readFile,readdir,writeFile} from 'node:fs/promises';

const publicDir=new URL('../public/',import.meta.url);
const development=process.env.WORKSPACE_ENV==='development';
const manifestFile=new URL('workspace-manifest.json',publicDir);
const manifestText=await readFile(manifestFile,'utf8');
const manifest=JSON.parse(manifestText);

await Promise.all(manifest.icons.map(async icon=>{
  const url=new URL(icon.src,'https://vetella.invalid');
  const bytes=await readFile(new URL(url.pathname.slice(1),publicDir));
  url.searchParams.set('v',createHash('sha256').update(bytes).digest('hex').slice(0,12));
  icon.src=url.pathname+url.search;
}));
const icon=manifest.icons.find(entry=>entry.sizes==='192x192').src;
const preview=new URL(manifest.icons.find(entry=>entry.sizes==='512x512').src,'https://vetelladata.com').href;
const metadata=[
  '<link rel="icon" type="image/png" sizes="192x192" href="'+icon+'">',
  '<link rel="apple-touch-icon" href="'+icon+'">',
  '<meta property="og:image" content="'+preview+'">',
  '<meta property="og:image:width" content="512">',
  '<meta property="og:image:height" content="512">',
  '<meta property="og:image:alt" content="Vetella Workspace icon">',
  '<meta name="twitter:card" content="summary">',
  '<meta name="twitter:image" content="'+preview+'">',
  '<meta name="twitter:image:alt" content="Vetella Workspace icon">'
].join('\n  ');
const pages=(await readdir(publicDir,{recursive:true})).filter(path=>path.endsWith('.html'));

await Promise.all([
  writeFile(manifestFile,JSON.stringify(manifest,null,2)+'\n'),
  ...pages.map(async path=>{
    const file=new URL(path,publicDir);
    const html=await readFile(file,'utf8');
    const clean=html.replace(/\s*<!-- Vetella icon metadata -->[\s\S]*?<!-- End Vetella icon metadata -->/g,'')
      .replace(/\s*<link rel="apple-touch-icon" href="[^"]+">/g,'');
    const updated=clean.replace(/<\/head>/i,'\n  <!-- Vetella icon metadata -->\n  '+metadata+'\n  <!-- End Vetella icon metadata -->\n</head>');
    await writeFile(file,updated);
  }),
  writeFile(new URL('assets/neon-environment.js',publicDir),'export const developmentBranch='+development+';\n')
]);

if(process.env.VERCEL_ENV==='production' && process.env.NOTIFICATION_EMAIL_VERIFY_COMMIT &&
   process.env.VERCEL_GIT_COMMIT_SHA===process.env.NOTIFICATION_EMAIL_VERIFY_COMMIT){
  await import('./verify-notification-email.mjs');
}

// Opt-in credential check on a single deployment. No charge or token logging.
if(process.env.VERCEL_ENV==='production' && process.env.IOTEC_VERIFY_COMMIT &&
   process.env.VERCEL_GIT_COMMIT_SHA===process.env.IOTEC_VERIFY_COMMIT){
  const {verifyIoTec}=await import('./iotec.mjs');
  await verifyIoTec();
  console.log('ioTec authentication verified');
}

// Check a specific production release with a synthetic question and no chat writes.
if(process.env.VERCEL_ENV==='production' && process.env.GROQ_VERIFY_COMMIT &&
   process.env.VERCEL_GIT_COMMIT_SHA===process.env.GROQ_VERIFY_COMMIT){
  const {respond}=await import('./track-guide.mjs');
  let verified=false;
  await respond({task:'@track:video',visibility:'shared',shareWithGroq:true,
    text:'@groq How can I improve the lighting when filming indoors?'},'1',async (_,r)=>{
      verified=!!r.answer?.startsWith('Groq AI · ');
      return true;
    });
  if(!verified)throw Error('Groq guide verification failed');
  console.log('Groq guide verification passed');
}

if(process.env.VERCEL_ENV==='production'&&process.env.VERCEL_GIT_COMMIT_SHA&&process.env.TRAINPLEX_VERIFY_COMMIT===process.env.VERCEL_GIT_COMMIT_SHA){
  const kit=JSON.parse(process.env.TRAINPLEX_RESOURCES);
  if(!kit.code||!kit.steps.length||!kit.guidelines.length||!kit.android||!kit.ios||!/^[-\w]+$/.test(kit.video))throw Error('Project resources incomplete');
  console.log('Project resources configured');
  try{
    const result=await fetch('https://drive.google.com/file/d/'+kit.video+'/preview',{signal:AbortSignal.timeout(10000)});
    const html=await result.text();
    console.log('Video preview check',result.status,new URL(result.url).hostname,/Face Age Project Training Video/i.test(html),/request access|access denied/i.test(html));
  }catch{console.warn('Video preview check unavailable')}
}
