import { cp, copyFile } from "node:fs/promises";
await cp("ui/out/_next", "public/_next", { recursive: true });
await copyFile("ui/out/mobile.html", "public/mobile.html");
