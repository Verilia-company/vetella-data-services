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
      /id="workspace-boot" src="(\/assets\/v\/workspace-entry-[A-Z0-9]+\.js)"/,
    )?.[1];
    assert.ok(path && existsSync("dist" + path));
    assert.ok(page.includes('rel="modulepreload" href="' + path + '"'));
    assert.equal(page.split('id="workspace-boot"').length, 2);
    assert.ok(page.indexOf('id="workspace-boot"') < page.indexOf("</head>"));
  },
);

test("versioned public assets are preloaded and private API routes are excluded", {skip:!existsSync("dist/academy.html")},()=>{
  const html=readFileSync("dist/academy.html","utf8");
  assert.match(html,/rel="modulepreload" href="\/assets\/v\/academy-entry-[A-Z0-9]+\.js"/);
  assert.match(html,/\/assets\/v\/academy-[a-f0-9]{16}\.css/);
  const rules=JSON.parse(readFileSync("vercel.json","utf8")).headers;
  const immutable=rules.filter(rule=>rule.headers.some(h=>h.key==="Cache-Control"&&h.value.includes("immutable")));
  assert.deepEqual(immutable.map(rule=>rule.source).sort(),["/_next/static/:path*","/assets/neon-sdk-0.7.0-beta.js","/assets/v/:path*"]);
});

test("Courses owns the editor and legacy Studio bookmarks redirect", () => {
  const config=JSON.parse(readFileSync("vercel.json","utf8"));
  assert.equal(config.redirects.find(r=>r.source==="/course-studio")?.destination,"/workspace/courses");
  assert.equal(existsSync("public/course-studio.html"),false);
  assert.ok(existsSync("public/workspace/courses/editor.html"));
  assert.doesNotMatch(readFileSync("ui/app/workspace/page.tsx","utf8"),/Course Studio|href="\/course-studio"/);
  const operations=readFileSync("public/assets/operations.js","utf8");
  assert.match(operations,/\/workspace\/courses\/editor\?new=1/);
  assert.match(operations,/\/workspace\/courses\/editor\?course=/);
  assert.match(operations,/data-form="admin-invite"/);
});
