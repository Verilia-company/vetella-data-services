"use client";
import {readDraft,writeDraft,forgetDraft} from "../../public/assets/tab-drafts.js";

import { useState, useLayoutEffect, useRef, type FormEvent } from "react";
import {
  ArrowLeft,
  UserRound,
  MapPin,
  Languages,
  BriefcaseBusiness,
  GraduationCap,
  Headphones,
  Clock,
  Wallet,
  ChevronRight,
  Compass,
  CircleCheck,
  Plus,
  Trash2,
  Mic,
} from "lucide-react";
import {
  choices,
  languages,
  specialties,
  countries,
  completion,
} from "../../public/assets/profile-options.js";
import { regions } from "../../public/assets/profile-regions.js";

type Item = {
  name: string;
  proficiency?: string;
  level?: string;
  paid?: string;
};
export type Contributor = Record<string, unknown> & {
  name: string;
  country: string;
  languages?: string;
  skill?: string;
  languageRows?: Item[];
  skillRows?: Item[];
};
export type Save = (values: Record<string, unknown>) => Promise<Contributor>;
const icons = [
  UserRound,
  MapPin,
  Languages,
  BriefcaseBusiness,
  GraduationCap,
  Headphones,
  Clock,
  Wallet,
];
const hints = [
  "Your name and country of residence",
  "Choose a region and how we can reach you",
  "Add the languages you can work in",
  "Show your specialties and experience",
  "Tell us about your field of work or study",
  "Choose the equipment you can use",
  "Let us know when you can take on work",
  "Optional · You can add this before payment",
];

function Pick({
  label,
  name,
  options,
  value,
  required = false,
  onSelect,
}: {
  label: string;
  name: string;
  options: string[];
  value?: string;
  required?: boolean;
  onSelect?: (value: string) => void;
}) {
  return (
    <label>
      {label}
      <select
        name={name}
        required={required}
        defaultValue={value || ""}
        onChange={(e) => onSelect?.(e.target.value)}
      >
        <option value="">Select…</option>
        {value && !options.includes(value) && <option>{value}</option>}
        {options.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  );
}
function Levels({ p, linguistic, changed }: { p: Contributor; linguistic: boolean; changed:()=>void }) {
  const initial = linguistic
    ? (p.languageRows ??
      p.languages?.split(",").map((name) => ({ name: name.trim() })))
    : (p.skillRows ?? [{ name: p.skill || "" }]);
  const [rows, setRows] = useState<(Item & { key: number })[]>(
    (initial?.length ? initial : [{ name: "" }]).map((r, i) => ({
      ...r,
      key: i,
    })),
  );
  const previous = useRef(rows);
  useLayoutEffect(()=>{
    if(previous.current!==rows)changed();
    previous.current=rows;
  },[rows,changed]);
  const noun = linguistic ? "language" : "skill";
  return (
    <>
      {rows.map((row, index) => (
        <fieldset key={row.key} className="profile-entry">
          <legend>
            {index === 0 ? "Primary" : "Additional"} {noun}
          </legend>
          <Pick
            label={linguistic ? "Language" : "Specialty"}
            name="entry"
            options={linguistic ? languages : specialties}
            value={(linguistic ? languages : specialties).includes(row.name) ? row.name : ""}
            required
          />
          {linguistic ? (
            <Pick
              name="proficiency"
              label="Proficiency"
              options={choices.proficiency}
              value={row.proficiency}
              required
            />
          ) : (
            <>
              <Pick
                name="level"
                label="Experience level"
                options={choices.level}
                value={row.level}
                required
              />
              <Pick
                name="paid"
                label="Have you done paid work in this skill?"
                options={choices.paid}
                value={row.paid}
                required
              />
            </>
          )}
          <div className="flex flex-wrap gap-2">
            {index > 0 && (
              <button
                type="button"
                onClick={() => setRows([row, ...rows.filter((r) => r !== row)])}
              >
                Make primary
              </button>
            )}
            {rows.length > 1 && (
              <button
                type="button"
                aria-label={"Remove " + noun + " " + (index + 1)}
                onClick={() => setRows(rows.filter((r) => r !== row))}
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
        </fieldset>
      ))}
      {rows.length < 12 && (
        <button
          type="button"
          onClick={() =>
            setRows([
              ...rows,
              { name: "", key: Math.max(...rows.map((r) => r.key)) + 1 },
            ])
          }
        >
          <Plus size={17} /> Add {noun}
        </button>
      )}
    </>
  );
}
function Editor({
  section,
  email,
  p: original,
  save,
  close,
}: {
  section: string;
  email: string;
  p: Contributor;
  save: Save;
  close: (p?: Contributor) => void;
}) {
  const key=["profile",email,section,section==="location"?original.country:""];
  const [restored]=useState(()=>readDraft(key));
  const p: Contributor={...original,...restored};
  const formRef=useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const value = (key: string) => String(p[key] ?? "");
  const [contact, setContact] = useState(value("contact"));
  const [available, setAvailable] = useState(value("availability"));
  const [country, setCountry] = useState(value("country"));
  const pick = (
    key: keyof typeof choices,
    label: string,
    onSelect?: (v: string) => void,
  ) => (
    <Pick
      name={key}
      label={label}
      required={key==="contact" || key==="availability"}
      options={choices[key]}
      value={key === "contact" ? contact : value(key)}
      onSelect={onSelect}
    />
  );
  const text = (name: string, label: string, max = 80, required = false) => (
    <label>
      {label}
      <input
        name={name}
        maxLength={max}
        defaultValue={value(name)}
        required={required}
        autoComplete={
          name === "phone" ? "tel" : name === "name" ? "name" : "off"
        }
        type={name === "phone" ? "tel" : "text"}
      />
    </label>
  );
  const multi = (key: keyof typeof choices, label: string) => (
    <fieldset>
      <legend>{label}</legend>
      <div className="profile-chips">
        {choices[key].map((x) => (
          <label key={x}>
            <input
              type="checkbox"
              name={key}
              value={x}
              defaultChecked={Array.isArray(p[key]) && p[key].includes(x)}
            />
            <span>{x}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
  function collect(element:HTMLFormElement) {
    const form = new FormData(element);
    const input: Record<string, unknown> = {
      ...Object.fromEntries(form),
      section,
    };
    if (section === "location") input.country = p.country;
    if (section === "equipment" || section === "schedule")
      for (const key of section === "equipment"
        ? ["devices", "systems"]
        : ["days", "shifts"])
        input[key] = form.getAll(key);
    if (section === "languages" || section === "skills") {
      const language = section === "languages";
      input[language ? "languageRows" : "skillRows"] = form
        .getAll("entry")
        .map((name, i) =>
          language
            ? { name, proficiency: form.getAll("proficiency")[i] }
            : {
                name,
                level: form.getAll("level")[i],
                paid: form.getAll("paid")[i],
              },
        );
    }
    return input;
  }
  function backup(){
    if(!formRef.current)return;
    const values=collect(formRef.current);
    const safe=section==="payment"?{payout:values.payout}:values;
    if(!writeDraft(key,safe))setError("Draft unavailable. Save this section before leaving.");
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const input=collect(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const result=await save(input);
      forgetDraft(key);
      close(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save. Try again.");
      setBusy(false);
    }
  }
  return (
    <form ref={formRef} className="work-row" onChange={backup} onSubmit={submit}>
      {restored && <small role="status">Draft restored in this tab.</small>}
      {section === "basics" && (
        <>
          {text("name", "Full name", 80, true)}
          <Pick
            name="country"
            label="Country of residence"
            options={Object.keys(countries)}
            value={Object.hasOwn(countries,p.country) ? p.country : ""}
            required
            onSelect={setCountry}
          />
          {country !== original.country && (
            <div key={country}>
              {regions(country).length ? <Pick name="region" label="New region or district" options={regions(country)} value={restored?.country===country ? restored.region : ""} required/> :
                <label>New region<input name="region" maxLength={80} required/></label>}
              <label>New city or town<input name="city" defaultValue={restored?.country===country ? restored.city : ""} maxLength={80} required/></label>
            </div>
          )}
        </>
      )}
      {section === "location" && (
        <>
          {regions(p.country).length ? <Pick required
            name="region"
            label={
              "Region or district · " +
              (p.country || "Select your country in Basics")
            }
            options={regions(p.country)}
            value={regions(p.country).includes(value("region")) ? value("region") : ""}
          /> : text("region","Region or district",80,true)}
          {text("city", "City or town",80,true)}
          {pick("contact", "Preferred contact", setContact)}
          {text(
            "phone",
            "Phone with country code, e.g. +256…",
            26, true,
          )}
        </>
      )}
      {(section === "languages" || section === "skills") && (
        <Levels changed={backup} p={p} linguistic={section === "languages"} />
      )}
      {section === "background" && (
        <>
          {pick("education", "Highest education level")}
          {pick("industry", "Field of study or work")}
          {pick("occupation", "Current occupation")}
          {pick("experience", "Experience in this field")}
          {text("institution", "School or university (optional)", 120)}
        </>
      )}
      {section === "equipment" && (
        <>
          {multi("devices", "Available devices")}
          {multi("systems", "Operating systems (optional)")}
          {pick("connection", "Main internet connection")}
          {pick("camera", "Best camera resolution")}
          {pick("microphone", "Microphone")}
          {pick("quiet", "Access to a quiet recording space")}
        </>
      )}
      {section === "schedule" && (
        <>
          {pick("availability", "Availability", setAvailable)}
          <div className="grid gap-4" hidden={available === "Unavailable"}>
            {pick("hours", "Hours per week")}
            {multi("days", "Available days")}
            {multi("shifts", "Preferred times (local)")}
            {pick("start", "Earliest start")}
          </div>
        </>
      )}
      {section === "payment" && (
        <>
          <small>For privacy, only the payment method is saved in this tab.</small>
          {pick("payout", "Preferred payment method")}
          {text("mobileMoneyNumber", "Mobile money number", 40)}
          {text("paymentAccountName", "Bank account name", 100)}
          {text("paymentAccountNumber", "Bank account number", 60)}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="primary" type="submit" disabled={busy}>
        {busy ? "Saving…" : "Save section"}
      </button>
      <button type="button" disabled={busy} onClick={() => {forgetDraft(key);close();}}>
        Cancel
      </button>
    </form>
  );
}
export default function ContributorProfile({
  person,
  email,
  save,
  start,
}: {
  person: Contributor;
  email: string;
  save: Save;
  start?: string;
}) {
  const [p, setP] = useState(person),
    [step, setStep] = useState(start || ""),
    [notice, setNotice] = useState("");
  const progress = completion(p);
  const sections = [
    ...progress.sections,
    { id: "payment", title: "Payment details", done: false },
  ];
  const index = sections.findIndex((x) => x.id === step);
  function move(id: string) {
    setStep(id);
    setNotice("");
    window.scrollTo(0, 0);
    history.replaceState(
      history.state,
      "",
      "/workspace/profile" + (id ? "?step=" + id : ""),
    );
  }
  if (index >= 0)
    return (
      <div className="profile-editor">
        <button className="profile-back" onClick={() => move("")}>
          <ArrowLeft size={17} /> All sections
        </button>
        <h2>{sections[index].title}</h2>
        <p>{hints[index]}</p>
        <Editor
          key={step}
          email={email}
          section={step}
          p={p}
          save={save}
          close={(updated) => {
            move("");
            if (updated) {
              setP(updated);
              setNotice("Saved · " + sections[index].title);
            }
          }}
        />
      </div>
    );
  return (
    <div className="profile-summary">
      <div className="profile-intro">
        <h2>{p.name}</h2>
        <p>{email}</p>
        {progress.missing.length>0 && <p>Required before applying, booking or referring · {sections.filter(s=>progress.missing.includes(s.id)).map(s=>s.title).join(", ")}</p>}
        <div className="flex justify-between gap-2">
          <strong>{progress.percent}% complete</strong>
          <span>
            {progress.completed} of {progress.total} sections
          </span>
        </div>
        <progress
          aria-label="Profile completion"
          value={progress.percent}
          max="100"
        />
        {progress.next ? (
          <button className="primary" onClick={() => move(progress.next!.id)}>
            Continue · {progress.next.title}
            <ChevronRight size={16} />
          </button>
        ) : (
          <p>All sections complete. Keep your availability up to date.</p>
        )}
      </div>
      {notice && <p role="status">{notice}</p>}
      <a className="profile-link" href="/workspace/voice">
        <Mic size={21} />
        <span>
          Voice profile
          <small>Record your native language so we can match you to voice projects</small>
        </span>
        <ChevronRight size={18} />
      </a>
      <a className="profile-link" href="/workspace/tracks">
        <Compass size={21} />
        <span>
          Tracks
          <small>Choose the kinds of work you want, check your equipment and send a sample</small>
        </span>
        <ChevronRight size={18} />
      </a>
      {sections.map(({ id, title, done }, i) => {
        const Icon = icons[i];
        return (
          <button key={id} className="profile-link" onClick={() => move(id)}>
            <Icon size={21} />
            <span>
              {title}
              <small>{done ? "Complete" : hints[i]}</small>
            </span>
            {done ? (
              <CircleCheck className="profile-check" size={20} />
            ) : (
              <ChevronRight size={18} />
            )}
          </button>
        );
      })}
    </div>
  );
}
