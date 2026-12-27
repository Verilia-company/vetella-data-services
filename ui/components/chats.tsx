"use client";
import {readDraft,writeDraft,forgetDraft} from "../../public/assets/tab-drafts.js";

import { Paperclip, LoaderCircle } from "lucide-react";
import {ChatFile,PendingFile,prepare,accept,type Attachment,type Upload} from "./chat-files";
import { TopicArt } from "./topic-art";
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
  Pin,
  Sparkles,
  Languages,
} from "lucide-react";

export type Pinned = { featured?:boolean; id: string; title: string; summary: string; upcoming: boolean; href: string };
export type Room = {
  tasks: { id: string; title: string }[];
  project: boolean;
  track?: boolean;
  preview?: string;
  date?: string;
};
type Message = {
  file?: Attachment;
  id: string;
  mine: boolean;
  admin: boolean;
  author: string;
  private: boolean;
  quote?: string;
  text: string;
  date: string;
  photo?: string | null;
};
const starters: Record<string,string[]> = {
  "@track:language":["How would you translate ‘I’m on my way’ into your strongest language?","How do you mark a word you can’t hear clearly?","What helps you reduce background noise when recording at home?"],
  "@track:video":["What everyday activity could you film without showing anyone’s face?","How would you keep both hands in frame while packing a bag?","How could you improve a dark recording without buying lights?"],
  "@track:annotation":["Would you draw a box around the visible part of a hidden bicycle or the whole bike? What rule would you check?","How would you label two overlapping people?","What would you check before submitting a labelled image?"],
  "@track:evaluation":["When could a shorter AI answer be more useful than a detailed one?","How would you check a confident answer that gives no sources?","What question about your field might confuse an AI?"]
};
type Page = { groq?: boolean; messages: Message[]; older: boolean };
export type ChatApi = {
  (action:"chat-file",params:{task:string;id:string}): Promise<{data:string}>;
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
const trackIcons: Record<string, readonly [typeof Users, string]> = {
  "@track:language": [Languages, "blue"],
  "@track:video": [Video, "amber"],
  "@track:annotation": [Picture, "pink"],
  "@track:evaluation": [Sparkles, "purple"],
};
function Person({ name, photo }: { name: string; photo?: string | null }) {
  const [broken, setBroken] = useState(false);
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
  return photo && !broken ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="person-photo" src={photo} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
  ) : (
    <span className="person-photo" aria-hidden="true">{initials}</span>
  );
}
function Avatar({ room }: { room: Room }) {
  const name = title(room);
  const [Icon, tone] =
    trackIcons[room.tasks[0].id] ??
    (room.tasks[0].id === "@community"
      ? ([Users, "lime"] as const)
      : /speech|voice|audio|recording/i.test(name)
        ? ([AudioLines, "blue"] as const)
        : /image|photo|road/i.test(name)
          ? ([Picture, "pink"] as const)
          : /video|walkthrough/i.test(name)
            ? ([Video, "amber"] as const)
            : ([BriefcaseBusiness, "purple"] as const));
  return (
    <span className={"room-avatar " + tone}>
      <Icon size={22} />
    </span>
  );
}

export function Chats({
  email,
  promotion,
  initialRooms,
  api,
  item,
  admin,
  navigation,
  pinned,
}: {
  pinned?: Record<string, Pinned[]>;
  email: string;
  promotion?: (node: HTMLDivElement | null) => void | (()=>void);
  api: ChatApi;
  initialRooms: Room[];
  item?: string;
  admin: boolean;
  navigation: ReactNode;
}) {
  const [rooms, setRooms] = useState<Room[]>(initialRooms),
    [query, setQuery] = useState<string>(()=>readDraft(["chat-search",email])||""),
    [error, setError] = useState("");
  useEffect(()=>{writeDraft(["chat-search",email],query);},[query,email]);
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
        if (
          !Array.isArray(list) ||
          !list.length ||
          list.some((room) => !room?.tasks?.[0]?.id)
        )
          throw Error("Invalid chat list");
        if (active) {
          setRooms(list);
          setError("");
        }
      } catch (failure) {
        if (active) {
          const status = (failure as { status?: number })?.status;
          if (status === 401 || status === 403) {
            setRooms([]);
            setError(
              status === 401
                ? "Sign in again to open chats."
                : "Chat access is unavailable.",
            );
          } else {
            setError(navigator.onLine ? "Previews unavailable" : "Offline");
          }
        }
      } finally {
        loading = false;
      }
    }
    sync();
    window.addEventListener("online", sync);
    const timer = setInterval(() => {
      if (!document.hidden) sync();
    }, 30000);
    return () => {
      window.removeEventListener("online", sync);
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
  const retry = error.startsWith("Sign in") ? (
    <a href={"/auth?next=" + encodeURIComponent(url)}>Sign in</a>
  ) : (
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
          <h1 className="flex items-center gap-2">
            <MessagesSquare size={24} aria-hidden />
            Chats
          </h1>
          <button type="button" data-direct-inbox="" style={{width:"auto",padding:"0 10px",fontWeight:650}}>Private messages</button>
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
          {!query && promotion && <div ref={promotion} className="empty:hidden" />}
          {error ? (
            <div className="preview-status" role="status">
              {error} {retry}
            </div>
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
                    (r.project
                      ? "Project chat"
                      : r.tasks[0].id === "@community"
                        ? "Contributors and admins"
                        : r.track
                          ? "Track forum"
                          : "Task chat")}
                </p>
              </div>
            </a>
          ))}
          {!error && shown?.length === 0 && (
            <div className="flex flex-col items-center gap-3 py-10">
              <TopicArt topic="chat" size={66} />
              <p>No matching chats</p>
            </div>
          )}
        </div>
        {navigation}
      </aside>
      <section className="conversation">
        {selected ? (
          <Conversation
            email={email}
            key={selected.tasks
              .map((t) => t.id)
              .sort()
              .join("|")}

            room={selected}
            pins={pinned?.[selected.tasks[0].id]}
            api={api}
            admin={admin}
            onSent={() => setRefresh((x) => x + 1)}
          />
        ) : (
          <div className="chat-fallback">
            <MessagesSquare size={36} />
            {error ? (
              <>
                {error} {retry}
              </>
            ) : (
              "This chat is unavailable."
            )}
            <a href={url}>Back to chats</a>
          </div>
        )}
      </section>
    </main>
  );
}

function Conversation({
  email,
  room,
  api,
  admin,
  onSent,
  pins,
}: {
  pins?: Pinned[];
  email: string;
  room: Room;
  api: ChatApi;
  admin: boolean;
  onSent: () => void;
}) {
  const task = room.tasks[0].id,
    forum = task.startsWith("@track:"),
    // Community and Track forums are shared rooms: no private threads, no task link.
    community = task === "@community" || forum;
  const featured=community?pins?.find(p=>p.featured):undefined;
  const trackPins=pins?.filter(p=>!p.featured);
  const [loaded, setLoaded] = useState(false);
  const [groq,setGroq]=useState(false);
  const [welcome,setWelcome]=useState(false);
  const seenKey="track-guide:"+email+":"+task;
  useEffect(()=>{
    if(forum && loaded)try{setWelcome(!localStorage.getItem(seenKey))}catch{setWelcome(true)}
  },[loaded,forum,seenKey]);
  function toggleGuide(){
    setWelcome(!welcome);
    try{localStorage.setItem(seenKey,"seen")}catch{}
  }
  const [messages, setMessages] = useState<Message[]>([]),
    [more, setMore] = useState(false);
  const key=["message",email,task,admin];
  const [saved]=useState(()=>readDraft(key));
  const [draft, setDraft] = useState<string>(saved?.draft||""),
    [parent, setParent] = useState<Message|undefined>(saved?.parent),
    [restricted, setRestricted] = useState(saved?.restricted===true);
  useLayoutEffect(()=>{
    if(!draft){forgetDraft(key);return;}
    const reply=parent?{id:parent.id,mine:parent.mine,author:parent.author,private:parent.private,text:"Reply restored",admin:parent.admin,date:parent.date}:undefined;
    if(!writeDraft(key,{draft,restricted,parent:reply}))setError("This tab could not save your draft.");
  },[draft,parent,restricted,email,task,admin]);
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
    if(!older)setGroq(page.groq===true);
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
  const [file,setFile]=useState<Upload>();
  const [reading,setReading]=useState(false);
  const picker=useRef<HTMLInputElement>(null);
  async function choose(selected:File){
    setError("");
    setReading(true);
    try {setFile(await prepare(selected))}
    catch(err){setError(err instanceof Error?err.message:"Couldn’t attach file.")}
    finally{setReading(false)}
  }
  async function send() {
    if ((!draft.trim() && !file) || reading || posting || !loaded) return;
    const shareWithGroq=community && groq && !file && /^@groq\s/i.test(draft.trim());
    if(shareWithGroq && !window.confirm("Post publicly and send this question to Groq for an AI reply? Leave out personal and confidential information. AI can make mistakes."))return;
    setPosting(true);
    setError("");
    try {
      const result = await api("discussion-post", {
        task,
        text: draft.trim(),file,shareWithGroq,
        parent: parent?.id ?? null,
        visibility: privacy ? "private" : "shared",
      });
      merge(result);
      scroll.current = "end";
      forgetDraft(key);
      setDraft("");
      setFile(undefined);
      setParent(undefined);
      onSent();
      requestAnimationFrame(() => input.current?.focus());
    } catch (err) {
      setError((err as {status?:number}).status===400 ? (err as Error).message : "Couldn’t send. Your message is still here.");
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
            {forum
              ? "Track members · Guide answers questions"
              : community
              ? "Shared chat · Guide answers questions"
              : "Task members and admins · Guide answers shared questions"}
          </p>
        </div>
        {forum && loaded && <button type="button" className="guide-toggle" aria-expanded={welcome} onClick={toggleGuide}><Sparkles size={15}/> Guide</button>}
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
      {featured&&<a className="campaign-pin" href={featured.href}>
        <Pin aria-hidden size={17}/><span><strong>Pinned · {featured.title}</strong><small>{featured.summary}</small></span>
        <b>View →</b>
      </a>}
      {forum && loaded && welcome && <aside className="track-welcome">
        <strong>Welcome to {title(room)}!</strong>
        <p>I’m Vetella’s automated guide. Try this week’s question with the group.</p>
        <p>{starters[task]?.[Math.floor((Date.now()+3*3600000-4*86400000)/604800000)%3]}</p>
        <p>Ask a question here without tagging me. {groq && "Use @groq for optional personal coaching."} Allow 15 seconds between questions.</p>
        {["equipment","courses","sample"].map(topic=><button key={topic} type="button" disabled={!!draft.trim()||!!file||posting} onClick={()=>{
          setDraft("@guide "+topic);toggleGuide();input.current?.focus();
        }}>{topic}</button>)}
        {groq && <button type="button" disabled={!!draft.trim()||!!file||posting} onClick={()=>{setDraft("@groq ");toggleGuide();input.current?.focus()}}>Ask AI</button>}
        <button type="button" onClick={toggleGuide}>Close</button>
      </aside>}
      {forum && (!featured || !!trackPins?.length) && (
        <details className="chat-pins" open={!featured && !welcome && !!trackPins?.length}>
          <summary><Pin size={15} /> {trackPins?.length ? trackPins.length + " open " + (trackPins.length === 1 ? "task" : "tasks") + " in this track" : "No open tasks in this track yet"}</summary>
          {trackPins?.map((p) => (
            <a key={p.id} href={p.href}>
              <strong>{p.title}</strong>
              <small>{p.upcoming ? "Upcoming · reserve early" : "Open now"} · {p.summary}</small>
            </a>
          ))}
          <a href="/workspace/tracks">Your track page · equipment and sample</a>
        </details>
      )}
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
              {!m.mine && !m.admin && <Person name={m.author} photo={m.photo} />}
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
                {m.file && <ChatFile file={m.file} task={task} id={m.id} api={api}/> }
                {m.text!==m.file?.name && <p>{m.text}</p>}
                <time dateTime={m.date}>{clock(m.date)}</time>
              </article>
              <button
                aria-label={"Reply to " + m.author}
                disabled={posting || ((!!draft.trim() || !!file || reading) && privacy !== m.private)}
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
                Task members ▾
              </>
            )}
          </button>
        )}
        {file && <PendingFile file={file} remove={()=>{setFile(undefined);setError("")}} disabled={posting || reading}/>}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <input hidden ref={picker} type="file" accept={accept} onChange={e=>{
            const selected=e.target.files?.[0];
            e.target.value="";
            if(selected)void choose(selected);
          }}/>
          {task!=="true-face-2026"&&<button type="button" className="attach" aria-label="Attach photo or file" title="Attach photo or file (2 MB)" disabled={posting||reading} onClick={()=>picker.current?.click()}>
            {reading?<LoaderCircle className="animate-spin"/>:<Paperclip size={21}/>}
          </button>}
          <textarea
            aria-label="Message"
            placeholder={file ? "Add a caption…" : privacy ? "Private message to admins…" : task==="true-face-2026"?"Ask here · Photos only in Train Plex":"Message"}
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
            disabled={!loaded || posting || reading || (!file && !draft.trim())}
          >
            {posting?<LoaderCircle className="animate-spin"/>:<Send size={20} />}
          </button>
        </form>
      </footer>
    </>
  );
}

