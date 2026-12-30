"use client";
import {ProjectEditor,type Journey,type EditableProject,ExternalProject,type External} from "../../components/external-project";
import {GuideChat,type Guide} from "../../components/guide-chat";
import {PriceReport,type LoadPrices} from "../../components/price-report";
import {Pipeline,type PipelineModel} from "../../components/pipeline";
import {Tracks,type TracksModel} from "../../components/tracks";
import {TaskAgent,type AgentApi} from "../../components/task-agent";
import {Bot,CalendarClock,Compass} from "lucide-react";
import {WorkspaceHelp,Support} from "../../components/workspace-help";
import {ShareInvite} from "../../components/share-invite";
import {WorkspaceSwitch,StaffProfile,type StaffControls} from "../../components/staff-profile";
import {LearningWallet,type WalletView} from "../../components/learning-wallet";
import {ChartColumn} from "lucide-react";
import {Preference,type Load} from "../../components/activity";
import { TopicArt } from "../../components/topic-art";
import {
  Plus,
  SlidersHorizontal,
  CircleHelp,
  LifeBuoy,
  ListVideo,
  Copy,
  Save,
  Send,
  Settings2,
  BookMarked,
  FileText,
  CircleCheck,
  ExternalLink,
  ImagePlus,
  Archive,
  CloudUpload,
} from "lucide-react";
import dynamic from "next/dynamic";
const Learners=dynamic(()=>import("../../components/learners"),{ssr:false});
const Analytics=dynamic(()=>import("../../components/activity"),{ssr:false});
const TaskBuilder = dynamic(() => import("../../components/task-builder"), {
  ssr: false,
  loading: () => <p className="p-5">Opening task editor…</p>,
});
import { readDraft, writeDraft } from "../../../public/assets/tab-drafts.js";
import { useEffect, useState, useRef } from "react";
import {
  Sun,
  Moon,
  Pencil,
  Download,
  Share2,
  UserPlus,
  Link2,
  Coins,
  Folder,
  Mail,
  Ticket,
  ShoppingBag,
  ArrowLeft,
  LayoutGrid,
  type LucideIcon,
  MessageCircle,
  LogOut,
  ArrowUpRight,
  Award,
  Bell,
  BookOpen,
  BriefcaseBusiness,
  CheckCheck,
  ChevronRight,
  Clock3,
  Ellipsis,
  Eye,
  EyeOff,
  GraduationCap,
  House,
  Images,
  Layers,
  Mic,
  Search,
  UserRound,
  Users,
  Wallet,
  Video,
  ClipboardCheck,
  RefreshCw,
  X,
} from "lucide-react";
import { Button } from "../../components/button";

import { flushSync } from "react-dom";
import {
  TaskDetail,
  TaskChoices,
  Profile,
  type Detail,
} from "../../components/workspace-forms";
import parse, {
  Element,
  attributesToProps,
  domToReact,
  type DOMNode,
  type HTMLReactParserOptions,
} from "html-react-parser";

const compactActions: Record<string, LucideIcon> = {
  edit: Pencil,
  "download-certificate": Download,
  "share-certificate": Share2,
  credential: Download,
  "export-orders": Download,
};
const resources: Record<string, [LucideIcon, string]> = {
  videos: [Video, "Videos"],
  playlists: [ListVideo, "Playlists"],
  readings: [BookOpen, "Readings"],
  assessments: [ClipboardCheck, "Tests"],
  questions: [CircleHelp, "Questions"],
};
const verbs: [RegExp, LucideIcon][] = [
  [/^create|^add|^new /i, Plus],
  [/^edit/i, Pencil],
  [/^save|^update/i, Save],
  [/^duplicate|^copy/i, Copy],
  [/^refresh/i, RefreshCw],
  [/^mark|^approve|^complete/i, CheckCheck],
  [/^export|^download/i, Download],
  [/^publish/i, CloudUpload],
  [/^unpublish/i, Archive],
  [/^invite/i, UserPlus],
  [/^share/i, Share2],
  [/^send|^submit/i, Send],
  [/^review/i, ClipboardCheck],
  [/^record|^payment|^pricing/i, Wallet],
  [/^cancel|^close/i, X],
  [/^open|^view/i, ArrowUpRight],
  [/^manage|^settings/i, Settings2],
  [/^start|^continue/i, ChevronRight],
  [/^sign out/i, LogOut],
  [/^chat|chat$/i, MessageCircle],
  [/^apply/i, FileText],
  [/^app icon/i, ImagePlus],
];
function panel(html: string, section: string) {
  const options: HTMLReactParserOptions = {
    replace(node) {
      if (!(node instanceof Element)) return;
      const attr = node.attribs,
        cls = attr.class || "";
      const nested = () => domToReact(node.children as DOMNode[], options);
      const props = attributesToProps(attr, node.name);
      if (attr["data-symbol"])
        return attr["data-symbol"] === "search" ? (
          <Search size={18} aria-hidden />
        ) : (
          <SlidersHorizontal size={16} aria-hidden />
        );
      if (attr["data-art"]) return <TopicArt topic={attr["data-art"]} />;
      if (attr["data-resource"]) {
        const [Icon, label] = resources[attr["data-resource"]];
        return (
          <span title={label === "Tests" ? "Assessments" : label}>
            <b>
              <Icon aria-hidden size={16} />
              {nested()}
            </b>
            <small>{label}</small>
          </span>
        );
      }
      if (cls === "work-metric") {
        const name = attr.href.split("/").pop() || section;
        return (
          <a {...props}>
            <TopicArt topic={name} icon={icons[name]} size={39} />
            {nested()}
            <ArrowUpRight size={17} aria-hidden />
          </a>
        );
      }
      if (
        node.name === "div" &&
        node.parent instanceof Element &&
        node.parent.attribs.class === "summary-strip"
      )
        return (
          <div {...props}>
            <TopicArt topic={section} icon={Wallet} size={38} />
            {nested()}
          </div>
        );
      if (node.name === "dt" && node.children[0]?.type === "text") {
        const title = node.children[0].data;
        const MoneyIcon = /referral/i.test(title)
          ? Users
          : /billable/i.test(title)
            ? Coins
            : /payout/i.test(title)
              ? Clock3
              : /contributor/i.test(title)
                ? UserRound
                : Wallet;
        return (
          <dt {...props}>
            <MoneyIcon aria-hidden size={17} />
            {nested()}
          </dt>
        );
      }
      if (node.name === "h2" && node.children[0]?.type === "text") {
        const title = node.children[0].data;
        const Heading = /attention/i.test(title)
          ? Bell
          : /course/i.test(title)
            ? GraduationCap
            : /invite/i.test(title)
              ? UserPlus
              : icons[section] || Layers;
        return (
          <h2 {...props}>
            <Heading size={19} aria-hidden />
            {nested()}
          </h2>
        );
      }
      if (cls === "work-empty")
        return (
          <div {...props}>
            <TopicArt topic={section} icon={icons[section]} size={76} />
            {nested()}
          </div>
        );
      if (
        cls === "row-top" &&
        node.children[0] instanceof Element &&
        node.children[0].name === "div"
      ) {
        const first = node.children[0].children[0];
        const subject =
          first instanceof Element && first.children[0]?.type === "text"
            ? first.children[0].data
            : "";
        return (
          <div {...props} className="row-top visual-row">
            <TopicArt
              size={42}
              topic={section === "tasks" ? subject : section}
              icon={section === "tasks" ? undefined : icons[section]}
            />
            {nested()}
          </div>
        );
      }
      if (node.name === "span" && cls === "state-tag")
        return (
          <span {...props}>
            {attr["data-tone"] === "good" ? (
              <CircleCheck size={13} aria-hidden />
            ) : (
              <Clock3 size={13} aria-hidden />
            )}
            {nested()}
          </span>
        );
      if (!["a", "button", "summary"].includes(node.name)) return;
      const text = node.children[0];
      if (node.children.length !== 1 || text?.type !== "text") return;
      const label = text.data.trim(),
        action = attr["data-action"]?.split(":")[0];
      const Compact =
        compactActions[action] ||
        (action === "export-catalogue" ? Download : undefined);
      if (Compact)
        return (
          <button
            {...props}
            className="button compact-action"
            aria-label={label}
            title={label}
          >
            <Compact size={19} aria-hidden />
          </button>
        );
      const Icon = verbs.find(([re]) => re.test(label))?.[1];
      if (node.name === "summary") {
        const Summary = Icon || FileText;
        return (
          <summary {...props}>
            <Summary aria-hidden size={17} />
            {text.data}
          </summary>
        );
      }
      if (
        !cls.includes("button") &&
        !("data-inbox-refresh" in attr) &&
        !("data-inbox-mark" in attr)
      )
        return;
      if (node.name === "a") {
        const LinkIcon =
          label === "View catalogue"
            ? BookMarked
            : label === "View course"
              ? Eye
              : Icon || ExternalLink;
        return (
          <a {...props}>
            <LinkIcon size={17} aria-hidden />
            {label === "View catalogue"
              ? "Catalogue"
              : label === "Edit curriculum"
                ? "Edit course"
                : label}
          </a>
        );
      }
      if (Icon)
        return (
          <button {...props}>
            <Icon aria-hidden size={17} />
            {text.data}
          </button>
        );
    },
  };
  return parse(html, options);
}

function ThemeSwitch() {
  const [dark, setDark] = useState(false);
  useEffect(
    () => setDark(document.documentElement.dataset.theme === "dark"),
    [],
  );
  const label = dark ? "Switch to light theme" : "Switch to dark theme";
  return (
    <button
      type="button"
      className="grid size-11 shrink-0 place-items-center rounded-full bg-panel"
      aria-label={label}
      title={label}
      onClick={() => {
        const next = dark ? "light" : "dark";
        document.documentElement.dataset.theme = next;
        try {
          localStorage.setItem("vetella-theme", next);
        } catch {}
        setDark(!dark);
      }}
    >
      {dark ? <Sun size={20} /> : <Moon size={20} />}
    </button>
  );
}

type Job = {
  active:boolean;
  refer:boolean;
  chat: boolean;
  id: string;
  title: string;
  skill: string;
  status: string;
  group: string;
  reward: string;
  due?: string;
  window?: string;
  limit: number;
  count: number;
};
import { Chats, type ChatApi } from "../../components/chats";
type Data = {
  operationsMount?:(node:HTMLDivElement|null)=>void|(()=>void);
  opsOwner?:boolean;
  opsTeam?:boolean;
  opsInbox?:boolean;
  opsInvites?:boolean;
  guestProject?:{brief:null|{title:string;description:string;details:string;unavailable:string};join:string};
  resumeProjects?:(Journey&{title:string;id:string})[];
  external?:External;
  guide?:Guide;
  staff?: StaffControls;
  learningWallet?:WalletView;
  pipeline?: PipelineModel;
  tracks?: TracksModel;
  trackPrompt?: boolean;
  agent?:AgentApi;
  prices?:LoadPrices;
  operationsApi?:(action:string,input?:object)=>Promise<any>;
  learningReport?:(request?:{email:string;id:string})=>Promise<any>;
  analytics?:Load;
  tracking?:{enabled:boolean;save:(value:boolean)=>Promise<unknown>};
  support?:(form:HTMLFormElement|null)=>void;
  chatApi?: ChatApi;
  initialRooms?: import("../../components/chats").Room[];
  pinned?: Record<string, import("../../components/chats").Pinned[]>;
  version: number;
  title: string;
  role: "contributor" | "admin" | "client";
  tab: string;
  tabs: Record<string, string>;
  promotion?: (node: HTMLDivElement | null) => void | (()=>void);
  content: string;
  builder?: {close:()=>void;save:(input:object)=>Promise<void>};
  projectEditor?: EditableProject;
  email: string;
  message: string;
  record?: string;
  detail?: Detail;
  person?: Record<string, string>;
  step?: string;
  saveSection?: import("../../components/contributor-profile").Save;
  progress?: { missing?: string[]; percent: number; next?: { id: string; title: string } };
  name: string;
  unread: number;
  balances: string[];
  pending: number;
  jobs: Job[];
  learning: { title: string; done: number; max: number; url: string }[];
};
const icons: Record<string, LucideIcon> = {
  opportunities:CalendarClock,
  tracks:Compass,
  agent:Bot,
  help:CircleHelp,
  support:LifeBuoy,
  pricing:ChartColumn,
  deliveries:ChartColumn,
  permissions:UserPlus,
  learners:ChartColumn,
  analytics:ChartColumn,
  overview: House,
  tasks: BriefcaseBusiness,
  learning: GraduationCap,
  community: MessageCircle,
  more: Ellipsis,
  submissions: ClipboardCheck,
  earnings: Wallet,
  referrals: Users,
  certificates: Award,
  assessments: CheckCheck,
  purchases: ShoppingBag,
  notifications: Bell,
  profile: UserRound,
  projects: Folder,
  reviews: ClipboardCheck,
  courses: BookOpen,
  users: Users,
  orders: ShoppingBag,
  discounts: Ticket,
  payouts: Wallet,
  enquiries: Mail,
};
const primary = {
  contributor: ["overview", "tasks", "learning"],
  client: ["overview", "projects", "profile"],
  admin: ["overview", "tasks", "reviews"],
};
const path = (key: string) =>
  key === "overview" ? "/workspace" : "/workspace/" + key;
const surface = "rounded-2xl bg-panel border border-white/8";
const groupNames = ["All", "Active", "Discover", "History"];
const taskUrl = (job: Job) =>
  "/workspace/tasks?item=" + encodeURIComponent(job.id);

function JobCard({ job: j }: { job: Job }) {
  const Icon = /video/i.test(j.skill)
    ? Video
    : /speech|audio/i.test(j.skill)
      ? Mic
      : /image/i.test(j.skill)
        ? Images
        : Layers;
  return (
    <article className={surface + " min-w-0 p-4"}>
    <a href={taskUrl(j)} className="block">
      <div className="flex items-center gap-3">
        <TopicArt topic={j.skill} icon={Icon} size={48} />
        <div className="min-w-0 flex-1">
          <p className="text-xs text-soft">{j.skill}</p>
          <h3 className="mt-1 font-semibold leading-tight">{j.title}</h3>
        </div>
        <ChevronRight className="shrink-0 text-soft" size={18} />
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span
          className={
            "rounded-lg px-2 py-1 font-medium " +
            (j.status === "Revision requested"
              ? "bg-orange-300/10 text-orange-200"
              : "bg-white/7 text-blue-100")
          }
        >
          {j.status}
        </span>
        <span className="text-soft">
          <b className="text-sm text-lime">{j.reward}</b>
          {j.reward !== "Unpaid" && " / approval"}
        </span>
      </div>
      {(j.due || j.limit > 1 || j.window) && (
        <p className="mt-3 border-t border-white/10 pt-3 text-xs text-soft">
          {[
            j.limit > 1 && j.count + " of " + j.limit + " submitted",
            j.due && "Target " + j.due,
            j.window,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
    </a>
    {j.refer && <div className="mt-4"><TaskChoices key={j.id} id={j.id} active={j.active} paid={j.reward!=="Unpaid"} href={taskUrl(j)}/></div>}
    </article>
  );
}

export default function Workspace() {
  const [data, setData] = useState<Data>();
  const [error, setError] = useState(false);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const url =
      document.querySelector<HTMLScriptElement>("#workspace-boot")?.src ||
      "/assets/workspace-entry.js";
    import(/* webpackIgnore: true */ url)
      .then((mod) =>
        mod.openWorkspace((model: Data) => flushSync(() => setData(model))),
      )
      .catch(() => setError(true));
  }, []);
  if(data?.operationsMount)return <div id="contributor-app"><div ref={data.operationsMount}/></div>;
  if(data?.guestProject){
    const {brief,join}=data.guestProject;
    return <main id="contributor-app" className="workspace-content mx-auto grid w-full max-w-2xl gap-5 px-4 py-6 leading-relaxed [overflow-wrap:anywhere]">
      <div className="flex items-center gap-2 font-bold"><img src="/assets/workspace-192.png" width="34" height="34" alt=""/>Vetella AI Data Services</div>
      {brief?<>
        <header className="external-project-hero rounded-3xl bg-linear-to-br from-[#2055cd] to-[#102452] p-5 text-white">
          <small className="font-bold tracking-wide">IMAGE COLLECTION · 18+</small>
          <h1 className="my-2 text-2xl font-bold text-white">{brief.title}</h1>
          <p>{brief.description}</p>
          <p className="project-reward mt-4 font-bold">$4 USD per approved full set</p>
          <p>One set per person · Until 28 February 2027, subject to availability</p>
          <div className="mt-4 rounded-xl bg-[#cdf36b] p-3 text-sm leading-relaxed" style={{color:"#102142"}}><strong className="block">Vendor code required for payment</strong>Enter Vetella’s vendor code in Train Plex before submitting. Without it, your work won’t be linked to Vetella and we can’t pay you. Review the guidelines in Resources to unlock the code. The video is optional.</div>
        </header>
        <article className="rounded-2xl bg-panel p-5">
          <h2 className="mb-3 font-bold">Project details</h2>
          <p className="whitespace-pre-line">{brief.details}</p>
        </article>
        {brief.unavailable?<p role="status">{brief.unavailable}</p>:<div className="sticky bottom-0 grid gap-2 rounded-2xl bg-panel p-3 shadow-lg">
          <a className="button flex min-h-12 items-center justify-center rounded-xl bg-[#cdf36b] font-bold text-[#102142]" href={join}>Start project →</a>
          <p className="text-center">Use Google or email to join or sign in. Review the documents before deciding.</p>
        </div>}
      </>:<h1>This project is no longer available.</h1>}
      <a href="/support">Get help</a>
    </main>;
  }
  return (
    <div id="contributor-app">
      {data ? (
        <Dashboard data={data} />
      ) : (
        <div className="mx-auto max-w-xl space-y-5 p-6" role="status">
          {error ? (
            <>
              <TopicArt topic="workspace" size={68} />
              <h1>We couldn’t open your workspace.</h1>
              <Button onClick={() => location.reload()} className="h-11">
                <RefreshCw />
                Try again
              </Button>{" "}
              <a href="/auth">Sign in</a>{" "}
              <a href="/support">Get support</a>
            </>
          ) : (
            <>
              <span className="sr-only">Opening your workspace…</span>
              <div className="flex items-center gap-3">
                <img
                  src="/assets/workspace-192.png"
                  alt=""
                  width="40"
                  height="40"
                  className="rounded-xl"
                />
                <p className="text-lg font-bold">Vetella Workspace</p>
              </div>
              {[40, 24, 24].map((h, i) => (
                <div
                  key={i}
                  style={{ height: h * 4 }}
                  className="rounded-2xl bg-panel motion-safe:animate-pulse"
                />
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
function Dashboard({ data }: { data: Data }) {
  const [group, setGroup] = useState<string>(()=>readDraft(["task-filter",data.email])?.group||"All");
  const [query, setQuery] = useState<string>(()=>readDraft(["task-filter",data.email])?.query||"");
  useEffect(()=>{writeDraft(["task-filter",data.email],{query,group});},[data.email,query,group]);
  const [hidden, setHidden] = useState(false);
  const { role, detail, person, tab: section, tabs } = data;
  const tab =
    role === "contributor"
      ? (
          {
            overview: "Home",
            tasks: detail ? "Detail" : "Tasks",
            learning: "Learn",
          } as Record<string, string>
        )[section]
      : "";
  const main =
    role === "client" ? primary[role] : [...primary[role], "community"];
  const selected = main.includes(section) ? section : "more";
  const navLabels: Record<string, string> = {
    overview: "Home",
    learning: "Learn",
    more: "More",
    profile: "Profile",
  };
  const navigation = (
    <nav
      aria-label="Workspace"
      className={
        (main.length === 4 ? "grid-cols-5 " : "grid-cols-4 ") +
        "fixed inset-x-0 bottom-0 z-10 mx-auto grid max-w-4xl border-t border-white/10 workspace-nav px-2 pt-2 pb-[calc(.5rem+env(safe-area-inset-bottom))] backdrop-blur-xl sm:rounded-t-3xl"
      }
    >
      {[...main, "more"].map((key) => {
        const Icon = icons[key];
        const title = navLabels[key] || tabs[key];
        return (
          <a
            href={path(key)}
            key={title}
            aria-current={selected === key ? "page" : undefined}
            className={
              "flex flex-col items-center gap-1 rounded-2xl py-2 text-xs font-semibold " +
              (selected === key ? "bg-blue-400/15 text-lime" : "text-soft")
            }
          >
            <Icon size={22} />
            {title}
          </a>
        );
      })}
    </nav>
  );
  if (data.builder && data.projectEditor) return <ProjectEditor key={data.projectEditor.id} project={data.projectEditor} actions={data.builder}/>;
  if (data.builder) return <TaskBuilder model={data.builder} />;
  if (section === "community" && data.chatApi)
    return (
      <Chats
        email={data.email}
        promotion={data.promotion}
        initialRooms={data.initialRooms || []}
        api={data.chatApi}
        item={data.record}
        admin={role === "admin"}
        navigation={navigation}
        pinned={data.pinned}
      />
    );
  const PageIcon = icons[section] || LayoutGrid;
  const selectedJob = data.jobs.find((j) => j.id === detail?.id);
  const { jobs, name, unread, learning, pending, balances } = data;
  const active = jobs.filter((j) => j.group === "Active");
  const revision = active.find((j) => j.status === "Revision requested");
  const focus =
    revision || active.find((j) => !j.window && j.status !== "Submitted");
  const course = learning.find((c) => c.done < c.max);
  const shown = jobs.filter(
    (j) =>
      (group === "All" || group === j.group) &&
      [j.title, j.skill, j.status]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const featured =
    focus || jobs.find((j) => j.group === "Discover" && !j.window);
  return (
    <div className="mx-auto max-w-4xl px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:px-8">
      {process.env.NEXT_PUBLIC_REVIEW === "yes" && (
        <div className="flex flex-wrap gap-4 py-2 text-xs text-lime">
          <span>Preview · Sample data</span>
          {["admin", "contributor", "client"].map((r) => (
            <a key={r} href={"/workspace?previewRole=" + r}>
              {r}
            </a>
          ))}
        </div>
      )}
      <header className="flex items-center justify-between gap-2 py-5">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-soft">
            <PageIcon size={15} aria-hidden className="text-lime" />
            {role === "admin"
              ? "Vetella Operations"
              : role === "client"
                ? "Vetella Client"
                : "Vetella Workspace"}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight workspace-title">
            {detail || (role==="admin" && section==="tasks" && data.record) ? (
              <a className="flex items-center gap-2" href="/workspace/tasks">
                <ArrowLeft size={20} />
                Tasks
              </a>
            ) : (
              data.title
            )}
          </h1>
        </div>
        <div className="flex gap-2">
          {section === "more" ? (
            <button
              type="button"
              aria-label="Close More"
              title="Close More"
              data-close-more=""
              className="grid size-11 place-items-center rounded-full bg-panel"
            >
              <X size={23} />
            </button>
          ) : (
            <ThemeSwitch />
          )}
          {section !== "more" && (
            <>
              {" "}
              <a
                href={path("notifications")}
                aria-label={"Notifications, " + unread + " unread"}
                className="relative grid size-11 place-items-center rounded-full bg-panel"
              >
                <Bell size={21} />
                {
                  <span
                    data-inbox-badge=""
                    hidden={!unread}
                    className="absolute -right-1 -top-1 rounded-full bg-lime px-1.5 text-xs font-bold text-panel"
                  >
                    {unread > 99 ? "99+" : unread}
                  </span>
                }
              </a>
              <a
                href={path("profile")}
                aria-label="My profile"
                className="grid size-11 place-items-center rounded-full bg-[#364e80] text-white font-bold"
              >
                {data.staff?.photo ? <img src={data.staff.photo} alt="" className="size-11 rounded-full object-cover"/> : name
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((n) => n[0])
                  .join("")
                  .toUpperCase()}
              </a>
            </>
          )}
        </div>
      </header>
      <main key={data.version}>
        {(section==="overview"||section==="more"||section==="permissions")&&<>
          {(data.opsOwner||data.opsTeam)&&<a href="/workspace/operations" className="mb-4 flex min-h-14 items-center gap-3 rounded-2xl bg-panel p-4 font-bold"><BriefcaseBusiness/>Project operations <span className="text-sm font-normal">{data.opsOwner?"CEO · Super admin":"My team"}</span><ChevronRight className="ml-auto"/></a>}
          {data.opsInvites&&<a href="/workspace/operations?invite=1" className="mb-4 flex items-center gap-3 rounded-2xl bg-linear-to-r from-[#14328a] to-[#235ce2] p-4 text-white"><UserPlus className="shrink-0 text-[#cdf36b]"/><span className="flex-1 font-bold">You’re invited to a project team<small className="block font-normal">Review the role and accept or decline it.</small></span><ChevronRight/></a>}
          {role==="admin"&&<a href="/workspace/voices" className="mb-4 flex min-h-14 items-center gap-3 rounded-2xl bg-panel p-4 font-bold"><Mic/>Voice talent <span className="text-sm font-normal">Native speakers and their recordings</span><ChevronRight className="ml-auto"/></a>}
          {data.opsInbox&&<a href="/workspace/operations?inbox=1" className="mb-4 flex min-h-12 items-center gap-3 rounded-2xl bg-panel p-4 font-bold"><MessageCircle/>Private project messages<ChevronRight className="ml-auto"/></a>}
        </>}
        {data.guide&&(section==="tracks"||section==="overview")&&<GuideChat guide={data.guide} email={data.email} name={data.name}/>}

        <p
          className="workspace-status mb-4 text-lime empty:hidden"
          role="status"
          tabIndex={-1}
        >
          {data.message}
        </p>
        {data.resumeProjects?.map(j=><a key={j.id} className="mb-4 grid gap-2 rounded-3xl bg-linear-to-br from-[#2055cd] to-[#102452] p-5 text-white" href={"/workspace/tasks?item="+encodeURIComponent(j.id)}>
          <small className="font-semibold text-[#cdf36b]">{j.current}</small>
          <h2 className="text-xl font-bold">{j.title}</h2>
          <span>{j.next}</span>
          <progress className="w-full accent-[#cdf36b]" aria-label="Your project progress" max={j.steps.length} value={j.steps.filter(s=>s.done).length}/>
          <span className="text-xs">{j.steps.filter(s=>s.done).length} of {j.steps.length} steps recorded</span>
          <span className="mt-2 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#cdf36b] px-4 font-bold text-[#102142]">Resume project <ChevronRight size={17}/></span>
        </a>)}
        {!data.external&&!!data.progress?.missing?.length && ["tasks","opportunities","referrals"].includes(section) && (
          <a className="profile-nudge mb-4" href={"/workspace/profile?step="+data.progress.next?.id}>
            <UserRound size={22} aria-hidden/>
            <span className="flex-1">
              <strong>Complete your profile</strong>
              <small>Required to apply, book or refer · {data.progress.next?.title}</small>
            </span>
            <ChevronRight size={19} aria-hidden/>
          </a>
        )}
        {data.learningWallet && section==="referrals" && <LearningWallet wallet={data.learningWallet} history admin={role==="admin"}/>}
        {section === "referrals" && role === "contributor" && (
          <section className="mb-5 rounded-3xl bg-linear-to-br from-[#235ce2] to-[#14328a] p-5 text-white">
            <UserPlus size={26} aria-hidden />
            <h2 className="mt-4 text-2xl font-bold">Refer someone to a task</h2>
            <p className="mt-2 text-sm">
              Earn <strong className="text-[#cdf36b]">10%</strong> of each
              approved reward on the shared task only. New and existing contributors can join.
            </p>
            <a
              className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#cdf36b] px-4 text-sm font-semibold text-[#102142]"
              href="/workspace/tasks"
            >
              Find a task <ChevronRight size={18} />
            </a>
          </section>
        )}
        {section === "referrals" && role === "contributor" && !data.content && (
          <section className={surface + " p-5"}>
            <h2 className="text-lg font-semibold">No task referrals yet</h2>
            <div className="mt-4 flex gap-3 text-sm text-soft">
              <Link2 className="shrink-0 text-lime" size={20} />
              Choose Refer on a task. Activity appears when someone applies or starts.
            </div>
            <div className="mt-4 flex gap-3 text-sm text-soft">
              <Coins className="shrink-0 text-lime" size={20} />
              Track their progress here. Rewards appear after approval.
            </div>
          </section>
        )}
        {section==="tasks"&&!data.record&&!detail&&<a href="/workspace/opportunities" className="mb-4 flex items-center gap-3 rounded-2xl bg-linear-to-r from-[#14328a] to-[#235ce2] p-4 text-white">
          <CalendarClock className="shrink-0 text-[#cdf36b]"/><span className="flex-1 font-bold">{role==="admin"?"Opportunity pipeline":"Upcoming opportunities"}<small className="block font-normal">{role==="admin"?"Reservations, pilots and forecasts":"Reserve for free · 10% extra on approved work"}</small></span><ChevronRight/>
        </a>}
        {section==="tasks"&&!data.record&&role==="admin"&&<a href="/workspace/agent" className="mb-4 flex items-center gap-3 rounded-2xl bg-panel p-4 font-bold"><Bot/>Task assistant<ChevronRight className="ml-auto"/></a>}
        {data.agent&&role==="admin"&&<TaskAgent api={data.agent} email={data.email}/>}
        {!data.external&&data.trackPrompt&&<a href="/workspace/tracks" className="mb-4 flex items-center gap-3 rounded-2xl bg-linear-to-r from-[#14328a] to-[#235ce2] p-4 text-white">
          <Compass className="shrink-0 text-[#cdf36b]"/><span className="flex-1 font-bold">Choose your tracks<small className="block font-normal">Language, video collection, annotation or AI evaluation. Get matched to work, send a sample and join the forum.</small></span><ChevronRight/>
        </a>}
        {data.pipeline&&<Pipeline model={data.pipeline} focus={data.record}/>}
        {data.tracks&&<Tracks model={data.tracks}/>}
        {section==="pricing"&&role==="admin"&&data.prices&&<PriceReport load={data.prices}/>}
        {section==="help" && <WorkspaceHelp role={role}/>}
        {section==="support" && <Support key={data.email} email={data.email} bind={data.support}/>}
        {data.opsOwner&&section==="users"&&<a className="mb-4 flex items-center gap-3 rounded-2xl bg-panel p-4 font-bold" href="/workspace/operations?team=1"><UserPlus/>Manage project roles<ChevronRight className="ml-auto"/></a>}
        {role==="admin"&&["analytics","notifications","learners"].includes(section)&&<a className="mb-4 flex items-center gap-3 rounded-2xl bg-panel p-4 font-bold" href="/workspace/deliveries">Email delivery<ChevronRight className="ml-auto"/></a>}
        {role==="admin"&&data.operationsApi&&<Learners key={section} mode={section} api={data.operationsApi}/>}
        {role==="admin"&&section==="learners"&&data.learningReport&&<Learners request={data.learningReport}/>}
        {role==="admin"&&["analytics","courses","users"].includes(section)&&<a className="mb-4 flex items-center gap-3 rounded-2xl bg-panel p-4 font-bold" href="/workspace/learners"><ChartColumn/>Course progress & reminders<ChevronRight className="ml-auto"/></a>}
        {role==="admin" && section==="analytics" && data.analytics && <Analytics load={data.analytics}/>}
        {!data.external && section!=="overview" && section!=="community" && data.promotion && <div ref={data.promotion} className="empty:hidden" />}
        {(section==="learning"||section==="courses")&&<div className="share-academy">
          <ShareInvite academy label="Share Academy"/>
          {section==="learning"&&data.learningWallet&&<details><summary>Learning points</summary><LearningWallet wallet={data.learningWallet}/></details>}
        </div>}
        <div className="workspace-content empty:hidden">
          {detail && selectedJob && (
            data.external?<ExternalProject project={data.external} title={detail.title} description={detail.description} feedback={detail.deliveries[0]?.feedback}/>:<TaskDetail task={detail} job={selectedJob} />
          )}
          {person && data.staff && <WorkspaceSwitch staff={data.staff} name={name} email={data.email} admin={role==="admin"}/>}
          {person && (
            <Profile
              adminEditor={role==="admin" && data.staff ? <StaffProfile person={person} email={data.email} staff={data.staff}/> : undefined}
              person={person}
              role={role}
              saveSection={data.saveSection}
              step={data.step}
              email={data.email}
            />
          )}
          {data.content && panel(data.content, section)}
        </div>
        {tab === "Home" && (
          <>
            <section className="relative isolate text-white overflow-hidden rounded-3xl bg-linear-to-br from-[#235ce2] to-[#14328a] p-5 shadow-lg sm:p-7">
              <svg
                aria-hidden="true"
                viewBox="0 0 240 240"
                className="absolute -right-16 -top-16 -z-10 size-64 text-blue-200/25"
                fill="none"
                stroke="currentColor"
              >
                {Array.from({ length: 19 }, (_, i) => (
                  <ellipse
                    key={i}
                    cx="137"
                    cy="110"
                    rx={28 + i * 5}
                    ry={52 + i * 3}
                    transform={"rotate(" + i * 6 + " 137 110)"}
                  />
                ))}
              </svg>
              <div className="flex items-center gap-2 text-sm font-medium">
                <Wallet size={18} />
                Approved balance
                <button
                  onClick={() => setHidden(!hidden)}
                  aria-label={hidden ? "Show balance" : "Hide balance"}
                  className="grid size-11 place-items-center -my-2"
                >
                  {hidden ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              <a
                href={path("earnings")}
                className="mt-2 flex items-center justify-between gap-2 text-4xl font-bold tracking-tight"
              >
                <span>{hidden ? "••••" : balances.join(" · ")}</span>
                <ArrowUpRight className="shrink-0" />
              </a>
              <div className="mt-5 grid grid-cols-2 border-t border-white/25 pt-3 text-sm">
                <a
                  className="flex min-h-11 items-center gap-2"
                  href="/workspace/tasks"
                  onClick={() => {
                    setGroup("Active");
                    setQuery("");
                  }}
                >
                  <BriefcaseBusiness size={17} />
                  {active.length} active
                </a>
                <a
                  className="flex min-h-11 items-center justify-end gap-2 border-l border-white/25"
                  href={path("submissions")}
                >
                  <Clock3 size={17} />
                  {pending} in review
                </a>
              </div>
            </section>
            {data.promotion && <div ref={data.promotion} className="empty:hidden" />}
            {data.learningWallet&&<LearningWallet wallet={data.learningWallet}/>}
            {data.progress?.next && (
              <a
                className="profile-nudge"
                href={"/workspace/profile?step=" + data.progress.next.id}
              >
                <span
                  className="profile-ring"
                  style={{
                    background:
                      "conic-gradient(#245ce2 " +
                      data.progress.percent +
                      "%, #b1c2df44 0)",
                  }}
                >
                  <b>{data.progress.percent}%</b>
                </span>
                <span className="flex-1">
                  <strong>{data.progress.missing?.length ? "Complete your profile to apply for tasks" : "Complete your profile"}</strong>
                  <small>Next · {data.progress.next.title}</small>
                </span>
                <ChevronRight size={19} />
              </a>
            )}
            <div className="mt-5 grid grid-cols-4 gap-1">
              {(
                [
                  ["Find tasks", "/workspace/tasks", Search],
                  ["Refer", path("referrals"), Users],
                  ["Certificates", path("certificates"), Award],
                  ["Courses", "/workspace/learning", BookOpen],
                ] as const
              ).map(([label, url, Icon]) => (
                <a
                  key={label}
                  href={url}
                  onClick={() => {
                    setGroup("All");
                    setQuery("");
                  }}
                  className="flex flex-col items-center gap-2 text-xs font-medium"
                >
                  <span className="grid size-12 place-items-center rounded-2xl bg-panel text-lime">
                    <Icon size={22} />
                  </span>
                  {label}
                </a>
              ))}
            </div>
            <div className="mt-6 flex items-center justify-between">
              <h2 className="text-lg font-bold">
                {revision
                  ? "Needs revision"
                  : focus
                    ? "Pick up where you left off"
                    : "Explore tasks"}
              </h2>
              <a
                className="py-3 text-sm text-lime"
                href="/workspace/tasks"
                onClick={() => {
                  setGroup("All");
                  setQuery("");
                }}
              >
                View all
              </a>
            </div>
            {featured ? (
              <JobCard job={featured} />
            ) : (
              <div className="flex gap-3 items-center text-soft">
                <TopicArt topic="tasks" />
                No new tasks to start right now.
              </div>
            )}
            {focus?.chat && (
              <a
                className="flex items-center justify-center gap-2 min-h-12 mt-2 text-lime font-semibold text-sm"
                href={
                  "/workspace/community?item=" + encodeURIComponent(focus.id)
                }
              >
                <MessageCircle size={18} />
                Chat
              </a>
            )}
            {course && (
              <h2 className="mb-3 mt-6 text-lg font-bold">Continue learning</h2>
            )}
          </>
        )}
        {tab === "Tasks" && (
          <>
            <label className={surface + " flex items-center gap-3 px-4"}>
              <Search size={20} />
              <input
                type="search"
                aria-label="Search tasks"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by task, skill or status"
                className="h-13 min-w-0 flex-1 placeholder:text-soft"
              />
              {query && (
                <button
                  aria-label="Clear search"
                  className="p-3"
                  onClick={() => setQuery("")}
                >
                  <X size={18} />
                </button>
              )}
            </label>
            <div className="my-4 flex flex-wrap gap-1">
              {groupNames.map((g) => (
                <Button
                  key={g}
                  aria-pressed={group === g}
                  className={
                    "h-11 rounded-full px-3 text-xs " +
                    (group === g
                      ? ""
                      : "bg-panel text-inherit hover:bg-blue-400/15")
                  }
                  onClick={() => setGroup(g)}
                >
                  {g}
                </Button>
              ))}
            </div>
            <p role="status" className="mb-3 text-sm text-soft">
              {shown.length
                ? shown.length + " task" + (shown.length === 1 ? "" : "s")
                : "No matching tasks"}
            </p>
            <div className="grid items-start gap-3 md:grid-cols-2">
              {shown.map((j) => (
                <JobCard job={j} key={j.id} />
              ))}
            </div>
          </>
        )}
        {(tab === "Home" && course
            ? [course]
            : []
        ).map((c) => (
          <a key={c.url} href={c.url} className={surface + " mb-3 block p-4"}>
            <div className="flex items-center gap-3">
              <TopicArt topic={c.title} size={46} />
              <h3 className="font-semibold">{c.title}</h3>
            </div>
            <progress
              className="my-2 block h-2 w-full overflow-hidden rounded-full accent-lime"
              max={c.max}
              value={c.done}
              aria-label={c.title}
            />
            <p className="text-sm text-soft">
              {c.done} of {c.max} steps complete
            </p>
          </a>
        ))}
        {tab === "Home" &&
          focus &&
          jobs.some((j) => j.group === "Discover" && !j.window) && (
            <section>
              <h2 className="mb-3 mt-5 text-lg font-bold">Explore tasks</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {jobs
                  .filter((j) => j.group === "Discover" && !j.window)
                  .slice(0, 2)
                  .map((job) => (
                    <JobCard job={job} key={job.id} />
                  ))}
              </div>
            </section>
          )}
        {section === "more" && (
          <div className={surface + " divide-y divide-white/10 px-4"}>
            <ShareInvite label="Invite a contributor"/>
            {data.staff && <div className="workspace-content"><WorkspaceSwitch staff={data.staff} name={name} email={data.email} admin={role==="admin"}/></div>}
            {data.tracking && <Preference option={data.tracking}/>}
            {Object.entries(tabs)
              .filter(([key]) => !main.includes(key))
              .map(([key, label]) => {
                const Icon = icons[key] || LayoutGrid;
                return (
                  <a
                    key={key}
                    href={path(key)}
                    className="flex min-h-15 items-center gap-3"
                  >
                    <Icon className="text-lime" size={20} />
                    {label}
                    <ChevronRight className="ml-auto text-soft" size={17} />
                  </a>
                );
              })}
            <a className="flex min-h-15 items-center gap-3" href="/academy">
              <GraduationCap size={20} />
              Browse Academy
            </a>
            <a className="flex min-h-15 items-center gap-3" href="/privacy">
              <ClipboardCheck size={20} />
              Data &amp; privacy
            </a>
            <a className="flex min-h-15 items-center gap-3" href="/">
              <House size={20} />
              Vetella website
            </a>
            <button
              className="flex min-h-15 w-full items-center gap-3 text-orange-200"
              data-action="logout"
            >
              <LogOut size={20} />
              Sign out
            </button>
          </div>
        )}
      </main>
      {navigation}
    </div>
  );
}
