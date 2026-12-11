import {
  RefreshCw,
  MessageCircle,
  Share2,
  Link2,
  ExternalLink,
  Send,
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
  instructions?: string;
  url?: string;
  active: boolean;
  application?: { status: string; feedback?: string };
  share: boolean;
  refer: boolean;
  progress?: { status: string; note: string };
  editable: boolean;
  deliveries: Delivery[];
  remaining: { title: string; url: string; label: string }[];
  approval: boolean;
  questions: Question[];
  discussion: boolean;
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
  const approved = t.application?.status === "Approved";
  return (
    <section className="work-row">
      <h2>{t.remaining.length ? "Required training" : "Eligibility"}</h2>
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
function Discussion({ task }: { task: Detail }) {
  return (
    <details
      className="work-row task-discussion"
      data-discussion={task.id}
      open={task.discussion}
    >
      <summary>
        <MessageCircle size={18} /> Workspace discussion
      </summary>
      <div className="discussion-body">
        <p data-chat-status="" aria-live="polite" />
        <div data-chat-page="">
          <button
            className="button outline"
            data-chat-refresh=""
            aria-label="Refresh messages"
            title="Refresh messages"
          >
            <RefreshCw size={18} />
          </button>
        </div>
        <ol className="discussion-messages" data-chat-feed="" />
        <form data-chat-form="">
          <div data-chat-reply="" hidden />
          <label>
            Message
            <textarea name="text" required rows={3} maxLength={2000} />
          </label>
          <label data-chat-audience="">
            Audience
            <select name="visibility">
              <option value="shared">Everyone in this discussion</option>
              <option value="private">Only me and Vetella admins</option>
            </select>
          </label>
          <button className="button primary" type="submit">
            <Send size={17} /> Send
          </button>
        </form>
      </div>
    </details>
  );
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
      {j.chat && <Discussion task={t} />}
      {!t.active ? (
        <Apply task={t} />
      ) : (
        <>
          <section className="work-row">
            <h2>Your progress</h2>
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
              <h2>{d.key ? "Revise submission " + d.number : "Submit work"}</h2>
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
          <h2>Invite others</h2>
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
          {t.refer && (
            <div className="referral-share">
              <button className="button outline" data-action={"refer:" + t.id}>
                <Link2 size={16} />
                Referral link
              </button>
              <label data-referral-link="" hidden>
                Referral link
                <input type="url" readOnly />
              </label>
              <p data-referral-status="" aria-live="polite" />
            </div>
          )}
        </section>
      )}
    </div>
  );
}
export function Profile({
  person: p,
  role,
  skills,
  email,
}: {
  person: Record<string, string>;
  role: string;
  skills: string[];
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
      <form className="work-row" data-form="profile">
        <h2>Personal details</h2>
        <p>{email}</p>
        {field("name", "Full name", 80, true)}
        {role === "contributor" ? (
          <>
            <label>
              Primary specialty
              <select name="skill" defaultValue={p.skill || ""}>
                <option value="">Choose a specialty</option>
                {skills.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            {field("languages", "Working languages", 160)}
            <label>
              Availability
              <select defaultValue={p.availability || ""} name="availability">
                <option value="">Choose availability</option>
                <option>Open to work</option>
                <option value="Limited">Limited availability</option>
                <option>Unavailable</option>
              </select>
            </label>
            {field("country", "Country", 80, true)}
            {field("region", "State, province or region", 100, true)}
            <fieldset>
              <legend>Payment details (optional)</legend>
              {field("mobileMoneyNumber", "Mobile money number", 40)}
              {field("paymentAccountName", "Bank account name", 100)}
              {field("paymentAccountNumber", "Bank account number", 60)}
            </fieldset>
          </>
        ) : (
          <>
            {role === "client" && field("organisation", "Organisation", 100)}
            {field("jobTitle", "Job title", 100)}
          </>
        )}
        <button type="submit" className="button primary">
          Save profile
        </button>
      </form>
      <div className="work-row work-row-actions">
        <button className="button outline" data-action="app-icon">
          App icon
        </button>
        <button className="button outline" data-action="logout">
          Sign out
        </button>
      </div>
    </div>
  );
}
