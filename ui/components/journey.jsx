"use client";
import React, { useState, useEffect, useRef } from "react";
import { Mic, Video, ScanLine, Headphones, Languages, Brain, BookOpen, ClipboardCheck, ChevronRight, Play, Pause, Check, Coins, Clock3, ArrowRight, Compass } from "lucide-react";
import { countries, languages, validPhone, meaningful, choices } from "../../public/assets/profile-options.js";
import { agreements, policyVersion } from "../../public/assets/workspace-consent.js";
import { paths, key, empty, loadStage, record, review, award, balance, mission, fit, today } from "../../public/assets/journey.mjs";
import "./journey.css";
const icons = [ScanLine, Mic, Video, Headphones, Languages, Brain, BookOpen, ClipboardCheck];
const icon = (t) => React.createElement(icons[paths.indexOf(t)], { size: 23 });
const trackNames = { annotation: "Annotation", language: "Language & transcription", video: "Video collection", evaluation: "AI evaluation" };
const find = (id) => paths.find((t) => t.id === id);
const select = (v, arr) => arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
function Pick({ label, value, items, onPick, placeholder = "Choose…" }) {
  return <label>{label}<select value={value || ""} onChange={(e) => onPick(e.target.value)}><option value="">{placeholder}</option>{items.map((x) => <option key={x}>{x}</option>)}</select></label>;
}
function Setup({ s, save, go }) {
  const p = s.profile, step = s.step;
  const field = (k, v) => save({ ...s, profile: { ...p, [k]: v } });
  const ok = [meaningful(p.name) && p.city.trim() && p.country && validPhone(p.phone.replace(/[\s()-]/g, "")), p.langs.length && p.langs.every((l) => l.proficiency), p.interests.length, agreements.every(([k]) => p[k] === policyVersion)][step];
  return <section className="sheet">
 <div className="between"><b className="kicker">YOUR WORKSPACE</b><small>{step + 1} of 4</small></div>
 <progress max="4" value={step + 1} />
 <h2>{["Let’s get to know you", "Which languages do you speak?", "What would you like to try?", "Your choices, your data"][step]}</h2>
 {step === 0 && <><p>Try the sample details below. Please keep personal information out of staging.</p>
 <label>Full name<input value={p.name} maxLength={80} onChange={(e) => field("name", e.target.value)} /></label>
 <Pick label="Country" items={Object.keys(countries)} value={p.country} onPick={(v) => field("country", v)} />
 <label>District or town<input value={p.city} maxLength={80} onChange={(e) => field("city", e.target.value)} /></label>
 <label>Phone with country code<input type="tel" value={p.phone} onChange={(e) => field("phone", e.target.value)} /></label>
 <small>Example +256700000001 · No SMS is sent.</small></>}
 {step === 1 && <><p>Include languages you speak at home. Reading and writing are optional.</p>
 <div className="line">{["English", "Luganda", "Runyankole", "Swahili", "Ateso", "Acholi"].filter((x) => languages.includes(x) && !p.langs.some((l) => l.name === x)).map((x) => <button key={x} onClick={() => field("langs", [...p.langs, { name: x }])}>+ {x}</button>)}</div>
 <Pick label="Add a language" items={languages.filter((x) => !p.langs.some((l) => l.name === x))} onPick={(name) => name && field("langs", [...p.langs, { name }])} />
 {p.langs.map((l) => <div className="between" key={l.name}><Pick label={l.name} items={["Native", "Fluent", "Conversational", "Learning"]} value={l.proficiency} onPick={(v) => field("langs", p.langs.map((x) => x === l ? { ...x, proficiency: v } : x))} /><button aria-label={"Remove " + l.name} onClick={() => field("langs", p.langs.filter((x) => x !== l))}>Remove</button></div>)}</>}
 {step === 2 && <><p>Choose as many as you like. No experience needed.</p><div className="tiles">{[...paths, { id: "explore", name: "Surprise me" }].map((t) => <button key={t.id} aria-pressed={p.interests.includes(t.id)} onClick={() => field("interests", select(t.id, p.interests))}>{t.id === "explore" ? <Compass /> : icon(t)}{t.name}{p.interests.includes(t.id) && <Check size={16} />}</button>)}</div></>}
 {step === 3 && <><p>Preview only. Your choices stay in this browser. We’ll ask separately before you add a recording.</p>{agreements.map(([k, copy, title, url]) => <div key={k}><a href={url} target="_blank" rel="noopener">{title} ↗</a><label className="tick"><input type="checkbox" checked={p[k] === policyVersion} onChange={(e) => field(k, e.target.checked ? policyVersion : "")} />{copy}</label></div>)}</>}
 <div className="between">{(step > 0 || s.done) && <button onClick={() => step ? save({ ...s, step: step - 1 }) : go("home")}>Back</button>}
 <button disabled={!ok} className="go" onClick={() => {
    if (step < 3) save({ ...s, step: step + 1 });
    else {
      save({ ...s, done: true, step: 0, events: [...s.events, { type: "onboard", at: Date.now() }] });
      go("home");
    }
  }}>{step === 3 ? "Explore my dashboard" : "Continue"} <ArrowRight size={18} /></button></div></section>;
}
function Home({ s, go, save, section }) {
  const p = s.profile, preferred = (t) => p.interests.includes(t.id), list = [...paths].sort((a, b) => Number(preferred(b)) - Number(preferred(a)));
  const next = list.find((t) => s.drafts[t.id]) || list.find((t) => s.suggestion === t.id && !["Qualified", "Review"].includes(s.records[t.id]?.status)) || list.find((t) => !s.records[t.id] || s.records[t.id].status === "Retry") || list.find((t) => t.correct);
  const [count, read] = mission(structuredClone(s), Date.now());
  const daily = paths[Math.floor(Date.parse(today(Date.now())) / 864e5) % paths.length];
  const lesson = find(s.events.filter((e) => e.type === "submitted" && !s.lessons.includes(e.id)).at(-1)?.id) || next;
  return <>
 {section !== "tracks" && <>
 <section className="splash"><div className="between"><span className="kicker">{s.drafts[next.id] ? "CONTINUE PRACTICE" : "YOUR NEXT CHALLENGE"}</span><span className="coin"><Coins size={17} />{balance(s)} pts</span></div>
 <h2>{next.title}</h2><p>{next.minutes} min · 3 samples · {next.points} pts once</p><button className="go" onClick={() => go("task", next.id)}>{s.drafts[next.id] ? "Resume" : "Try it now"} <ArrowRight size={18} /></button></section>
 <div className="metrics">{[[balance(s), "Course points"], [Object.values(s.records).filter((r) => ["Qualified", "Demonstrated"].includes(r.status)).length, "Skills shown"], [s.joins.length, "Tracks tried"]].map(([v, label]) => <div key={label}><strong>{v}</strong>{label}</div>)}</div>
 {s.notes.length > 0 && <section className="sheet"><b>Updates for you</b>{s.notes.slice(0, 3).map((m, i) => <p key={i}>{m}</p>)}</section>}
 <section className="sheet"><div className="between"><b>Weekly mission</b><small>+10 pts once</small></div>
 <progress value={count + Number(read)} max={3} /><p>{count}/2 different practices credited · {read ? "Lesson complete" : "Finish a short lesson"}</p>
 <button className="row" onClick={() => go("lesson", lesson.id)}><BookOpen /><span><b>Academy · {lesson.name}</b><small>{s.lessons.includes(lesson.id) ? "Revisit lesson" : "Learn in a minute"}</small></span><ChevronRight /></button>
 <button className="row" onClick={() => go("task", daily.id)}><Clock3 /><span><b>Today’s challenge</b><small>{daily.title}</small></span><ChevronRight /></button></section>
 <section className="sheet"><b>{p.hours ? "Your availability" : "When could you join a project?"}</b><p>Help us suggest work that fits your week. You can change this anytime.</p>
 <Pick label="Hours per week" items={[...choices.hours, "Unavailable"]} value={p.hours} onPick={(hours) => save({ ...s, profile: { ...p, hours } })} /></section></>}
 <section className="sheet"><h2>Explore your tracks</h2><p>Start anywhere. Practice is free and separate from paid client work.</p>
 {Object.entries(trackNames).sort(([a], [b]) => list.findIndex((t) => t.track === a) - list.findIndex((t) => t.track === b)).map(([id, label]) => <div key={id}><h3>{label}</h3>{list.filter((t) => t.track === id).map((t) => <button className="row" key={t.id} onClick={() => go("task", t.id)}>{icon(t)}<span><b>{t.name}</b><small>{s.drafts[t.id] ? "Resume" : s.records[t.id]?.status || (preferred(t) ? "Suggested" : "Beginner")} · {t.minutes} min · {s.ledger.some((r) => r.id === t.id) ? "Credited" : t.points + " pts"}</small></span><ChevronRight /></button>)}</div>)}</section>
 <section className="sheet"><h3>What you’ve shown</h3>
 <p>{p.langs.map((l) => l.name + " · " + l.proficiency).join(" / ")} (self-reported)</p>
 {Object.entries(s.records).map(([k, r]) => <button className="row" key={k} onClick={() => go("result", k, r)}>{icon(find(k))}<span>{find(k).name}<small>{r.status} · {r.info.language || r.info.field || r.info.context} · {r.tries} attempt(s)</small></span><ChevronRight /></button>)}
 {!s.joins.length && <small>Your first three samples will appear here.</small>}</section>
 <section className="sheet"><h3>Academy wallet</h3><strong>{balance(s)} pts · UGX {(balance(s) * 100).toLocaleString("en")} course credit</strong><small>Practice credit in staging only. No cash value.</small>
 {s.ledger.map((r) => <div key={r.id} className="between"><span>{r.title}</span><b>+{r.points}</b></div>)}
 <a href="/academy">Explore Academy courses →</a></section>
 <button onClick={() => go("setup")}>Edit languages and interests</button></>;
}
function mediaStore(key2, file) {
  return new Promise((resolve, reject) => {
    const db = indexedDB.open("vetella-stage-samples", 1);
    db.onupgradeneeded = () => db.result.createObjectStore("samples");
    db.onerror = () => reject(db.error);
    db.onsuccess = () => {
      const tx = db.result.transaction("samples", "readwrite"), table = tx.objectStore("samples");
      const request = !key2 ? table.clear() : file === null ? table.delete(key2) : file ? table.put(file, key2) : table.get(key2);
      tx.oncomplete = () => {
        db.result.close();
        resolve(request.result);
      };
      tx.onabort = () => reject(tx.error);
    };
  });
}
function Player({ item, type }) {
  const [url, set] = useState("");
  useEffect(() => {
    let alive = true, src;
    set("");
    mediaStore(item.key).then((file) => {
      if (file && alive) {
        src = URL.createObjectURL(file);
        set(src);
      }
    }).catch(() => {
    });
    return () => {
      alive = false;
      if (src) URL.revokeObjectURL(src);
    };
  }, [item.key]);
  const Tag = type;
  return url ? <Tag src={url} controls playsInline /> : <small>Sample unavailable on this device</small>;
}
function Upload({ t, value, answer }) {
  const [error, set] = useState("");
  async function add(e) {
    const file = e.target.files[0];
    if (!file) return;
    set("Checking file…");
    try {
      if (!file.type.startsWith(t.media + "/") || !file.size || file.size > 15e6) throw Error("Choose a playable " + t.media + " file up to 15 MB.");
      const tag = document.createElement(t.media);
      tag.preload = "metadata";
      tag.src = URL.createObjectURL(file);
      try {
        await new Promise((ok, no) => {
          tag.onloadedmetadata = ok;
          tag.onerror = () => no(Error("This file cannot play here. Choose another format."));
        });
        if (!(tag.duration >= 1)) throw Error("Choose a longer clip.");
        const id = crypto.randomUUID();
        await mediaStore(id, file);
        answer({ key: id, size: file.size, seconds: Number.isFinite(tag.duration) ? Math.round(tag.duration) : null, width: tag.videoWidth, height: tag.videoHeight, signature: file.name + "-" + file.size + "-" + file.lastModified });
        if (value) await mediaStore(value.key, null);
        set("");
      } finally {
        URL.revokeObjectURL(tag.src);
      }
    } catch (err) {
      set(err.message || "Unable to save here. Try a smaller file.");
    }
  }
  return <><input aria-label="Add recording" type="file" accept={t.media + "/*"} onChange={add} /><small role="status">{error}</small>{value && <Player type={t.media} item={value} />}</>;
}
function Scene({ index }) {
  return <svg role="img" aria-label="Practice street scene" viewBox="0 0 320 140"><rect width="320" height="140" rx="14" fill="#d8eeff" /><circle cx="264" cy="28" r="16" fill="#ffce53" /><path fill="#75ab97" d="M0 80Q65 5 125 74T320 65V112H0Z" /><path fill="#3d5268" d="M0 97H320V140H0Z" /><path stroke="#fff" strokeDasharray="26 18" strokeWidth="3" d="M0 124H320" />
 {[42, index === 1 ? 198 : 120].slice(0, index === 2 ? 1 : 2).map((x) => <g key={x} transform={"translate(" + x + ",60)"}><circle r="8" fill="#653a28" /><path d="M-7 42L0 24L8 42M-12 24L0 12L12 24" stroke="#172b66" strokeWidth="5" fill="none" /><rect x="-7" y="8" width="14" height="20" fill="#ff973c" /></g>)}
 <g transform="translate(214,70)"><path d="M0 34V12H15L29 -4H58L72 12H89V34Z" fill="#2251cb" /><path d="M21 12L33 0H54L65 12Z" fill="#dcefff" /><circle cx="17" cy="34" r="9" /><circle cx="72" cy="34" r="9" /></g></svg>;
}
function Task({ s, save, t, go }) {
  const old = s.records[t.id], d = s.drafts[t.id], i = d?.index ?? 0, info = d?.info || { language: ["translation", "speech"].includes(t.id) ? s.profile.langs[0]?.name : void 0 }, answers = d?.answers || [], v = answers[i];
  const [running, run] = useState(false), [time, setTime] = useState(d?.time || 0), [error, msg] = useState(""), [consent, agree] = useState(false);
  const timer = useRef(time);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setTime(++timer.current);
    }, 1e3);
    return () => clearInterval(id);
  }, [running]);
  useEffect(() => {
    function hide() {
      if (document.hidden) run(false);
    }
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);
  const update = (patch) => save({ ...s, drafts: { ...s.drafts, [t.id]: { info, answers, index: i, ...d, ...patch, time } } });
  const change = (k, val) => update({ info: { ...info, [k]: val } });
  const answer = (x) => {
    msg("");
    const a = answers.slice();
    a[i] = x;
    update({ answers: a });
  };
  const manual = !t.correct, language = ["translation", "speech"].includes(t.id);
  const available = !(old?.status === "Review" || old?.status === "Qualified");
  function submit() {
    if (i < 2) {
      update({ index: i + 1 });
      return;
    }
    if (t.media && new Set(answers.map((a) => a.signature)).size < 3) return msg("Please choose a different file for each sample.");
    const n = structuredClone(s);
    try {
      const result = record(n, t, answers, { ...info, seconds: time });
      save(n);
      go("result", t.id, result);
    } catch (e) {
      msg(e.message);
    }
  }
  const play = () => {
    if (!window.speechSynthesis) return msg("Audio playback is unavailable. Try another device or a different challenge.");
    speechSynthesis.cancel();
    const speech = new SpeechSynthesisUtterance(t.prompts[i]);
    speech.lang = "en-GB";
    speech.rate = 0.82;
    speech.onerror = () => msg("Could not play the exercise. Check your audio settings.");
    speechSynthesis.speak(speech);
  };
  return <section className="sheet"><div className="between"><b className="kicker">{trackNames[t.track]}</b><small>{t.minutes} min</small></div><h2>{t.title}</h2>
 {!d?.started ? <><p>Three samples · {s.ledger.some((r) => r.id === t.id) ? "Points already earned" : t.points + " course points once " + (manual ? "a reviewer accepts your samples" : "you finish")}.</p>
 {old && <p className="note">{old.status} · {old.feedback || "View your results below."}</p>}
 {available && <>
 <p>{t.media ? "Use three short clips of 3–10 seconds each. Up to 15 MB each, stored in this browser only. No faces, private details or client material." : "No experience required. Pause and return whenever you like."}</p>
 {language && <Pick label={t.id === "translation" ? "Translate from English into" : "Recording language"} value={info.language} items={languages.filter((x) => t.id !== "translation" || x !== "English")} onPick={(v2) => change("language", v2)} />}
 {t.id === "expert" && <label>Your field or trade<input value={info.field || ""} onChange={(e) => change("field", e.target.value)} /></label>}
 <Pick label={t.question} items={t.options} value={info.context} onPick={(x) => change("context", x)} />
 {t.media && <label className="tick"><input type="checkbox" checked={consent} onChange={(e) => agree(e.target.checked)} />I have permission to use these samples for practice and local review. I can clear them in this preview.</label>}
 <button className="go" disabled={!info.context || language && (!info.language || t.id === "translation" && info.language === "English") || t.media && !consent || t.id === "expert" && !info.field?.trim()} onClick={() => {
    const next = structuredClone(s);
    if (next.suggestion === t.id) delete next.suggestion;
    next.drafts[t.id] = { info: { ...info, consent }, answers: [], started: true, index: 0 };
    next.events.push({ type: "start", id: t.id, at: Date.now() });
    save(next);
    run(true);
  }}>Start practice <Play size={17} /></button></>}
 <button onClick={() => go("lesson", t.id)}>Learn first</button>
 {old && <button onClick={() => go("result", t.id, old)}>See last result</button>}</> : <>
 <div className="between"><b>Sample {i + 1} of 3</b><button aria-label={running ? "Pause timer" : "Start timer"} onClick={() => {
    update({});
    run(!running);
  }}>{running ? <Pause size={16} /> : <Play size={16} />}{Math.floor(time / 60)}:{String(time % 60).padStart(2, "0")}</button></div>
 <progress value={i + 1} max="3" /><small>No time limit. Timing won’t affect your result.</small>
 {t.id === "annotation" && <Scene index={i} />}
 {t.dictation ? <button onClick={play}>Play sentence</button> : <h3>{t.prompts[i]}</h3>}
 {t.correct ? (Array.isArray(t.choices[0]) ? t.choices[i] : t.choices).map((x, j) => <button aria-pressed={v === j} key={x} onClick={() => answer(j)}>{x}</button>) : t.media ? <Upload key={i} t={t} value={v} answer={answer} /> : <label>{t.dictation ? "Type what you hear" : "Your answer"}<textarea maxLength={1500} rows={4} value={v || ""} onChange={(e) => answer(e.target.value)} /></label>}
 <small role="alert">{error}</small><div className="between">{i > 0 && <button onClick={() => {
    msg("");
    update({ index: i - 1 });
  }}>Previous</button>}<button className="go" disabled={t.correct ? v == null : t.media ? !v : !(v?.trim().length >= 3)} onClick={submit}>{i === 2 ? "Submit practice" : "Next sample"}</button></div>
 <button onClick={() => {
    update({});
    go("home");
  }}>Save and leave</button></>}</section>;
}
const prep = {
  annotation: ["A bicycle is partly hidden by a tree. The client wants only visible pixels. What should you mark?", "The entire imagined bicycle", "Only the visible parts", 1, "Follow the client’s visibility rule, even when you can infer the full shape."],
  speech: ["There is music behind your voice. What is your next step?", "Move to a quieter spot and record again", "Speak louder over the song", 0, "Background music can mask speech. Check your recording before sending."],
  video: ["A neighbour walks into the frame. What do you do?", "Keep the clip because the activity is correct", "Stop and retake without other people", 1, "Check the full frame for faces and identifying details."],
  writing: ["You cannot hear one word. The instructions allow [inaudible].", "Use [inaudible]", "Fill in a likely word", 0, "Mark uncertainty using the approved convention."],
  translation: ["A notice says 4 pm, but the supplied translation says 4 am.", "Leave it as written", "Correct the time to 4 pm", 1, "Check times, dates, names and amounts before you submit."],
  evaluation: ["An answer includes a confident citation you cannot verify.", "Flag the claim for checking", "Accept it because it sounds precise", 0, "Confidence is not evidence."],
  expert: ["A client asks about a field outside your experience.", "Explain your limits and ask for a specialist", "Make a plausible assumption", 0, "Signal uncertainty instead of guessing."],
  qa: ["A recording cuts off the last word. What feedback helps?", "Poor quality", "Please re-record and leave one second after the last word.", 1, "Explain what needs to change and how."]
};
function Preparation({ s, t, save, go }) {
  const [choice, pick] = useState(null), [q, a, b, right, why] = prep[t.id];
  const earned = s.ledger.some((r) => r.id === "prep-" + t.id);
  return <section className="sheet"><b className="kicker">PREPARATION · {earned ? "CREDITED" : "5 PTS ONCE"}</b><h2>{q}</h2>
 {[a, b].map((x, i) => <button key={i} aria-pressed={choice === i} onClick={() => {
    pick(i);
    if (i === right) {
      const n = structuredClone(s);
      award(n, "prep-" + t.id, t.name + " preparation", 5, Date.now());
      save(n);
    }
  }}>{x}</button>)}
 {choice !== null && <div role="status" className="note"><strong>{choice === right ? "Good decision" : "Try again"}</strong><p>{why}</p></div>}
 <button onClick={() => go("task", t.id)}>Back to practice</button></section>;
}
function Admin({ s, save }) {
  const [id, set] = useState(Object.keys(s.records).find((k) => s.records[k].status === "Review") || "annotation"), [language, lang] = useState(""), [need, requireReview] = useState(false), [feedback, comment] = useState("");
  const t = find(id), r = s.records[id], p = s.profile;
  function decide(v) {
    const n = structuredClone(s);
    review(n, t, v, feedback);
    save(n);
    comment("");
  }
  return <><section className="sheet"><b className="kicker">TALENT INTELLIGENCE</b><h2>Match a project</h2><p>This preview uses one contributor on this device. Check project requirements before inviting anyone.</p>
 <Pick label="Activity" items={paths.map((x) => x.name)} value={t.name} onPick={(v) => {
    if (v) {
      set(paths.find((x) => x.name === v).id);
      comment("");
      lang("");
    }
  }} />
 {["speech", "translation"].includes(id) && <Pick label="Language" items={languages} value={language} placeholder="Any language" onPick={lang} />}
 <label className="tick"><input type="checkbox" checked={need} onChange={(e) => requireReview(e.target.checked)} />Require human review</label>
 <h3>{p.name} · {fit(s, id, language, need)}</h3><p>{p.langs.map((l) => l.name + " (" + l.proficiency + ")").join(", ") || "No languages declared"} · {p.hours === "Unavailable" ? "Unavailable" : p.hours ? p.hours + " hours/week" : "Hours unknown"}</p>
 <p>Interest · {p.interests.map((x) => find(x)?.name || "Exploring").join(", ") || "Unknown"}</p>
 {r && <><b>{r.status} · {r.tries} attempt(s)</b><p>{[r.info.language, r.info.context, r.info.field].filter(Boolean).join(" · ")}</p>
 {r.answers.map((x, i) => <div key={i}><small>{t.prompts[i]}</small>{t.media ? <><Player item={x} type={t.media} /><small>{x.width ? x.width + " × " + x.height + " · " : ""}{x.seconds || "—"}s</small></> : <p>{t.correct ? (Array.isArray(t.choices[0]) ? t.choices[i] : t.choices)[x] : x}</p>}</div>)}
 {r.status === "Review" && <><p>Check all three for accuracy, clarity and instruction following. Approve only this activity.</p><label>Actionable feedback<textarea value={feedback} onChange={(e) => comment(e.target.value)} /></label><div className="line">{["Qualified", "Retry"].map((x) => <button key={x} disabled={!feedback.trim()} onClick={() => decide(x)}>{x}</button>)}</div></>}</>}
 <button onClick={() => {
    const n = structuredClone(s);
    n.notes.unshift("Try this preparation activity · " + t.title);
    n.suggestion = id;
    save(n);
  }}>Suggest practice on dashboard</button>
 {s.notes[0] && <small>{s.notes[0]}</small>}</section>
 <section className="sheet"><h3>Portfolio & reviews</h3>{paths.map((x) => <button className="row" key={x.id} onClick={() => {
    set(x.id);
    comment("");
    lang("");
    window.scrollTo(0, 0);
  }}>{icon(x)}<span>{x.name}<small>{s.records[x.id]?.status || "No samples"}</small></span><ChevronRight /></button>)}</section>
 <section className="sheet"><h3>Local activity</h3>{["onboard", "start", "submitted", "lesson"].map((type) => <div key={type} className="between"><span>{type}</span><strong>{s.events.filter((e) => e.type === type).length}</strong></div>)}</section></>;
}
export function Journey({ admin, section }) {
  const [s, set] = useState(loadStage), [page, show] = useState(admin ? "admin" : !s.done || section === "profile" ? "setup" : "home"), [id, choose] = useState("annotation"), [result, out] = useState(null), [error, warn] = useState("");
  const t = find(id);
  useEffect(() => {
    function sync(e) {
      if (e.key === key) {
        set(loadStage());
        show(admin ? "admin" : loadStage().done ? "home" : "setup");
      }
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [admin]);
  function save(n) {
    try {
      localStorage.setItem(key, JSON.stringify(n));
      set(n);
      warn("");
    } catch {
      set(n);
      warn("Temporary session. Storage is full, so changes will be lost when you leave.");
    }
  }
  function go(v, k = id, r = null) {
    choose(k);
    out(r);
    show(v);
    window.scrollTo(0, 0);
  }
  const next = paths.find((x) => x.id !== id && !s.records[x.id]) || paths[(paths.indexOf(t) + 1) % paths.length];
  return <div className="journey">
 <div className="between"><small>STAGING · Saved on this device</small><a href={"/workspace?previewRole=" + (admin ? "contributor" : "admin")}>{admin ? "Contributor" : "Admin review"} ↗</a></div>
 {error && <p role="alert">{error}</p>}
 {page !== "home" && page !== "admin" && page !== "setup" && <button onClick={() => go("home")}>← Dashboard</button>}
 {page === "admin" && <Admin {...{ s, save }} />}
 {page === "setup" && <Setup {...{ s, save, go }} />}
 {page === "home" && <Home {...{ s, go, save, section }} />}
 {page === "task" && <Task key={id} {...{ s, save, t, go }} />}
 {page === "prepare" && <Preparation {...{ s, t, save, go }} />}
 {page === "lesson" && <section className="sheet"><b className="kicker">ACADEMY · 1 MIN</b><h2>{t.name}</h2><p>{t.lesson}</p>
 <button onClick={() => go("prepare", id)}>Practise a project decision</button>
 <a href={"/academy/" + t.course} target="_blank" rel="noopener">Explore the full course ↗</a>
 <button className="go" onClick={() => {
    const n = structuredClone(s);
    n.lessons = [.../* @__PURE__ */ new Set([...s.lessons, id])];
    n.events.push({ type: "lesson", id, at: Date.now() });
    mission(n, Date.now());
    save(n);
    go("task", id);
  }}>Finish lesson and practise</button></section>}
 {page === "result" && result && <section className="sheet"><b className="kicker">PRACTICE RESULTS</b><h2>{result.status === "Review" ? "Ready for review" : result.status === "Retry" ? "Let’s try again" : result.score == null ? "Qualified" : result.score + " of 3 correct"}</h2>
 {t.correct && t.prompts.map((q, i) => <div className="note" key={i}>{q}<br /><b>{t.correct[i] === result.answers[i] ? "Correct" : "Review"} · {(Array.isArray(t.choices[0]) ? t.choices[i] : t.choices)[t.correct[i]]}</b></div>)}
 <p>{result.feedback || t.lesson}</p><strong>{s.ledger.some((r) => r.id === id) ? t.points + " points credited once" : result.status === "Review" ? "Points pending review on this device" : "Retry for credit"} · Balance {balance(s)}</strong>
 <button className="go" onClick={() => go("lesson", id)}>Review the lesson</button><button onClick={() => go("prepare", id)}>Try a preparation task</button><button onClick={() => go("task", next.id)}>Try {next.name.toLowerCase()} →</button></section>}
 <details><summary>Manage preview data</summary><a href="/workspace?classic=1" target="_blank" rel="noopener">Compare with the previous dashboard ↗</a><p>Reset this browser’s test profile, recordings and sample credit. This does not affect live accounts.</p>
 <button onClick={async () => {
    if (confirm("Clear this preview and its recordings?")) {
      await mediaStore();
      save(empty());
      location.assign("/workspace?previewRole=contributor");
    }
  }}>Clear staging data</button></details>
 </div>;
}
