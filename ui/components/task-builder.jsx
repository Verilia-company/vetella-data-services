"use client";
import { useEffect, useMemo, useState } from "react";
import { tracks, taskTrack } from "../../public/assets/tracks.js";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Mic,
  Video,
  Camera,
  Scan,
  Languages,
  AudioLines,
  Speech,
  ClipboardList,
  SlidersHorizontal,
  Star,
  Plus,
  X,
  Trash2,
  ArrowUp,
  ArrowDown,
  Eye,
  Users,
  Wallet,
  Layers,
  FileText,
} from "lucide-react";
import {
  templates,
  ruleOptions,
  profileMatch,
  projection,
} from "../../public/assets/task-plan";
import {
  taskMoney,
  taskCurrencies,
  billingOptions,
  taskCurrency,
} from "../../public/assets/task-terms";
import {
  questionFields,
  questionTypes,
  isChoice,
} from "../../public/assets/eligibility-questions";

const icons = [
  Mic,
  Video,
  Camera,
  Scan,
  AudioLines,
  Languages,
  Star,
  Speech,
  ClipboardList,
  SlidersHorizontal,
];
const steps = ["Task details", "Eligibility", "Delivery", "Pricing", "Review"];
const stepIcons = [FileText, Users, Layers, Wallet, Eye];
const move = (list, i, j) => {
  const next = [...list];
  next.splice(j, 0, ...next.splice(i, 1));
  return next;
};
function Questions({ items, onChange }) {
  return (
    <div className="tb-group">
      <h3>Screening questions</h3>
      {items.map((q, i) => {
        const set = (patch) =>
          onChange(items.map((v, n) => (i === n ? { ...v, ...patch } : v)));
        const options = q.options || [];
        return (
          <article className="tb-question" key={i}>
            <div className="tb-row">
              <strong>Question {i + 1}</strong>
              <button
                aria-label="Move up"
                disabled={!i}
                onClick={() => onChange(move(items, i, i - 1))}
              >
                <ArrowUp />
              </button>
              <button
                aria-label="Move down"
                disabled={i === items.length - 1}
                onClick={() => onChange(move(items, i, i + 1))}
              >
                <ArrowDown />
              </button>
              <button
                aria-label="Remove question"
                onClick={() => onChange(items.filter((_, n) => n !== i))}
              >
                <Trash2 />
              </button>
            </div>
            <input
              aria-label="Question"
              placeholder="Ask a question"
              maxLength={300}
              value={q.prompt}
              onChange={(e) => set({ prompt: e.target.value })}
            />
            <select
              aria-label="Answer type"
              value={q.type}
              onChange={(e) =>
                set({
                  type: e.target.value,
                  options: options.length ? options : ["", ""],
                  pass: undefined,
                })
              }
            >
              {Object.entries(questionTypes).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <label className="tb-check">
              <input
                type="checkbox"
                checked={q.required}
                onChange={(e) =>
                  set({ required: e.target.checked, pass: undefined })
                }
              />
              Required
            </label>
            {isChoice(q.type) && (
              <>
                {options.map((v, j) => (
                  <div className="tb-row" key={j}>
                    <input
                      placeholder={"Option " + (j + 1)}
                      aria-label={"Option " + (j + 1)}
                      maxLength={150}
                      value={v}
                      onChange={(e) =>
                        set({
                          options: options.map((x, n) =>
                            n === j ? e.target.value : x,
                          ),
                          pass: undefined,
                        })
                      }
                    />
                    <button
                      disabled={options.length <= 2}
                      aria-label="Remove option"
                      onClick={() =>
                        set({
                          options: options.filter((_, n) => n !== j),
                          pass: undefined,
                        })
                      }
                    >
                      <X />
                    </button>
                  </div>
                ))}
                <button
                  disabled={options.length >= 12}
                  onClick={() => set({ options: [...options, ""] })}
                >
                  + Add option
                </button>
                {q.type !== "checkboxes" && q.required && (
                  <label>
                    Qualifying answer
                    <select
                      value={q.pass ?? ""}
                      onChange={(e) =>
                        set({ pass: e.target.value || undefined })
                      }
                    >
                      <option value="">Accept any answer</option>
                      {options.map(
                        (x, n) =>
                          x.trim() && <option key={n}>{x.trim()}</option>,
                      )}
                    </select>
                  </label>
                )}
              </>
            )}
          </article>
        );
      })}
      <button
        className="tb-add"
        disabled={items.length >= 12}
        onClick={() =>
          onChange([
            ...items,
            { type: "short", prompt: "", required: true, options: [] },
          ])
        }
      >
        <Plus /> Add question
      </button>
    </div>
  );
}

function Rules({ rules, change }) {
  const [key, setKey] = useState("");
  const keys = Object.keys(ruleOptions).filter((k) => !rules[k]);
  return (
    <div className="tb-group">
      <h3>Profile filters</h3>
      <p>
        Any listed option matches within a filter. All required filters must
        match.
      </p>
      {Object.entries(rules).map(([k, r]) => {
        const [title, values] = ruleOptions[k];
        const set = (patch) => change({ ...rules, [k]: { ...r, ...patch } });
        return (
          <article className="tb-question" key={k}>
            <div className="tb-row">
              <strong>{title}</strong>
              <button
                aria-label={"Remove " + title}
                onClick={() =>
                  change(
                    Object.fromEntries(
                      Object.entries(rules).filter(([id]) => id !== k),
                    ),
                  )
                }
              >
                <Trash2 />
              </button>
            </div>
            <div className="tb-pair">
              <select
                aria-label={title + " priority"}
                value={r.mode}
                onChange={(e) => set({ mode: e.target.value })}
              >
                <option value="required">Required</option>
                <option value="preferred">Preferred</option>
              </select>
              <select
                aria-label={"Add " + title}
                value=""
                onChange={(e) => set({ values: [...r.values, e.target.value] })}
              >
                <option value="" disabled>
                  Choose…
                </option>
                {values
                  .filter((v) => !r.values.includes(v))
                  .map((v) => (
                    <option key={v}>{v}</option>
                  ))}
              </select>
            </div>
            <div className="tb-chips">
              {r.values.map((v) => (
                <button
                  key={v}
                  onClick={() =>
                    set({ values: r.values.filter((x) => x !== v) })
                  }
                >
                  {v}
                  <X />
                </button>
              ))}
            </div>
          </article>
        );
      })}
      {keys.length > 0 && (
        <select
          aria-label="Add profile filter"
          value={key}
          onChange={(e) => {
            change({
              ...rules,
              [e.target.value]: { mode: "required", values: [] },
            });
            setKey("");
          }}
        >
          <option disabled value="">
            ＋ Add a filter
          </option>
          {keys.map((k) => (
            <option key={k} value={k}>
              {ruleOptions[k][0]}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
function Preview({ t, model, stats }) {
  const cost = projection({...t, stage:model.task?.stage});
  const money = (v) => (v == null ? "Unset" : taskMoney(v, t.currency));
  return (
    <>
      <article className="tb-preview">
        <small>Contributor preview</small>
        <h3>{t.title || "Untitled task"}</h3>
        <strong>
          {(t.upcoming || model.task?.stage) && t.payPending ? "Pay to be confirmed" : Number(t.reward) ? money(t.reward) + " per approval" : "Unpaid"} ·{" "}
          {Number(t.submissionLimit) > 1
            ? t.submissionLimit + " submissions"
            : "One-off"}
        </strong>
        <p>{t.description || "Your summary will appear here."}</p>
        {t.skill && <p>{t.skill}</p>}
        {Object.entries(t.specs).map(
          ([k, v]) =>
            v && (
              <p key={k}>
                {k} · {v}
              </p>
            ),
        )}
        {t.submissionsClose && <p>Closes {t.submissionsClose} · Kampala</p>}
        {t.due && <p>Target {t.due}</p>}
        {t.criteria && <p>{t.criteria}</p>}
        {t.requiresApproval === "no" && (
          <>
            <p>{t.instructions}</p>
            {t.url && <p>Task materials ↗</p>}
          </>
        )}
        {model.courses
          .filter(([id]) => t.requirements.includes(id))
          .map(([id, title]) => (
            <p key={id}>{title}</p>
          ))}
        {t.questions.map((q, i) => (
          <p key={i}>
            {i + 1}. {q.prompt}
          </p>
        ))}
        <b>{t.requiresApproval === "yes" ? "Apply to join" : "Start task"} →</b>
      </article>
      <article className="tb-stats">
        <h3>Estimated reach</h3>
        <strong>{stats.ready} eligible</strong>
        <p>
          {stats.missing} incomplete profiles · {stats.training} need training
        </p>
        <p>Before screening, capacity limits and manual review.</p>
      </article>
      <article className="tb-stats">
        <h3>Projected margin</h3>
        <p>
          {cost.count} approvals · {cost.contributors} contributors
        </p>
        {Object.entries({
          "Client billing": cost.gross,
          "Contributor base pay": cost.shares,
          ...(cost.early ? {"Early bonuses":cost.early} : {}),
          "Referral rewards": cost.fees,
          "QA cost": cost.qa,
          "Vetella retains": cost.retained,
        }).map(([label, v]) => (
          <div className="tb-row" key={label}>
            <span>{label}</span>
            <b>{money(v)}</b>
          </div>
        ))}
        {cost.margin != null && (
          <strong>{cost.margin.toFixed(1)}% margin</strong>
        )}
        {cost.retained < 0 && <p role="alert">Costs exceed client billing.</p>}
        {!!cost.early && <p>Includes the 10% early bonus on every approval.</p>}
        <p>
          Assumes all work is approved and referred at 10%. Without a target, we
          use the per-person limit for each available place, or one person if
          uncapped.
        </p>
      </article>
    </>
  );
}
function initial(model) {
  const s = model.source
    ? {
        ...model.source,
        title: ("Copy of " + model.source.title).slice(0, 100),
        assignee: "",
        projectId: "",
        submissionsOpen: "",
        submissionsClose: "",
        due: "",
      }
    : model.task || {};
  return {
    upcoming: !!s.upcoming,
    track: s.track || "",
    earlyBonus: s.earlyBonus !== false,
    payPending: !!s.payPending,
    title: s.title || "",
    description: s.description || "",
    instructions: s.instructions || "",
    url: s.url || "",
    template: s.template || (s.id ? "Custom" : ""),
    specs: s.specs || {},
    skill: s.skill || "",
    projectId: s.projectId || "",
    assignee: s.assignee || "",
    requirements: model.requirements,
    rules: s.rules || {},
    questions: (s.questions || []).map(questionFields),
    criteria: s.criteria || "",
    requiresApproval: s.id && !s.requiresApproval ? "no" : "yes",
    submissionLimit: s.submissionLimit ?? 1,
    peopleCap: s.peopleCap ?? "",
    deliveryCap: s.deliveryCap ?? "",
    submissionsOpen: s.submissionsOpen || "",
    submissionsClose: s.submissionsClose || "",
    due: s.due || "",
    reward: s.reward ?? "",
    currency: s.id ? taskCurrency(s) : "USD",
    billingBasis: s.billing?.basis || "submission",
    billingRate: s.billing?.rate ?? "",
    qaCost: s.qaCost ?? "",
  };
}
export default function TaskBuilder({ model }) {
  const s = model.task || {};
  const key =
    "vetella:task:v1:" +
    model.email +
    ":" +
    (s.id || (model.source ? "copy/" + model.source.id : "new"));
  const [draft] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(key));
      if (saved && saved.version === s.updated) return saved;
    } catch {}
    return null;
  });
  const [t, update] = useState(() => draft?.data || initial(model));
  const [step, go] = useState(draft?.step ?? 0);
  const [busy, lock] = useState(false),
    [error, warn] = useState(""),
    [saved, setSaved] = useState(draft ? "Restored this tab" : "");
  const [dirty, mark] = useState(!!draft || !!model.source);
  function set(patch) {
    update((prev) => ({ ...prev, ...patch }));
    warn("");
    mark(true);
  }
  useEffect(() => {
    if (!dirty) return;
    try {
      sessionStorage.setItem(
        key,
        JSON.stringify({ version: s.updated, data: t, step }),
      );
      setSaved("Saved in this tab");
    } catch {
      setSaved("Autosave unavailable");
    }
  }, [dirty, key, t, step, s.updated]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);
  const stats = useMemo(() => {
    const out = { ready: 0, missing: 0, training: 0 };
    for (const person of model.contributors) {
      if (t.assignee && t.assignee !== person.email) continue;
      const fit = profileMatch(t.rules, person);
      if (fit.failed.length) continue;
      if (fit.missing.length) out.missing++;
      else if (t.requirements.length && !model.ready(person, t.requirements))
        out.training++;
      else out.ready++;
    }
    return out;
  }, [model, t.rules, t.assignee, t.requirements]);
  const field = (k, title, props = {}) => {
    const config = {
      name: k,
      value: t[k],
      onChange: (e) => set({ [k]: e.target.value }),
      ...props,
    };
    return (
      <label>
        {title}
        {props.rows ? <textarea {...config} /> : <input {...config} />}
      </label>
    );
  };
  const select = (k, title, options, disabled = false) => (
    <label>
      {title}
      <select
        name={k}
        value={t[k]}
        disabled={disabled}
        onChange={(e) => set({ [k]: e.target.value })}
      >
        {options.map(([v, label]) => (
          <option key={v} value={v}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
  const count = { type: "number", min: 1, max: 999999, inputMode: "numeric" };
  const amount = {
    type: "number",
    min: 0,
    max: 99999999,
    step: t.currency === "USD" ? 0.01 : 1,
    inputMode: "decimal",
  };
  function validate(n) {
    if (n === 0) {
      if (
        !t.template ||
        !t.title.trim() ||
        !t.skill.trim() ||
        !t.description.trim() ||
        !t.instructions.trim()
      )
        return "Choose a template and complete the title, specialty, summary and instructions.";
      if (
        t.url &&
        !/^https?:\/\/[^\s]+$/i.test(t.url) &&
        t.url !== "/resources/annotation-checklist"
      )
        return "Enter a complete materials link.";
    }
    if (n === 1) {
      if (Object.values(t.rules).some((r) => !r.values.length))
        return "Choose at least one value in each filter.";
      for (const q of t.questions) {
        if (!q.prompt.trim()) return "Enter the question text.";
        if (isChoice(q.type)) {
          const values = q.options.map((v) => v.trim());
          if (values.some((v) => !v) || new Set(values).size !== values.length)
            return "Give every choice a different, non-empty label.";
        }
      }
    }
    if (n === 2) {
      if (
        t.assignee &&
        (+t.peopleCap > 1 || +t.deliveryCap > +t.submissionLimit)
      )
        return "This task has one assignee. Reduce the targets or change visibility.";
      if (
        !t.submissionLimit ||
        [t.submissionLimit, t.peopleCap, t.deliveryCap].some(
          (v) => v !== "" && (!Number.isInteger(+v) || +v < 1 || +v > 999999),
        ) ||
        +t.submissionLimit > 100
      )
        return "Use positive whole numbers and up to 100 submissions per person.";
      if (
        t.submissionsOpen &&
        t.submissionsClose &&
        t.submissionsOpen > t.submissionsClose
      )
        return "The closing date must follow the opening date.";
      if (
        t.peopleCap &&
        t.deliveryCap &&
        t.peopleCap * t.submissionLimit < t.deliveryCap
      )
        return "Increase capacity to meet the delivery target.";
    }
    if (n === 3) {
      if (t.reward === "" && !(t.upcoming || s.stage))
        return "Enter contributor pay or use 0 for unpaid work.";
      if (
        [t.reward, t.qaCost, t.billingRate].some(
          (v) =>
            v !== "" &&
            (!(t.currency === "USD" ? /^\d+(\.\d{1,2})?$/ : /^\d+$/).test(
              String(v),
            ) ||
              +v > 99999999),
        )
      )
        return "Check amounts and currency precision.";
    }
    if (n === 4 && (t.upcoming || s.stage) && !t.payPending && !(Number(t.reward) > 0))
      return "Enter the contributor pay on the Pay step, or choose Pay to be confirmed.";
  }
  async function advance(publish = false) {
    for (let i = 0; i <= step; i++) {
      const problem = validate(i);
      if (problem) {
        go(i);
        warn(problem);
        return;
      }
    }
    if (step < 4) {
      go(step + 1);
      warn("");
      return;
    }
    lock(true);
    try {
      await model.save({ ...t, reward: t.reward === "" ? "0" : t.reward, id: s.id ?? "", expected: s.updated, publish });
      try {
        sessionStorage.removeItem(key);
      } catch {}
    } catch (e) {
      warn(e.message);
      lock(false);
    }
  }
  const Icon = stepIcons[step];
  return (
    <div className="tb">
      <header>
        <div className="tb-row">
          <button
            disabled={busy}
            onClick={() => {
              if (step) {
                go(step - 1);
                warn("");
              } else model.close();
            }}
            aria-label="Back"
          >
            <ArrowLeft />
          </button>
          <strong>
            {s.id ? "Edit task" : model.source ? "Duplicate task" : "New task"}
          </strong>
          <small>{saved}</small>
          <button disabled={busy} aria-label="Close" onClick={model.close}>
            <X />
          </button>
        </div>
        <div className="tb-track">
          {steps.map((name, i) => (
            <button
              key={name}
              aria-label={name}
              aria-current={i === step ? "step" : undefined}
              disabled={busy || i > step}
              onClick={() => {
                go(i);
                warn("");
              }}
              className={i <= step ? "on" : ""}
            />
          ))}
        </div>
      </header>
      <main>
        <section>
          <div className="tb-heading">
            <Icon />
            <div>
              <small>STEP {step + 1} OF 5</small>
              <h1>{steps[step]}</h1>
            </div>
          </div>
          {step === 0 && (
            <>
              <h3>Choose a template</h3>
              <div className="tb-grid">
                {Object.keys(templates).map((name, i) => {
                  const Tile = icons[i];
                  return (
                    <button
                      key={name}
                      aria-pressed={t.template === name}
                      onClick={() => {
                        if (name !== t.template)
                          set({
                            template: name,
                            skill: name === "Custom" ? "" : name,
                            specs: {},
                          });
                      }}
                    >
                      <Tile />
                      {name}
                      {t.template === name && <Check />}
                    </button>
                  );
                })}
              </div>
              {t.template && (
                <>
                  {field("title", "Task title", {
                    maxLength: 100,
                    placeholder: "Give your task a short name",
                  })}
                  {field("skill", "Specialty", {
                    list: "tb-specialties",
                    maxLength: 80,
                    placeholder: "Choose or type a specialty",
                  })}
                  <datalist id="tb-specialties">
                    {model.specialties.map((v) => (
                      <option key={v} value={v} />
                    ))}
                  </datalist>
                  {select("track", "Track forum", [
                    ["", "Automatic · " + (tracks.find((x) => x.id === taskTrack({ ...t, track: "" }))?.title || "none")],
                    ...tracks.map((x) => [x.id, x.title]),
                    ["none", "No track"],
                  ])}
                  {select("projectId", "Client project", [
                    ["", "Independent task"],
                    ...model.projects.map((p) => [p.id, p.title]),
                  ])}
                  {field("description", "Summary", {
                    rows: 3,
                    maxLength: 300,
                    placeholder: "What will contributors do?",
                  })}
                  {field("instructions", "Instructions", {
                    rows: 5,
                    maxLength: 4000,
                    placeholder:
                      "Steps, quality checks and how to deliver the work",
                  })}
                  {field("url", "Materials link (optional)", {
                    type: "url",
                    maxLength: 1600,
                    placeholder: "https://",
                  })}
                </>
              )}
            </>
          )}
          {step === 1 && (
            <>
              {select("assignee", "Visible to", [
                ["", "All contributors"],
                ...model.contributors.map((p) => [
                  p.email,
                  p.name + " · " + p.email,
                ]),
              ])}
              {select("requiresApproval", "Access after checks", [
                ["yes", "Admin approval"],
                ["no", "Start automatically"],
              ])}
              <Rules rules={t.rules} change={(rules) => set({ rules })} />
              <details>
                <summary>
                  Required training · {t.requirements.length}
                  <ChevronDown />
                </summary>
                {model.courses.map(([v, text]) => (
                  <label className="tb-check" key={v}>
                    <input
                      type="checkbox"
                      checked={t.requirements.includes(v)}
                      onChange={(e) =>
                        set({
                          requirements: e.target.checked
                            ? [...t.requirements, v]
                            : t.requirements.filter((x) => x !== v),
                        })
                      }
                    />
                    {text}
                  </label>
                ))}
              </details>
              {field("criteria", "Additional criteria (optional)", {
                rows: 2,
                maxLength: 2000,
                placeholder: "Displayed to applicants. Review manually.",
              })}
              <Questions
                items={t.questions}
                onChange={(questions) => set({ questions })}
              />
              <div className="tb-mobile">
                <strong>{stats.ready} eligible</strong>
                <p>
                  {stats.training} need training · {stats.missing} incomplete
                  profiles. Before screening and capacity limits.
                </p>
              </div>
            </>
          )}
          {step === 2 && (
            <>
              {templates[t.template].length > 0 && (
                <div className="tb-group">
                  <h3>{t.template} specifications</h3>
                  {templates[t.template].map((k) => (
                    <label key={k}>
                      {k} (optional)
                      <input
                        maxLength={160}
                        value={t.specs[k] || ""}
                        onChange={(e) =>
                          set({ specs: { ...t.specs, [k]: e.target.value } })
                        }
                      />
                    </label>
                  ))}
                </div>
              )}
              <div className="tb-pair">
                {field("peopleCap", "Contributor limit", {
                  ...count,
                  placeholder: "Unlimited",
                })}
                {field("deliveryCap", "Delivery target", {
                  ...count,
                  placeholder: "Unlimited",
                })}
              </div>
              {field("submissionLimit", "Submissions per person", {
                ...count,
                max: 100,
              })}
              <p>
                Use 1 for one-off tasks. Pending and approved submissions occupy
                slots. Revisions reuse the original slot.
              </p>
              <h3>Schedule · Kampala time</h3>
              {field("submissionsOpen", "Opens (optional)", { type: "date" })}
              {field(
                "submissionsClose",
                "Last day for new submissions (optional)",
                { type: "date" },
              )}
              {field("due", "Target date (optional)", { type: "date" })}
              <p>
                The target is a reminder. Only the closing date stops new
                submissions.
              </p>
            </>
          )}
          {step === 3 && (
            <>
              {select(
                "currency",
                "Currency",
                Object.entries(taskCurrencies),
                model.locked,
              )}
              {model.locked && (
                <p>Currency is locked because work has started.</p>
              )}
              {field(
                "reward",
                "Contributor pay per approval (" + t.currency + ")",
                { ...amount, placeholder: "0 for unpaid tasks" },
              )}
              {select("billingBasis", "Client billing", billingOptions)}
              {field("billingRate", "Client rate (" + t.currency + ")", {
                ...amount,
                placeholder: "Unknown",
              })}
              {field(
                "qaCost",
                "Estimated QA per approval (" + t.currency + ")",
                { ...amount, placeholder: "0" },
              )}
              <p>
                Client pricing and QA estimates are private. Updated rates apply
                to future submissions.
              </p>
            </>
          )}
          {step === 4 && (
            <>
              <h3>Check before publishing</h3>
              {s.status!=="published" && !s.stage && <label className="tb-review">
                <input type="checkbox" checked={!!t.upcoming} onChange={e=>set({upcoming:e.target.checked})}/>
                <span>Post as upcoming<small>Unconfirmed · free reservations. Use a public summary without client details. Set a contributor cap to limit reservations.</small></span>
              </label>}
              {(t.upcoming || s.stage) && s.stage !== "Confirmed" && s.stage !== "Closed" && <>
                <label className="tb-review">
                  <input type="checkbox" checked={t.earlyBonus} disabled={!!s.stage && s.reserved > 0 && s.earlyBonus !== false} onChange={e=>set({earlyBonus:e.target.checked})}/>
                  <span>10% early bonus<small>{!!s.stage && s.reserved > 0 && s.earlyBonus !== false ? "Locked on: people have reserved with this bonus." : "Early contributors earn 10% extra on approved pilot and production work. Turn off to pay the base rate only."}</small></span>
                </label>
                <label className="tb-review">
                  <input type="checkbox" checked={t.payPending} disabled={!!s.stage && !s.payPending} onChange={e=>set({payPending:e.target.checked})}/>
                  <span>Pay to be confirmed<small>{!!s.stage && !s.payPending ? "Pay is confirmed and can’t be reopened." : "Open reservations before the rate is agreed. Any pay you entered shows as an estimate. Untick this in Edit terms to confirm the rate; everyone who reserved is notified. Production can’t start until pay is confirmed."}</small></span>
                </label>
              </>}
              {steps.slice(0, 4).map((label, i) => (
                <button key={i} className="tb-review" onClick={() => go(i)}>
                  <span>
                    {label}
                    <small>
                      {
                        [
                          t.template +
                            " · " +
                            (model.projects.find((p) => p.id === t.projectId)
                              ?.title || "Independent"),
                          (t.assignee || "All contributors") +
                            " · " +
                            Object.keys(t.rules).length +
                            " filters · " +
                            t.questions.length +
                            " questions",
                          (t.peopleCap || "Unlimited") +
                            " places · " +
                            (t.deliveryCap || "No fixed") +
                            " target",
                          ((t.upcoming || s.stage) && t.payPending
                            ? "Pay to be confirmed" + (Number(t.reward) ? " · est. " + taskMoney(t.reward, t.currency) : "")
                            : taskMoney(t.reward || 0, t.currency) + " per approval") +
                            ((t.upcoming || s.stage) ? (t.earlyBonus ? " + 10% early bonus" : " · no early bonus") : ""),
                        ][i]
                      }
                    </small>
                  </span>
                  <ArrowRight />
                </button>
              ))}
              <details>
                <summary>
                  Work instructions
                  <ChevronDown />
                </summary>
                <p>{t.instructions}</p>
                <p>{t.url}</p>
              </details>
              {stats.ready === 0 && (
                <p role="alert">
                  No current contributors meet all profile and training filters.
                </p>
              )}
              {s.status === "published" && (
                <p>Saving changes updates this published task immediately.</p>
              )}
            </>
          )}
          {(step === 4 || step === 3) && (
            <div className={"tb-mobile " + (step === 3 ? "pricing-only" : "")}>
              <Preview t={t} model={model} stats={stats} />
            </div>
          )}
          {dirty && (
            <button
              className="tb-reset"
              onClick={() => {
                if (confirm("Discard changes saved in this tab?")) {
                  try {
                    sessionStorage.removeItem(key);
                  } catch {}
                  mark(false);
                  update(initial(model));
                  go(0);
                  setSaved("");
                  warn("");
                }
              }}
            >
              Discard local changes
            </button>
          )}
        </section>
        <aside>
          <Preview t={t} model={model} stats={stats} />
        </aside>
      </main>
      <footer>
        {error && <p role="alert">{error}</p>}
        <div className="tb-row">
          {step === 4 && s.status !== "published" ? (
            <button disabled={busy} onClick={() => advance(false)}>
              Save draft
            </button>
          ) : (
            <button
              disabled={busy}
              onClick={() => {
                if (step) {
                  go(step - 1);
                  warn("");
                } else model.close();
              }}
            >
              {step ? "Back" : "Close"}
            </button>
          )}
          <button
            disabled={busy}
            className="tb-next"
            onClick={() => advance(step === 4)}
          >
            {busy
              ? "Saving…"
              : step === 4
                ? s.status === "published"
                  ? "Save changes"
                  : t.upcoming ? "Open reservations" : "Publish task"
                : step === 3
                  ? "Review task"
                  : "Continue"}
            <ArrowRight />
          </button>
        </div>
      </footer>
    </div>
  );
}
