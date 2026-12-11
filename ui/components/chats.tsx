"use client";
import {
  useState,
  useEffect,
  useRef,
  useLayoutEffect,
  type ReactNode,
} from "react";
import {
  ArrowLeft,
  ArrowDown,
  AudioLines,
  Image as Picture,
  Users,
  MessagesSquare,
  LockKeyhole,
  Search,
  Send,
  Reply,
  X,
  BriefcaseBusiness,
  RefreshCw,
  Video,
} from "lucide-react";

type Room = {
  tasks: { id: string; title: string }[];
  project: boolean;
  preview?: string;
  date?: string;
};
type Message = {
  id: string;
  mine: boolean;
  admin: boolean;
  author: string;
  private: boolean;
  quote?: string;
  text: string;
  date: string;
};
type Page = { messages: Message[]; older: boolean };
export type ChatApi = {
  (action: "chats"): Promise<Room[]>;
  (
    action: "discussion" | "discussion-post",
    params: Record<string, unknown>,
  ): Promise<Page>;
};
const url = "/workspace/community";
const title = (r: Room) => r.tasks.map((t) => t.title).join(" · ");
const clock = (date: string) =>
  new Date(date).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
function day(date: string) {
  const d = new Date(date),
    today = new Date(),
    yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  return d.toDateString() === today.toDateString()
    ? "Today"
    : d.toDateString() === yesterday.toDateString()
      ? "Yesterday"
      : d.toLocaleDateString([], {
          month: "short",
          day: "numeric",
          year: d.getFullYear() === today.getFullYear() ? undefined : "numeric",
        });
}
function Avatar({ room }: { room: Room }) {
  const name = title(room);
  const [Icon, tone] =
    room.tasks[0].id === "@community"
      ? ([Users, "lime"] as const)
      : /speech|voice|audio|recording/i.test(name)
        ? ([AudioLines, "blue"] as const)
        : /image|photo|road/i.test(name)
          ? ([Picture, "pink"] as const)
          : /video|walkthrough/i.test(name)
            ? ([Video, "amber"] as const)
            : ([BriefcaseBusiness, "purple"] as const);
  return (
    <span className={"room-avatar " + tone}>
      <Icon size={22} />
    </span>
  );
}

export function Chats({
  api,
  item,
  admin,
  navigation,
}: {
  api: ChatApi;
  item?: string;
  admin: boolean;
  navigation: ReactNode;
}) {
  const [rooms, setRooms] = useState<Room[]>(),
    [query, setQuery] = useState(""),
    [error, setError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const shell = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    function adjust() {
      if (!viewport || !shell.current || viewport.scale !== 1) return;
      shell.current.style.height = viewport.height + "px";
      shell.current.style.top = viewport.offsetTop + "px";
    }
    adjust();
    viewport.addEventListener("resize", adjust);
    viewport.addEventListener("scroll", adjust);
    return () => {
      viewport.removeEventListener("resize", adjust);
      viewport.removeEventListener("scroll", adjust);
    };
  }, []);
  useEffect(() => {
    let active = true,
      loading = false;
    async function sync() {
      if (loading) return;
      loading = true;
      try {
        const list = await api("chats");
        if (active) {
          setRooms(list);
          setError(false);
        }
      } catch (failure) {
        if (active) {
          if ([401, 403].includes((failure as { status: number })?.status))
            setRooms([]);
          setError(true);
        }
      } finally {
        loading = false;
      }
    }
    sync();
    const timer = setInterval(() => {
      if (!document.hidden) sync();
    }, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [api, refresh]);
  const current = rooms?.find((r) => r.tasks.some((t) => t.id === item));
  const [wide, setWide] = useState(false);
  useLayoutEffect(() => {
    const mq = window.matchMedia("(min-width:850px)");
    const sync = () => setWide(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  const selected = item
    ? current
    : wide
      ? rooms?.find((r) => r.tasks[0].id === "@community")
      : undefined;
  const shown = rooms?.filter((r) =>
    [title(r), r.preview]
      .join(" ")
      .toLowerCase()
      .includes(query.toLowerCase().trim()),
  );
  const retry = (
    <button className="chat-retry" onClick={() => setRefresh((x) => x + 1)}>
      <RefreshCw size={15} /> Retry
    </button>
  );
  return (
    <main
      ref={shell}
      className={"chats " + (item ? "has-room" : "")}
      aria-label="Chats"
    >
      <aside className="threads">
        <div className="thread-top">
          <h1>Chats</h1>
          <button
            aria-label="Refresh conversations"
            title="Refresh conversations"
            onClick={() => setRefresh((x) => x + 1)}
          >
            <RefreshCw size={19} />
          </button>
        </div>
        <label className="chat-search">
          <Search size={18} />
          <input
            type="search"
            aria-label="Search chats"
            placeholder="Search chats"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="room-list">
          {error ? (
            <div role="alert">Couldn't update chats. {retry}</div>
          ) : !rooms ? (
            <p role="status">Loading chats…</p>
          ) : null}
          {shown?.map((r) => (
            <a
              key={r.tasks[0].id}
              className="room"
              aria-current={r === selected ? "page" : undefined}
              href={url + "?item=" + encodeURIComponent(r.tasks[0].id)}
            >
              <Avatar room={r} />
              <div className="room-summary">
                <div>
                  <strong>{title(r)}</strong>
                  {r.date && (
                    <time>
                      {day(r.date) === "Today" ? clock(r.date) : day(r.date)}
                    </time>
                  )}
                </div>
                <p>
                  {r.preview ||
                    (r.project ? "Project chat" : "Start a conversation")}
                </p>
              </div>
            </a>
          ))}
          {shown?.length === 0 && <p>No matching chats</p>}
        </div>
        {navigation}
      </aside>
      <section className="conversation">
        {selected ? (
          <Conversation
            key={selected.tasks[0].id}

            room={selected}
            api={api}
            admin={admin}
            onSent={() => setRefresh((x) => x + 1)}
          />
        ) : (
          <div className="chat-fallback">
            <MessagesSquare size={36} />
            {error ? retry : !rooms ? "Loading…" : "This chat is unavailable."}
            <a href={url}>Back to chats</a>
          </div>
        )}
      </section>
    </main>
  );
}

function Conversation({
  room,
  api,
  admin,
  onSent,
}: {
  room: Room;
  api: ChatApi;
  admin: boolean;
  onSent: () => void;
}) {
  const task = room.tasks[0].id,
    community = task === "@community";
  const [messages, setMessages] = useState<Message[]>([]),
    [more, setMore] = useState(false),
    [loaded, setLoaded] = useState(false);
  const [draft, setDraft] = useState(""),
    [parent, setParent] = useState<Message>(),
    [restricted, setRestricted] = useState(false);
  const [posting, setPosting] = useState(false),
    [error, setError] = useState(""),
    [away, setAway] = useState(false),
    [olderBusy, setOlderBusy] = useState(false);
  const feed = useRef<HTMLDivElement>(null),
    input = useRef<HTMLTextAreaElement>(null),
    busy = useRef(false),
    scroll = useRef<number | string>("end");
  const hasPage = useRef(false);
  const privacy = parent ? parent.private : restricted;
  function merge(page: Page, older = false) {
    const el = feed.current;
    scroll.current =
      older && el
        ? el.scrollHeight - el.scrollTop
        : !el ||
            el.scrollHeight - el.scrollTop - el.clientHeight < 80 ||
            posting
          ? "end"
          : "keep";
    setMessages((old) => {
      const all = new Map(old.map((m) => [m.id, m]));
      const incoming = page.messages.filter((m) => !all.has(m.id));
      if (!incoming.length) return old;
      return older ? [...incoming, ...old] : [...old, ...incoming];
    });
    if (older || !hasPage.current)
      setMore(page.older && page.messages.length > 0);
    hasPage.current = true;
    setLoaded(true);
  }
  useLayoutEffect(() => {
    const el = feed.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      if (!away) el.scrollTop = el.scrollHeight;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [away]);
  useLayoutEffect(() => {
    const el = feed.current;
    if (!el) return;
    if (scroll.current === "end") el.scrollTop = el.scrollHeight;
    if (typeof scroll.current === "number")
      el.scrollTop = el.scrollHeight - scroll.current;
  }, [messages]);
  useEffect(() => {
    let alive = true;
    async function load() {
      if (busy.current) return;
      busy.current = true;
      try {
        const page = await api("discussion", { task });
        if (alive) {
          merge(page);
          setError((e) => (e === "Couldn’t refresh messages." ? "" : e));
        }
      } catch (failure) {
        if (
          alive &&
          [401, 403].includes((failure as { status: number })?.status)
        ) {
          setMessages([]);
          setLoaded(false);
          setParent(undefined);
          setMore(false);
          hasPage.current = false;
        }
        if (alive) setError("Couldn’t refresh messages.");
      } finally {
        busy.current = false;
      }
    }
    load();
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, 12000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [api, task]);
  async function earlier() {
    if (busy.current) return;
    busy.current = true;
    setOlderBusy(true);
    try {
      merge(await api("discussion", { task, before: messages[0]?.id }), true);
      setError("");
    } catch {
      setError("Couldn’t load older messages.");
    } finally {
      busy.current = false;
      setOlderBusy(false);
    }
  }
  async function send() {
    if (!draft.trim() || posting || !loaded) return;
    setPosting(true);
    setError("");
    try {
      const result = await api("discussion-post", {
        task,
        text: draft.trim(),
        parent: parent?.id ?? null,
        visibility: privacy ? "private" : "shared",
      });
      merge(result);
      scroll.current = "end";
      setDraft("");
      setParent(undefined);
      onSent();
      requestAnimationFrame(() => input.current?.focus());
    } catch {
      setError("Couldn’t send. Your message is still here.");
    } finally {
      setPosting(false);
    }
  }
  return (
    <>
      <header className="chat-top">
        <a href={url} aria-label="Back to chats" className="chat-back">
          <ArrowLeft size={23} />
        </a>
        <Avatar room={room} />
        <div className="chat-title">
          <h2 title={title(room)}>{title(room)}</h2>
          <p>
            {community
              ? "Contributors and admins"
              : room.project
                ? "Shared project chat"
                : "Task participants and admins"}
          </p>
        </div>
        {!community && (
          <a
            href={"/workspace/tasks?item=" + encodeURIComponent(task)}
            title="Open task"
            aria-label="Open task"
          >
            <BriefcaseBusiness size={21} />
          </a>
        )}
      </header>
      <div
        className="chat-log"
        ref={feed}
        role="log"
        aria-label="Messages"
        onScroll={(e) => {
          const el = e.currentTarget;
          setAway(el.scrollHeight - el.scrollTop - el.clientHeight > 150);
        }}
      >
        {more && (
          <button
            className="chat-earlier"
            disabled={olderBusy}
            onClick={earlier}
          >
            {olderBusy ? "Loading…" : "Earlier messages"}
          </button>
        )}
        {!loaded && !error && <p className="chat-hint">Loading messages…</p>}
        {loaded && !messages.length && (
          <div className="chat-fallback">
            <MessagesSquare size={32} />
            Send the first message
          </div>
        )}
        {messages.map((m, i) => (
          <div key={m.id}>
            {(!i || day(messages[i - 1].date) !== day(m.date)) && (
              <p className="chat-day">{day(m.date)}</p>
            )}
            <div className={"chat-line " + (m.mine ? "mine" : "")}>
              <article className="bubble">
                {!m.mine && (
                  <strong>
                    {m.author}
                    {m.admin ? " · Admin" : ""}
                  </strong>
                )}
                {m.private && (
                  <div className="private-tag">
                    <LockKeyhole size={12} />
                    Private · Contributor &amp; admins
                  </div>
                )}
                {m.quote && <blockquote>{m.quote}</blockquote>}
                <p>{m.text}</p>
                <time dateTime={m.date}>{clock(m.date)}</time>
              </article>
              <button
                aria-label={"Reply to " + m.author}
                disabled={posting || (!!draft.trim() && privacy !== m.private)}
                title="Reply"
                onClick={() => {
                  setParent(m);
                  input.current?.focus();
                }}
              >
                <Reply size={17} />
              </button>
            </div>
          </div>
        ))}
      </div>
      <footer className="composer">
        {away && (
          <button
            className="jump"
            aria-label="Latest messages"
            onClick={() => {
              if (feed.current)
                feed.current.scrollTop = feed.current.scrollHeight;
            }}
          >
            <ArrowDown size={18} />
          </button>
        )}
        {error && <p role="alert">{error}</p>}
        {parent && (
          <div className="quote-bar">
            <div>
              <strong>
                {parent.mine ? "You" : parent.author} ·{" "}
                {privacy ? "Private" : "Shared"}
              </strong>
              <p>{parent.text}</p>
            </div>
            <button
              aria-label="Cancel reply"
              disabled={posting}
              onClick={() => {
                setRestricted(parent.private);
                setParent(undefined);
              }}
            >
              <X size={18} />
            </button>
          </div>
        )}
        {!parent && !community && !admin && (
          <button
            className="audience"
            aria-pressed={restricted}
            disabled={posting}
            onClick={() => setRestricted(!restricted)}
          >
            {restricted ? (
              <>
                <LockKeyhole size={14} />
                Only admins ▾
              </>
            ) : (
              <>
                <Users size={14} />
                Everyone ▾
              </>
            )}
          </button>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <textarea
            aria-label="Message"
            placeholder={privacy ? "Private message to admins…" : "Message"}
            value={draft}
            ref={input}
            disabled={posting}
            rows={1}
            maxLength={2000}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing &&
                window.matchMedia("(pointer:fine)").matches
              ) {
                e.preventDefault();
                send();
              }
            }}
          />
          <button
            type="submit"
            title="Send"
            aria-label="Send message"
            disabled={!loaded || posting || !draft.trim()}
          >
            <Send size={20} />
          </button>
        </form>
      </footer>
    </>
  );
}
