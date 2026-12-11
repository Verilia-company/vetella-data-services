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
for (const page of new Set([...sources, "workspace.html"])) {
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

// Start fetching workspace code in parallel with Next hydration. Keep the
// versioned Neon SDK shared with sign-in and the public course player.
import { build } from "esbuild";
const result = await build({
  entryPoints: ["dist/assets/workspace-entry.js"],
  outdir: "dist/assets",
  entryNames: "workspace-[hash]",
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2020",
  external: ["./neon-sdk-0.7.0-beta.js"],
  metafile: true,
});
const bundle = Object.keys(result.metafile.outputs)[0].slice(out.length);
const sdk =
  process.env.VERCEL_ENV === "preview"
    ? ""
    : '<link rel="modulepreload" href="/assets/neon-sdk-0.7.0-beta.js">';
const workspace = await readFile("dist/workspace.html", "utf8");
await writeFile(
  "dist/workspace.html",
  workspace.replace(
    "</head>",
    sdk +
      '<link rel="modulepreload" href="' +
      bundle +
      '"><script type="module" id="workspace-boot" src="' +
      bundle +
      '"></script></head>',
  ),
);
