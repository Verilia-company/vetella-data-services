import {WorkspaceHelp,Support} from "./workspace-help";
import {Partner} from "./partner";
import {invitations} from "../../public/assets/invitations.js";
import {InviteHero,Contribute} from "./invite-hero";
import {coursePreview} from '../../public/assets/course-preview.js';
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { TopicArt } from "./topic-art";
import parse, {
  attributesToProps,
  Element,
  domToReact,
  type DOMNode,
  type HTMLReactParserOptions,
} from "html-react-parser";
import {
  Building2,
  Users,
  MessageCircle,
  LifeBuoy,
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
  const card=id==="contributors"||id==="partner"||id==="academy"?invitations[id]:coursePreview(id);
  const socialImage=card ? {
    url:"https://vetelladata.com"+card.image,width:1200,height:1200,type:"image/jpeg",alt:card.alt
  } : "https://vetelladata.com/assets/workspace-512.png";
  const title = String(
    parse(html.match(/<title>(.*?)<\/title>/)?.[1] || "Vetella"),
  );
  const description = card?.description ||
    html
      .match(/<meta name="description" content="([^"]+)"/)?.[1]
      ?.replaceAll("&amp;", "&") ||
    "Explore AI data services, training and contributor opportunities with Vetella.";
  const canonical = "https://vetelladata.com/" + (id === "index" ? "" : id);
  return {
    title,
    description,
    alternates: id === "certificate" ? undefined : { canonical },
    robots: {
      index: !(
        review ||
        html.includes('name="robots"') ||
        ["404", "certificate", "partnerships/ict", "workspace/courses/editor"].includes(id)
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
      title:card?.headline||title,
      ...(card?{type:"website" as const,siteName:id==="contributors"||id==="partner"?"Vetella":"Vetella Academy"}:{}),
      description,
      url: id === "certificate" ? undefined : canonical,
      images: [socialImage],
    },
    twitter: {
      card: card?"summary_large_image" as const:"summary" as const,
      title:card?.headline||title,
      description,
      images: [socialImage],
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
            ["Partner", "partner"],
            ["Workspace", "workspace"],
            ["Install app", "install"],
          ],
          Support: [
            ["Workspace help", "help"],
            ["Get support", "support"],
            ["Contact", "contact"],
            ["Working with Vetella", "working-with-us"],
            ["Workspace data notice", "privacy"],
            ["Verify a certificate", "certificate"],
          ],
        }).map(([label, items]) => (
          <div key={label}>
            <strong>
              {label === "Company" ? (
                <Building2 size={17} aria-hidden />
              ) : label === "Community" ? (
                <Users size={17} aria-hidden />
              ) : (
                <LifeBuoy size={17} aria-hidden />
              )}
              {label}
            </strong>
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
  const html = read(id).replaceAll('href="/collaborate"', 'href="/partner"').replaceAll('>Collaborate</a>', '>Partner</a>');
  const scripts = Array.from(
    html.matchAll(/<script type="module" src="([^"]+)"/g),
    (m) => m[1],
  );
  if (!scripts.includes("/assets/theme.js")) scripts.unshift("/assets/theme.js");
  const styles = Array.from(
    html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g),
    (m) => m[1],
  );

  const body = html.split(/<body[^>]*>/)[1].split("</body>")[0];
  const options: HTMLReactParserOptions = {
    replace(node) {
      if (!(node instanceof Element)) return;
      const cls = node.attribs.class || "";
      if(node.name==="main"&&(id==="help"||id==="support"))
        return <main id="main" className="help-public"><h1>{id==="help"?"Workspace Help":"Support"}</h1>{id==="help"?<WorkspaceHelp/>:<Support/>}</main>;
      if(id==="partner" && node.name==="main") return <Partner/>;
      if(id==="contributors"&&node.name==="main") return <Contribute/>;
      if(id==="academy"&&cls==="page-hero") return <InviteHero academy/>;
      if (
        node.name === "script" ||
        cls === "skip" ||
        node.name === "header" ||
        node.name === "footer"
      )
        return <></>;
      if (
        node.name === "p" &&
        cls === "eyebrow" &&
        node.parent instanceof Element &&
        node.parent.parent instanceof Element &&
        node.parent.parent.attribs.class === "page-hero"
      ) {
        return (
          <p {...attributesToProps(node.attribs)} className="eyebrow vd-topic">
            <TopicArt topic={id} size={44} />
            {domToReact(node.children as DOMNode[], options)}
          </p>
        );
      }
      if (node.name === "article" && node.attribs["data-course-card"])
        return (
          <article {...attributesToProps(node.attribs)}>
            <TopicArt topic={node.attribs["data-course-card"]} size={56} />
            {domToReact(node.children as DOMNode[], options)}
          </article>
        );
      if (
        node.name === "a" &&
        cls.split(" ").includes("button") &&
        node.children.length === 1 &&
        node.children[0]?.type === "text" &&
        node.attribs.href?.startsWith("/") &&
        !node.attribs.id
      ) {
        return (
          <a {...attributesToProps(node.attribs)}>
            {node.children[0].data}
            <ArrowUpRight size={17} aria-hidden />
          </a>
        );
      }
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
                <div className="vd-community-links">
                  <a href="/contributors"><Users size={18} aria-hidden/>Become a contributor</a>
                  <a href="/workspace/community"><MessageCircle size={18} aria-hidden/>Community chat</a>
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
      {(id==="index"||id==="contributors"||id.startsWith("services")||id.startsWith("academy")) && <link rel="stylesheet" href="/assets/promotions.css" precedence="last" />}
      {styles.map((s) => (
        <link key={s} rel="stylesheet" href={s} precedence="default" />
      ))}
      <link rel="stylesheet" href="/assets/public-ui.css" precedence="last" />
      <link rel="stylesheet" href="/assets/invitation.css" precedence="last" />
      {
        <>
          <a className="skip" href="#main">
            Skip to content
          </a>
          <Header id={id} />
        </>
      }
      {review && <PreviewTools />}
      {parse(body.replace(/<main(?![^>]* id=)/, '<main id="main"'), options)}
      <Footer />
      <Enhance scripts={scripts} redirect={id === "partnerships/ict"} />
    </>
  );
}
