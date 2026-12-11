"use client";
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
  Send,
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
  Profile,
  type Detail,
} from "../../components/workspace-forms";
import parse, { Element, attributesToProps } from "html-react-parser";

const compactActions: Record<string, LucideIcon> = {
  edit: Pencil,
  "download-certificate": Download,
  "share-certificate": Share2,
  credential: Download,
  "export-orders": Download,
};
function panel(html: string) {
  return parse(html, {
    replace(node) {
      if (!(node instanceof Element) || node.name !== "button") return;
      const action = node.attribs["data-action"]?.split(":")[0];
      const Icon = compactActions[action];
      const text = node.children[0];
      if (!Icon || !text || text.type !== "text") return;
      return (
        <button
          {...attributesToProps(node.attribs)}
          className="button compact-action"
          aria-label={text.data}
          title={text.data}
        >
          <Icon size={19} />
        </button>
      );
    },
  });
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
type Data = {
  version: number;
  title: string;
  role: "contributor" | "admin" | "client";
  tab: string;
  tabs: Record<string, string>;
  content: string;
  email: string;
  message: string;
  record?: string;
  detail?: Detail;
  person?: Record<string, string>;
  skills: string[];
  name: string;
  unread: number;
  balances: string[];
  pending: number;
  jobs: Job[];
  learning: { title: string; done: number; max: number; url: string }[];
};
const icons: Record<string, LucideIcon> = {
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
    <a
      href={taskUrl(j)}
      className={surface + " block p-4 hover:bg-blue-400/10"}
    >
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-blue-400/15 text-blue-200">
          <Icon size={22} />
        </span>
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
  return (
    <div id="contributor-app">
      {data ? (
        <Dashboard data={data} />
      ) : (
        <div className="mx-auto max-w-xl space-y-5 p-6" role="status">
          {error ? (
            <>
              <h1>We couldn’t open your workspace.</h1>
              <Button onClick={() => location.reload()} className="h-11">
                <RefreshCw />
                Try again
              </Button>{" "}
              <a href="/auth">Sign in</a>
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
  const [group, setGroup] = useState("All");
  const [query, setQuery] = useState("");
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
  const main = primary[role];
  const selected = main.includes(section) ? section : "more";
  const navLabels: Record<string, string> = {
    overview: "Home",
    learning: "Learn",
    more: "More",
    profile: "Profile",
  };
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
          <p className="text-xs font-semibold tracking-wide text-soft">
            {role === "admin"
              ? "Vetella Operations"
              : role === "client"
                ? "Vetella Client"
                : "Vetella Workspace"}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            {detail ? (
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
                {name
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
        <p
          className="workspace-status mb-4 text-lime empty:hidden"
          role="status"
          tabIndex={-1}
        >
          {data.message}
        </p>
        {section === "referrals" && role === "contributor" && (
          <section className="mb-5 rounded-3xl bg-linear-to-br from-[#235ce2] to-[#14328a] p-5 text-white">
            <UserPlus size={26} aria-hidden />
            <h2 className="mt-4 text-2xl font-bold">Invite a contributor</h2>
            <p className="mt-2 text-sm">
              Earn <strong className="text-[#cdf36b]">10%</strong> of each
              reward they earn on the task you share.
            </p>
            <a
              className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#cdf36b] px-4 text-sm font-semibold text-[#102142]"
              href="/workspace/tasks"
            >
              Find a paid task <ChevronRight size={18} />
            </a>
          </section>
        )}
        {section === "referrals" && role === "contributor" && !data.content && (
          <section className={surface + " p-5"}>
            <h2 className="text-lg font-semibold">No referrals yet</h2>
            <div className="mt-4 flex gap-3 text-sm text-soft">
              <Link2 className="shrink-0 text-lime" size={20} />
              Share the task’s referral link with a new contributor.
            </div>
            <div className="mt-4 flex gap-3 text-sm text-soft">
              <Coins className="shrink-0 text-lime" size={20} />
              Track their progress here. Rewards appear after approval.
            </div>
          </section>
        )}
        <div className="workspace-content empty:hidden">
          {detail && selectedJob && (
            <TaskDetail task={detail} job={selectedJob} />
          )}
          {person && (
            <Profile
              person={person}
              role={role}
              skills={data.skills}
              email={data.email}
            />
          )}
          {section === "community" && (
            <section
              className="community work-row"
              data-community=""
              data-discussion="@community"
            >
              <div className="flex items-center gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#cdf36b] text-[#102142]">
                  <Users size={21} />
                </span>
                <div className="flex-1">
                  <h2>Community chat</h2>
                  <p className="text-xs">
                    Contributors and admins · Your name is visible
                  </p>
                </div>
                <div data-chat-page="" />
              </div>
              <p className="text-sm text-soft">
                Keep client files and personal details out of chat.
              </p>
              <ol
                className="discussion-messages"
                data-chat-feed=""
                aria-label="Community messages"
                tabIndex={0}
              />
              <p
                data-chat-status=""
                className="text-xs empty:hidden"
                aria-live="polite"
              />
              <form data-chat-form="">
                <div data-chat-reply="" hidden />
                <div className="flex items-end gap-2">
                  <textarea
                    className="flex-1"
                    aria-label="Community message"
                    name="text"
                    maxLength={2000}
                    required
                    rows={2}
                    placeholder="Write a message…"
                  />
                  <button
                    type="submit"
                    className="primary compact-action"
                    aria-label="Send message"
                    title="Send message"
                  >
                    <Send size={19} />
                  </button>
                </div>
              </form>
            </section>
          )}
          {data.content && panel(data.content)}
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
              <p className="text-soft">No new tasks to start right now.</p>
            )}
            {focus?.chat && (
              <a
                className="flex items-center justify-center gap-2 min-h-12 mt-2 text-lime font-semibold text-sm"
                href={taskUrl(focus) + "&discussion=1"}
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
        {tab === "Learn" && (
          <div className="mb-5 flex flex-wrap gap-3">
            <Button asChild className="h-11 rounded-xl">
              <a href="/academy">
                <BookOpen />
                Browse courses
              </a>
            </Button>
            <Button
              asChild
              className="h-11 rounded-xl bg-panel text-inherit hover:bg-blue-400/15"
            >
              <a href={path("certificates")}>
                <Award />
                Certificates
              </a>
            </Button>
          </div>
        )}
        {tab === "Learn" && !learning.length && (
          <p className="text-soft">
            Choose your first course to track your progress here.
          </p>
        )}
        {(tab === "Learn"
          ? learning
          : tab === "Home" && course
            ? [course]
            : []
        ).map((c) => (
          <a key={c.url} href={c.url} className={surface + " mb-3 block p-4"}>
            <h3 className="font-semibold">{c.title}</h3>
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
            {role === "admin" && (
              <a
                className="flex min-h-15 items-center gap-3"
                href="/course-studio"
              >
                <BookOpen size={20} />
                Course Studio
              </a>
            )}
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
      <nav
        aria-label="Workspace"
        className="fixed inset-x-0 bottom-0 z-10 mx-auto grid max-w-4xl grid-cols-4 border-t border-white/10 workspace-nav px-2 pt-2 pb-[calc(.5rem+env(safe-area-inset-bottom))] backdrop-blur-xl sm:rounded-t-3xl"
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
    </div>
  );
}
