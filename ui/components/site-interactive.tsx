"use client";
import { useEffect, useRef, useState } from "react";
import {
  Menu,
  Users,
  MessageCircle,
  BriefcaseBusiness,
  BookOpen,
  Globe2,
  Building2,
  Handshake,
  Mail,
  X,
  Moon,
  ChevronDown,
  AudioLines,
  Languages,
  ClipboardCheck,
  LayoutGrid,
} from "lucide-react";
const services = [
  ["All services", ""],
  ["Video & image collection", "data-collection"],
  ["Multimodal annotation", "annotation"],
  ["Documents & OCR", "document-data"],
  ["Speech collection", "speech"],
  ["Transcription & language QA", "language-qa"],
  ["Voice production", "voice-production"],
  ["AI evaluation", "ai-evaluation"],
  ["Dataset quality", "dataset-validation"],
  ["Prototype evaluation", "ai-prototyping"],
  ["Media preparation", "creative-media"],
];
const links = [
  ["Our work", "work", BriefcaseBusiness],
  ["Courses", "academy", BookOpen],
  ["Contributors", "contributors", Users],
  ["Community", "workspace/community", MessageCircle],
  ["Africa’s Data", "africas-data", Globe2],
  ["About", "about", Building2],
  ["Collaborate", "collaborate", Handshake],
  ["Contact", "contact", Mail],
] as const;
export function Header({ id }: { id: string }) {
  const [open, set] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const categories = useRef<HTMLDetailsElement>(null);
  const header = useRef<HTMLElement>(null);
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape" && categories.current?.open) {
        categories.current.open = false;
        categories.current.querySelector("summary")?.focus();
        return;
      }
      if (e.key === "Escape" && open) {
        set(false);
        trigger.current?.focus();
      }
    };
    const outside = (e: Event) => {
      if (!header.current?.contains(e.target as Node)) set(false);
      if (categories.current && !categories.current.contains(e.target as Node))
        categories.current.open = false;
    };
    document.addEventListener("keydown", close);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);
  return (
    <header className="vd-head" ref={header}>
      <div className="wrap vd-bar">
        <a className="logo" href="/" aria-label="Vetella home">
          <img
            src="/assets/vetella-logo.webp"
            alt="Vetella"
            width="130"
            height="51"
          />
        </a>
        <button
          ref={trigger}
          className="vd-icon vd-toggle"
          aria-expanded={open}
          aria-controls="vd-links"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => set(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
        <nav id="vd-links" aria-label="Main" data-open={open}>
          <details ref={categories} className="vd-services">
            <summary>
              Services <ChevronDown size={15} />
            </summary>
            <div>
              {services.map(([label, path]) => (
                <a key={label} href={path ? "/services/" + path : "/services"}>
                  {label}
                </a>
              ))}
            </div>
          </details>
          {links.map(([label, key, Icon]) => {
            return (
              <a
                key={key}
                aria-current={id.split("/")[0] === key ? "page" : undefined}
                href={"/" + key}
              >
                <Icon size={18} aria-hidden className="vd-nav-symbol" />
                {label}
              </a>
            );
          })}
        </nav>
        <button
          className="vd-icon"
          data-theme-toggle=""
          aria-label="Switch theme"
        >
          <Moon size={19} />
        </button>
        <a className="vd-work" href={"/workspace"}>
          <LayoutGrid size={16} /> Workspace
        </a>
      </div>
    </header>
  );
}
const stages = [
  {
    name: "Collect",
    icon: AudioLines,
    caption: "Speech sample",
    text: "“The next train arrives at nine.”",
    detail: "Listen for clear speech and background noise.",
  },
  {
    name: "Label",
    icon: Languages,
    caption: "Transcript",
    text: "The next train arrives at nine.",
    detail: "Mark the speaker and align each spoken phrase.",
  },
  {
    name: "Review",
    icon: ClipboardCheck,
    caption: "Quality check",
    text: "Transcript matches the recording",
    detail: "Check the wording and timing before delivery.",
  },
];
export function Example() {
  const [step, select] = useState(0);
  const stage = stages[step];
  return (
    <div className="vd-lab">
      <div className="vd-row">
        <span>Speech dataset</span>
        <small>Example</small>
      </div>
      <svg className="vd-wave" viewBox="0 0 400 115" aria-hidden>
        {Array.from({ length: 100 }, (_, i) => {
          const amp =
            3 +
            Math.abs(
              Math.sin(i * 2.44) * Math.sin(i * 0.134) * Math.cos(i * 0.076),
            ) *
              48;
          return (
            <path
              key={i}
              d={"M" + (i * 4 + 2) + " " + (56 - amp) + "v" + amp * 2}
              stroke={i < 33 * (step + 1) + 1 ? "#cefa70" : "#7395ef"}
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          );
        })}
      </svg>
      <div aria-live="polite" className="vd-copy">
        <small>{stage.caption}</small>
        <strong>{stage.text}</strong>
        <span>{stage.detail}</span>
      </div>
      <div className="vd-row">
        {stages.map(({ name, icon: Icon }, i) => (
          <button
            key={name}
            onClick={() => select(i)}
            aria-pressed={i === step}
          >
            <Icon size={16} />
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}
export function PreviewTools() {
  return (
    <aside className="vd-preview">
      <span>Preview · Sample data</span>
      <a href="/">Website</a>
      <a href="/workspace?previewRole=contributor">Contributor</a>
      <a href="/workspace?previewRole=admin">Admin</a>
      <a href="/workspace?previewRole=client">Client</a>
    </aside>
  );
}
export function Enhance({
  scripts,
  redirect,
}: {
  scripts: string[];
  redirect: boolean;
}) {
  const [error, fail] = useState(false);
  useEffect(() => {
    if (redirect) {
      location.replace("/africas-data");
      return;
    }

    async function boot() {

      await Promise.all(
        scripts.map((url) => import(/* webpackIgnore: true */ url)),
      );
    }
    boot().catch(() => fail(true));
  }, [scripts, redirect]);
  return error ? (
    <div role="alert">
      Some controls could not load.{" "}
      <button onClick={() => location.reload()}>Retry</button>
    </div>
  ) : null;
}
