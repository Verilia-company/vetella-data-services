import {
  cp,
  copyFile,
  mkdir,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { dirname } from "node:path";
const out = "dist";
await rm(out, { recursive: true, force: true });
await mkdir(out);
for (const item of ["assets", "workspace-manifest.json", "workspace-sw.js"])
  await cp("public/" + item, out + "/" + item, { recursive: true });
await cp("ui/out/_next", out + "/_next", { recursive: true });
const sources = (await readdir("public", { recursive: true })).filter(
  (p) => p.endsWith(".html") && p !== "mobile.html" && !p.startsWith("_next/"),
);
const workspacePages = new Set(["workspace.html", "workspace/learning.html"]);
for (const page of new Set([...sources, ...workspacePages])) {
  await mkdir(dirname(out + "/" + page), { recursive: true });
  await copyFile("ui/out/" + page, out + "/" + page);
}
if (process.env.VERCEL_ENV === "preview") {
  for (const name of ["workspace-cloud.js", "studio-cloud.js"])
    await copyFile("preview/" + name, out + "/assets/" + name);
  await copyFile(
    "server/courses.example.json",
    out + "/assets/example-courses.json",
  );
  await writeFile(
    out + "/assets/google-one-tap.js",
    "export function startOneTap(){} export function stopOneTap(){}",
  );
  await writeFile(
    out + "/assets/certificate-page.js",
    `const panel=document.querySelector('#certificate-result');panel.removeAttribute('aria-busy');panel.textContent='Certificate verification requires the original link on vetelladata.com.'`,
  );
}
console.log(
  "Exported Next pages including all " + sources.length + " source entries.",
);

// Only fingerprint static files. Page HTML, session checks and API responses
// remain outside the long-lived cache so a new deployment can replace them.
import { build } from "esbuild";
import { createHash } from "node:crypto";
const assets = out + "/assets";
const entries = ["workspace-entry", "academy-entry", "auth-page", "site",
  "theme", "course-studio", "certificate-page", "workspace-install"];
// Bundle each app entry separately to avoid a waterfall of tiny shared chunks.
// The public site keeps just theme and the on-demand contact form split out.
const groups = [["site","theme"], ...entries.filter(x=>x!=="site"&&x!=="theme").map(name=>[name])];
const results = await Promise.all(groups.map(group=>build({
  entryPoints: group.map(name => assets + "/" + name + ".js"),
  outdir: assets + "/v",
  entryNames: "[name]-[hash]",
  chunkNames: "shared-[hash]",
  bundle: true,
  splitting: group.length>1,
  minify: true,
  format: "esm",
  target: "es2022",
  plugins: [{
    name: "shared-neon-sdk",
    setup(builder) {
      builder.onResolve({filter: /^\.\/neon-sdk-0\.7\.0-beta\.js$/}, () => ({
        path: "/assets/neon-sdk-0.7.0-beta.js", external: true,
      }));
    },
  }],
  metafile: true,
})));
const outputs = Object.assign({},...results.map(r=>r.metafile.outputs));
const versions = new Map();
for (const [file, info] of Object.entries(outputs)) {
  if (info.entryPoint) versions.set(info.entryPoint.slice(out.length),file.slice(out.length));
}
for (const name of await readdir(assets)) {
  if (!name.endsWith(".css")) continue;
  const bytes = await readFile(assets + "/" + name);
  const hash = createHash("sha256").update(bytes).digest("hex").slice(0,16);
  const url = "/assets/v/" + name.slice(0,-4) + "-" + hash + ".css";
  await writeFile(out + url, bytes);
  versions.set("/assets/" + name, url);
}
// Preload this route's dependency graph while React hydrates. Lazy features
// like the contact form's API client still wait until the user needs them.
function preload(url, urls) {
  if (urls.has(url)) return;
  urls.add(url);
  for (const dep of outputs[out + url]?.imports ?? []) {
    if (dep.kind === "dynamic-import") continue;
    preload(dep.external ? dep.path : dep.path.slice(out.length),urls);
  }
}
for (const page of new Set([...sources, ...workspacePages])) {
  const path = out + "/" + page;
  let html = await readFile(path,"utf8");
  const urls = new Set();
  for (const [source, version] of versions) {
    if (!html.includes(source)) continue;
    html = html.replaceAll(source, version);
    if (!workspacePages.has(page) && version.endsWith(".js")) preload(version,urls);
  }
  let boot = "";
  if (workspacePages.has(page)) {
    const url = versions.get("/assets/workspace-entry.js");
    preload(url,urls);
    boot = '<script type="module" id="workspace-boot" src="' + url + '"></script>';
  }
  const connect = process.env.VERCEL_ENV==="production" && urls.has("/assets/neon-sdk-0.7.0-beta.js")
    ? '<link rel="preconnect" href="https://ep-damp-morning-bh9j0g3u.neonauth.c-10.eu-central-1.aws.neon.tech" crossorigin>'
    : "";
  const hints = [...urls].map(url=>'<link rel="modulepreload" href="'+url+'">').join("");
  await writeFile(path,html.replace("</head>", connect + hints + boot + "</head>"));
}

import {buildFlyers,buildInvitations} from './course-flyers.mjs';
await buildFlyers(out);
await buildInvitations(out);

import sharp from 'sharp';
import {card} from './project-card.mjs';
import {renderCard} from './render-card.mjs';
await mkdir('server/card-assets',{recursive:true});
await copyFile(out+'/workspace.html','server/card-assets/workspace.html');
await copyFile('node_modules/next/dist/compiled/@vercel/og/Geist-Regular.ttf','server/card-assets/Geist-Regular.ttf');
await sharp('public/assets/vetella-logo.webp').resize(196).greyscale().negate().linear(1.24,-4).png().toFile('server/card-assets/mark.png');
const sample=await renderCard(card({id:'true-face-2026',title:'True Face · Facial image collection',currency:'USD',reward:4}));
if(sample.length<12000)throw Error('Project flyer failed to render');

// Package the approved MP4 only with the ticket-protected function, outside dist.
import {source,size,duration} from './training.mjs';
await mkdir('server/training-media',{recursive:true});
try{
const chunks=[];
for(let start=0;start<size;start+=8000000){
 const end=Math.min(start+7999999,size-1);
 const response=await fetch('https://drive.usercontent.google.com/download?id='+source+'&export=download&confirm=t',
   {headers:{Range:'bytes='+start+'-'+end},signal:AbortSignal.timeout(45000)});
 if(response.status!==206||response.headers.get('content-range')!=='bytes '+start+'-'+end+'/'+size)throw Error('Training video range unavailable');
 chunks.push(Buffer.from(await response.arrayBuffer()));
}
const movie=Buffer.concat(chunks),mvhd=movie.lastIndexOf('mvhd');
if(movie.length!==size||movie.indexOf('ftyp')!==4||mvhd<0||Math.abs(movie.readUInt32BE(mvhd+20)/movie.readUInt32BE(mvhd+16)-duration)>.01)throw Error('Check training video duration');
await writeFile('server/training-media/intro.mp4',movie);
console.log('Training video ready');
}catch{
 console.warn('Training video will stream from Drive');
 await writeFile('server/training-media/intro.mp4','');
}
