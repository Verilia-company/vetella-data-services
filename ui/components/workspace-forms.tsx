import {
  Save as SaveIcon,
  ImagePlus,
  LogOut,
  UserRound,
  ListChecks,
  CircleUser,
  Send,
  ChartNoAxesCombined,
  UserPlus,
  LockKeyhole,
  MessageCircle,
  Share2,

  ExternalLink,
} from "lucide-react";
type Question = {
  type: string;
  prompt: string;
  options: string[];
  required: boolean;
};
type Delivery = {
  key: string;
  number?: number;
  work: string;
  feedback?: string;
};
export type Detail = {
  id: string;
  title: string;
  description: string;
  criteria?: string;
  fit: {
    failed: string[];
    missing: string[];
    preferred: string[];
    eligible: boolean;
  };
  full: string;
  specs?: Record<string, string>;
  instructions?: string;
  url?: string;
  active: boolean;
  application?: { status: string; feedback?: string };
  share: boolean;
  refer: boolean;
  invited: boolean;
  progress?: { status: string; note: string };
  editable: boolean;
  deliveries: Delivery[];
  remaining: { title: string; url: string; label: string }[];
  approval: boolean;
  questions: Question[];
};
type Summary = {
  skill: string;
  reward: string;
  count: number;
  limit: number;
  window?: string;
  chat: boolean;
  due?: string;
  status: string;
};
function Answer({ question: q, index }: { question: Question; index: number }) {
  const name = "eligibility-" + index;
  const attrs = { "data-response": q.prompt, "data-response-name": name };
  const label = q.prompt + (q.required ? " *" : "");
  const multiple = q.type === "checkboxes";
  if (multiple || q.type === "choice")
    return (
      <fieldset {...attrs} data-multiple={multiple ? "" : undefined}>
        <legend>{label}</legend>
        {multiple && q.required && <p>Choose at least one option.</p>}
        {q.options.map((option) => (
          <label className="choice" key={option}>
            <input
              name={name}
              value={option}
              type={multiple ? "checkbox" : "radio"}
              required={!multiple && q.required}
            />
            {option}
          </label>
        ))}
      </fieldset>
    );
  return (
    <label {...attrs}>
      {label}
      {q.type === "dropdown" ? (
        <select required={q.required} name={name}>
          <option value="">Choose an answer</option>
          {q.options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      ) : q.type === "short" ? (
        <input name={name} required={q.required} maxLength={300} />
      ) : (
        <textarea rows={3} required={q.required} name={name} maxLength={2000} />
      )}
    </label>
  );
}
function Apply({ task: t }: { task: Detail }) {
  if (t.full)
    return (
      <section className="work-row">
        <h2>
          <LockKeyhole size={19} aria-hidden />
          At capacity
        </h2>
        <p>{t.full}</p>
      </section>
    );
  if (!t.fit.eligible)
    return (
      <section className="work-row">
        <h2>
          <CircleUser size={19} aria-hidden />
          Profile requirements
        </h2>
        {t.fit.failed.map((s) => (
          <p key={s}>Required · {s}</p>
        ))}
        {t.fit.missing.map((s) => (
          <p key={s}>Missing · {s}</p>
        ))}
        <a href="/workspace/profile" className="button outline">
          Review profile
        </a>
      </section>
    );
  const approved = t.application?.status === "Approved";
  return (
    <section className="work-row">
      <h2>
        <ListChecks size={19} aria-hidden />
        {t.remaining.length ? "Required training" : "Eligibility"}
      </h2>
      {t.criteria && <p className="work-text">{t.criteria}</p>}
      {t.remaining.length ? (
        t.remaining.map((r) => (
          <div key={r.title}>
            <p>{r.title}</p>
            <a className="button outline" href={r.url}>
              {r.label}
            </a>
          </div>
        ))
      ) : t.application?.status === "Pending" ? (
        <p>Vetella will review your application before you can start.</p>
      ) : approved || (!t.approval && !t.questions.length) ? (
        <button className="button primary" data-action={"start:" + t.id}>
          Start task
        </button>
      ) : (
        <form data-form="start">
          {t.application?.feedback && <p>{t.application.feedback}</p>}
          <input type="hidden" name="id" value={t.id} />
          {t.questions.map((q, i) => (
            <Answer key={i} question={q} index={i} />
          ))}
          <button type="submit" className="button primary">
            {t.approval ? "Apply for task" : "Submit answers and start"}
          </button>
        </form>
      )}
    </section>
  );
}
export function TaskChoices({id,active,paid,href}:{id:string;active:boolean;paid:boolean;href?:string}){
  return <div className="grid grid-cols-2 items-center gap-2 text-sm">
    {href ? <a href={href} className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#cdf36b] font-semibold text-[#102142]"><ListChecks size={17}/>{active?"Continue":"Contribute"}</a> :
      <button type="button" className="button primary" onClick={()=>document.getElementById("task-work")?.scrollIntoView({block:"start"})}><ListChecks size={17}/>{active?"Continue":"Contribute"}</button>}
    <button type="button" className="flex min-h-11 items-center justify-center gap-2 rounded-xl border font-semibold" data-action={"refer:"+id}><UserPlus size={17}/>Refer</button>
    <p className="col-span-2 text-xs text-soft">{paid?"Earn 10% per approval on this task.":"Unpaid task · No referral commission."}</p>
    <label data-referral-link="" className="col-span-2 min-w-0" hidden>
      Task referral link
      <input className="block w-full min-w-0 rounded-xl border p-2" type="url" readOnly onFocus={e=>e.target.select()}/>
    </label>
    <p className="col-span-2 text-xs text-soft empty:hidden" role="status" data-referral-status=""/>
  </div>
}

export function TaskDetail({
  task: t,
  job: j,
}: {
  task: Detail;
  job: Summary;
}) {
  return (
    <div data-task-detail={t.id} className="work-rows">
      <div className="work-row">
        <div className="row-top">
          <span className="row-meta">{j.skill}</span>
          <span className="state-tag">{j.status}</span>
        </div>
        <h2>{t.title}</h2>
        <p className="work-text">{t.description}</p>
        <p>
          <strong className="text-lime">{j.reward}</strong>
          {j.reward !== "Unpaid" ? " per approval" : ""} ·{" "}
          {j.limit === 1 ? "One-off" : j.limit + " submissions"}
          {j.due ? " · Target " + j.due : ""}
        </p>
        {j.window && <p>{j.window}</p>}
        {t.refer && <TaskChoices key={t.id} id={t.id} active={t.active} paid={j.reward!=="Unpaid"}/>}
        {Object.entries(t.specs ?? {}).map(([key, value]) => (
          <p key={key}>
            <strong>{key}</strong> · {value}
          </p>
        ))}
        {t.fit.preferred.length > 0 && (
          <p>{t.fit.preferred.length} preferred matches</p>
        )}
        {t.instructions && <p className="work-text">{t.instructions}</p>}
        {t.url && /^https?:\/\//i.test(t.url) && (
          <a
            href={t.url}
            target="_blank"
            rel="noopener"
            className="button outline"
          >
            Task materials <ExternalLink size={16} />
          </a>
        )}
      </div>
      {j.chat && (
        <a
          className="button primary"
          href={"/workspace/community?item=" + encodeURIComponent(t.id)}
        >
          <MessageCircle size={18} /> Open chat
        </a>
      )}
      <div id="task-work" className="scroll-mt-24">
        {t.invited && <div className="work-row">
          <p>Applying or starting shares your name and progress on this task with the referrer. Your pay stays the same.</p>
          <button type="button" className="button outline" data-action={"skip-invite:"+t.id}>Continue without referral</button>
        </div>}
      </div>
      {!t.active ? (
        <Apply task={t} />
      ) : (
        <>
          <section className="work-row">
            <h2>
              <ChartNoAxesCombined size={19} aria-hidden />
              Your progress
            </h2>
            <p>
              {j.count} of {j.limit} submitted
            </p>
            <progress
              className="w-full accent-lime"
              max={j.limit}
              value={j.count}
              aria-label="Submissions"
            />
            {t.editable && (
              <form data-form="task-status">
                <input type="hidden" name="task" value={t.id} />
                <label>
                  Status
                  <select
                    name="status"
                    defaultValue={t.progress?.status || "In progress"}
                  >
                    {["In progress", "Blocked", "Ready to submit"].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Note for admins (optional)
                  <textarea
                    name="note"
                    rows={2}
                    maxLength={1000}
                    defaultValue={t.progress?.note}
                  />
                </label>
                <button type="submit" className="button outline">
                  Save status
                </button>
              </form>
            )}
            {j.count > 0 && (
              <a href="/workspace/submissions">View submissions</a>
            )}
          </section>
          {t.deliveries.map((d) => (
            <form key={d.key} className="work-row" data-form="deliver">
              <h2>
                <Send size={19} aria-hidden />
                {d.key ? "Revise submission " + d.number : "Submit work"}
              </h2>
              {d.feedback && <p>{d.feedback}</p>}
              <input type="hidden" name="task" value={t.id} />
              <input type="hidden" name="submission" value={d.key} />
              <label>
                Work or delivery notes
                <textarea
                  name="work"
                  required
                  maxLength={6000}
                  rows={4}
                  data-task-draft={t.id}
                  defaultValue={d.work}
                />
              </label>
              <small data-draft-status="">
                Your draft saves on this device as you type.
              </small>
              <button type="submit" className="button primary">
                {d.key ? "Resubmit" : "Submit for review"}
              </button>
            </form>
          ))}
        </>
      )}
      {t.share && (
        <section className="work-row">
          <h2>
            <UserPlus size={19} aria-hidden />
            Share without referral
          </h2>
          <div className="share-link">
            <button
              className="button outline"
              data-share-link={
                "/workspace/tasks?item=" + encodeURIComponent(t.id)
              }
              data-share-title={t.title}
            >
              <Share2 size={16} />
              Share
            </button>
            <label data-share-fallback="" hidden>
              Link to copy
              <input type="url" readOnly />
            </label>
            <span data-share-status="" role="status" />
          </div>
        </section>
      )}
    </div>
  );
}
import dynamic from "next/dynamic";
import type { Contributor, Save } from "./contributor-profile";
const ContributorProfile = dynamic(() => import("./contributor-profile"), {
  loading: () => <p role="status">Opening profile…</p>,
});
export function Profile({
  adminEditor,
  person: p,
  role,
  saveSection,
  step,
  email,
}: {
  adminEditor?: React.ReactNode;
  person: Record<string, string>;
  role: string;
  saveSection?: Save;
  step?: string;
  email: string;
}) {
  const field = (
    name: string,
    label: string,
    maxLength: number,
    required = false,
  ) => (
    <label>
      {label}
      <input
        required={required}
        name={name}
        defaultValue={p[name] || ""}
        maxLength={maxLength}
        autoComplete={name === "name" ? "name" : "off"}
      />
    </label>
  );
  return (
    <div className="work-rows">
      {adminEditor ? adminEditor : role === "contributor" && saveSection ? (
        <ContributorProfile
          person={p as Contributor}
          email={email}
          save={saveSection}
          start={step}
        />
      ) : (
        <form className="work-row" data-form="profile">
          <h2>
            <UserRound size={19} aria-hidden />
            Personal details
          </h2>
          <p>{email}</p>
          {field("name", "Full name", 80, true)}
          {role === "client" && field("organisation", "Organisation", 100)}
          {field("jobTitle", "Job title", 100)}
          <button type="submit" className="button primary">
            <SaveIcon size={17} aria-hidden /> Save profile
          </button>
        </form>
      )}
      <div className="work-row work-row-actions">
        <button className="button outline" data-action="app-icon">
          <ImagePlus size={17} aria-hidden /> App icon
        </button>
        <button className="button outline" data-action="logout">
          <LogOut size={17} aria-hidden /> Sign out
        </button>
      </div>
    </div>
  );
}
