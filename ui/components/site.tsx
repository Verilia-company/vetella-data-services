import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import parse, {
  Element,
  domToReact,
  type DOMNode,
  type HTMLReactParserOptions,
} from "html-react-parser";
import {
  ArrowUpRight,
  ScanLine,
  AudioLines,
  Camera,
  FileText,
  Languages,
  Mic,
  ChartNoAxesCombined,
  Blocks,
  Clapperboard,
  CheckCheck,
} from "lucide-react";
import { Header, Example, Enhance, PreviewTools } from "./site-interactive";

const source = resolve(
  process.cwd(),
  existsSync("public/index.html") ? "public" : "../public",
);
export const ids = readdirSync(source, { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".html") && file !== "mobile.html")
  .map((file) => file.slice(0, -5));
function read(id: string) {
  if (!ids.includes(id)) throw Error("Unknown route");
  return readFileSync(resolve(source, id + ".html"), "utf8");
}
const review = process.env.NEXT_PUBLIC_REVIEW === "yes";
export function meta(id: string) {
  const html = read(id);
  const title = String(
    parse(html.match(/<title>(.*?)<\/title>/)?.[1] || "Vetella"),
  );
  const description =
    html
      .match(/<meta name="description" content="([^"]+)"/)?.[1]
      ?.replaceAll("&amp;", "&") ||
    "Explore AI data services, training and contributor opportunities with Vetella.";
  const canonical = "https://vetelladata.com/" + (id === "index" ? "" : id);
  return {
    title,
    description,
    alternates: { canonical },
    robots: {
      index: !(
        review ||
        html.includes('name="robots"') ||
        [
          "404",
          "certificate",
          "partnerships/ict",
          "course-studio",
          "contributor-portal",
        ].includes(id)
      ),
    },
    ...(html.includes('rel="manifest"')
      ? { manifest: "/workspace-manifest.json" }
      : {}),
    icons: {
      icon: "/assets/workspace-192.png",
      apple: "/assets/workspace-192.png",
    },
    openGraph: {
      title,
      description,
      url: canonical,
      images: ["https://vetelladata.com/assets/workspace-512.png"],
    },
    twitter: {
      card: "summary" as const,
      title,
      description,
      images: ["https://vetelladata.com/assets/workspace-512.png"],
    },
  };
}
const icons = [
  Camera,
  AudioLines,
  ScanLine,
  FileText,
  Languages,
  Mic,
  ChartNoAxesCombined,
  CheckCheck,
  Blocks,
  Clapperboard,
];
function Footer() {
  return (
    <footer className="vd-footer">
      <div className="wrap">
        <div>
          <a className="logo" href="/">
            <img
              alt="Vetella"
              src="/assets/vetella-logo.svg"
              width="144"
              height="56"
            />
          </a>
          <p>
            Vetella Technologies Co. Ltd
            <br />
            Kampala, Uganda
          </p>
          <a href="mailto:info@vetella.tech">info@vetella.tech</a>
        </div>
        {Object.entries({
          Company: [
            ["About", "about"],
            ["Our work", "work"],
            ["Services", "services"],
            ["Quality", "quality"],
            ["Africa’s Data", "africas-data"],
          ],
          Community: [
            ["Courses", "academy"],
            ["Contributors", "contributors"],
            ["Collaborate", "collaborate"],
            ["Workspace", "workspace"],
            ["Install app", "install"],
          ],
          Support: [
            ["Contact", "contact"],
            ["Working with Vetella", "working-with-us"],
            ["Workspace data notice", "privacy"],
            ["Verify a certificate", "certificate"],
          ],
        }).map(([label, items]) => (
          <div key={label}>
            <strong>{label}</strong>
            {items.map(([name, path]) => (
              <a key={path} href={"/" + path}>
                {name}
              </a>
            ))}
          </div>
        ))}
      </div>
    </footer>
  );
}
export function Site({ id }: { id: string }) {
  const html = read(id);
  const scripts = Array.from(
    html.matchAll(/<script type="module" src="([^"]+)"/g),
    (m) => m[1],
  );
  const styles = Array.from(
    html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g),
    (m) => m[1],
  );
  const workspace = id === "contributor-portal";
  const body = html.split(/<body[^>]*>/)[1].split("</body>")[0];
  const options: HTMLReactParserOptions = {
    replace(node) {
      if (!(node instanceof Element)) return;
      const cls = node.attribs.class || "";
      if (
        node.name === "script" ||
        cls === "skip" ||
        node.name === "header" ||
        node.name === "footer"
      )
        return <></>;
      if (cls === "home-hero")
        return (
          <section className="vd-hero">
            <div className="wrap vd-duo">
              <div>
                <p className="vd-kicker">Vetella AI Data Services</p>
                <h1>
                  AI training data and <em>human evaluation</em>
                </h1>
                <p>
                  We collect and label speech, images, video and text, then help
                  your team evaluate how well your models perform across
                  languages and markets.
                </p>
                <div className="actions">
                  <a href="/contact" className="button primary">
                    Discuss a project <ArrowUpRight size={18} />
                  </a>
                  <a className="button outline" href="/services">
                    Explore services
                  </a>
                </div>
              </div>
              <Example />
            </div>
          </section>
        );
      if (node.name === "article" && node.attribs["data-category"]) {
        const path = (
          node.children.find(
            (n) => n instanceof Element && n.name === "a",
          ) as Element
        )?.attribs.href;
        const i = [
          "data-collection",
          "speech",
          "annotation",
          "document-data",
          "language-qa",
          "voice-production",
          "ai-evaluation",
          "dataset-validation",
          "ai-prototyping",
          "creative-media",
        ].indexOf(path?.split("/").pop() || "");
        const Icon = icons[i] || Blocks;
        return (
          <article
            className="vd-service"
            data-category={node.attribs["data-category"]}
          >
            <Icon size={25} aria-hidden />
            {domToReact(node.children as DOMNode[], options)}
          </article>
        );
      }
      if (node.attribs.id === "course-host")
        return (
          <div
            className="academy-root"
            id="course-host"
            data-course={node.attribs["data-course"]}
          >
            <p className="wrap section" role="status">
              Opening course…
            </p>
          </div>
        );
    },
  };
  return (
    <>
      {styles.map((s) => (
        <link key={s} rel="stylesheet" href={s} precedence="default" />
      ))}
      <link rel="stylesheet" href="/assets/public-ui.css" precedence="last" />
      {!workspace && (
        <>
          <a className="skip" href="#main">
            Skip to content
          </a>
          <Header id={id} />
        </>
      )}
      {review && <PreviewTools workspace={workspace} />}
      {parse(body.replace(/<main(?![^>]* id=)/, '<main id="main"'), options)}
      {!workspace && <Footer />}
      <Enhance
        scripts={scripts}
        workspace={workspace}
        redirect={id === "partnerships/ict"}
      />
    </>
  );
}
