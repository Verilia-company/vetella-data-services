import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

test(
  "the Next export covers every original entry and resolves local links",
  { skip: !existsSync("dist/index.html") },
  () => {
    const routes = readdirSync("public", { recursive: true }).filter(
      (path) => path.endsWith(".html") && path !== "mobile.html",
    );
    assert.ok(routes.length >= 51);
    for (const path of [...routes, "workspace.html"]) {
      const page = readFileSync("dist/" + path, "utf8");
      assert.match(page, /<title>.+?<\/title>/, path);
      assert.match(page, /_next\/static/, path);
      assert.match(page, /rel="icon"/, path);
      for (const [, url] of page.matchAll(/(?:href|src)="(\/[^"#? ]*)/g)) {
        const file = decodeURIComponent(url);
        if (
          /^\/(workspace|(?:admin|contributor|client)-portal)(\/|$)/.test(file)
        )
          continue;
        assert.ok(
          existsSync("dist" + file) || existsSync("dist" + file + ".html"),
          path + " links to " + file,
        );
      }
    }
  },
);

test(
  "workspace starts one versioned module before hydration",
  { skip: !existsSync("dist/workspace.html") },
  () => {
    const page = readFileSync("dist/workspace.html", "utf8");
    const path = page.match(
      /id="workspace-boot" src="(\/assets\/workspace-[A-Z0-9]+\.js)"/,
    )?.[1];
    assert.ok(path && existsSync("dist" + path));
    assert.ok(page.includes('rel="modulepreload" href="' + path + '"'));
    assert.equal(page.split('id="workspace-boot"').length, 2);
    assert.ok(page.indexOf('id="workspace-boot"') < page.indexOf("</head>"));
  },
);
