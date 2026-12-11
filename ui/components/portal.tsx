import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import {
  House,
  BriefcaseBusiness,
  Folder,
  UserRound,
  Bell,
  BookOpen,
  Ticket,
  ClipboardCheck,
  Wallet,
  Users,
  ShoppingBag,
  Mail,
  Award,
  GraduationCap,
  Network,
  Moon,
  Sun,
  Ellipsis,
  FileCheck,
  ArrowLeft,
  LogOut,
  X,
  LayoutGrid,
  type LucideIcon,
} from "lucide-react";

const icons: Record<string, LucideIcon> = {
  overview: House,
  tasks: BriefcaseBusiness,
  projects: Folder,
  profile: UserRound,
  notifications: Bell,
  learning: GraduationCap,
  courses: BookOpen,
  discounts: Ticket,
  reviews: ClipboardCheck,
  submissions: FileCheck,
  assessments: ClipboardCheck,
  certificates: Award,
  users: Users,
  orders: ShoppingBag,
  purchases: ShoppingBag,
  payouts: Wallet,
  earnings: Wallet,
  enquiries: Mail,
  referrals: Network,
};
const primary = {
  admin: ["overview", "tasks", "reviews"],
  client: ["overview", "projects", "profile"],
  contributor: ["overview", "tasks", "learning"],
};
type Model = {
  user: { role: keyof typeof primary; name: string };
  tabs: Record<string, string>;
  title: string;
  tab: string;
  message: string;
  unread: number;
  content: string;
};
function Portal({ user, tabs, title, tab, message, unread, content }: Model) {
  const role = user.role;
  const contributor = role === "contributor";
  const main = primary[role];
  const base = "/" + role + "-portal";
  const href = (key: string) =>
    contributor && main.includes(key)
      ? "/mobile#" +
        (
          { overview: "Home", tasks: "Tasks", learning: "Learn" } as Record<
            string,
            string
          >
        )[key]
      : base + (key === "overview" ? "" : "/" + key);
  const dark = document.documentElement.dataset.theme === "dark";
  const brand = (
    <a className="workspace-brand" href={href("overview")}>
      <img
        src={"/assets/vetella-logo." + (dark ? "svg" : "webp")}
        width="116"
        height="46"
        alt="Vetella home"
      />
    </a>
  );
  function link(key: string, dock = false) {
    const Icon = icons[key] || LayoutGrid;
    return (
      <a
        key={key}
        href={href(key)}
        aria-current={tab === key ? "page" : undefined}
      >
        <Icon size={dock ? 21 : 18} />
        <span>
          {dock && key === "overview"
            ? "Home"
            : dock && key === "learning"
              ? "Learn"
              : tabs[key]}
        </span>
      </a>
    );
  }
  function menu(label: string) {
    return (
      <nav className="workspace-nav" aria-label={label}>
        {Object.keys(tabs).map((k) => link(k))}
      </nav>
    );
  }
  const extras = (
    <>
      <a href="/academy">Browse Academy</a>
      {role === "admin" && <a href="/course-studio">Course Studio</a>}
      <a href="/">Website</a>
      <button className="vd-exit" data-action="logout">
        <LogOut size={16} />
        Sign out
      </button>
    </>
  );
  const focus =
    contributor &&
    tab === "tasks" &&
    new URLSearchParams(location.search).has("item");
  return (
    <div className="workspace-shell vd-shell">
      <aside className="workspace-side">
        {brand}
        {menu("Workspace sections")}
        <div className="side-foot">{extras}</div>
      </aside>
      <header className="workspace-topbar">
        <div className="workspace-topbar-brand">
          {focus ? (
            <a className="vd-back" href="/mobile#Tasks">
              <ArrowLeft size={20} /> Tasks
            </a>
          ) : (
            brand
          )}
        </div>
        <div className="workspace-header-actions">
          <button
            className="vd-icon"
            aria-label="Switch theme"
            data-theme-toggle=""
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          <a
            className="inbox-bell"
            href={href("notifications")}
            aria-label={"Notifications, " + unread + " unread"}
          >
            <Bell size={20} />
            <span className="inbox-badge" data-inbox-badge="" hidden={!unread}>
              {unread > 99 ? "99+" : unread}
            </span>
          </a>
          <a
            className="profile-avatar workspace-avatar"
            href={href("profile")}
            aria-label="My profile"
          >
            {user.name
              ?.trim()
              .split(/\s+/)
              .slice(0, 2)
              .map((w) => w[0])
              .join("")
              .toUpperCase() || "V"}
          </a>
        </div>
      </header>
      <div className="workspace-main">
        <div className="workspace-head">
          <p className="eyebrow">
            {
              {
                admin: "Vetella operations",
                client: "Client workspace",
                contributor: "Contributor workspace",
              }[role]
            }
          </p>
          <h1 tabIndex={-1}>{title}</h1>
        </div>
        <p role="status" className="workspace-status" tabIndex={-1}>
          {message}
        </p>
        {/* Existing view functions escape user fields and own delegated form events. */}
        <div
          className="vd-content"
          dangerouslySetInnerHTML={{ __html: content }}
        />
      </div>
      <nav className="workspace-dock" aria-label="App tabs">
        {main.map((k) => link(k, true))}
        <button
          data-action="open-menu"
          aria-haspopup="dialog"
          aria-controls="workspace-more"
          data-current={!main.includes(tab) ? "true" : undefined}
        >
          <Ellipsis />
          <span>More</span>
        </button>
      </nav>
      <dialog
        id="workspace-more"
        className="workspace-sheet"
        aria-labelledby="workspace-more-title"
      >
        <div className="workspace-sheet-head">
          <h2 id="workspace-more-title">Workspace</h2>
          <button
            className="vd-icon"
            aria-label="Close"
            data-action="close-menu"
          >
            <X />
          </button>
        </div>
        {menu("All workspace sections")}
        <div className="workspace-sheet-links">{extras}</div>
      </dialog>
    </div>
  );
}
export function registerPortal() {
  const app = document.getElementById("contributor-app")!;
  const root = createRoot(app);
  let generation = 0;
  Object.assign(app, {
    renderPortal: (model: Model) => {
      flushSync(() => root.render(<Portal key={++generation} {...model} />));
    },
  });
}
