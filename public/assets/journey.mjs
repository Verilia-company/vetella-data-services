// Staging only. Local records and credits never authorize production actions.
export const key = "vetella:practice:stage:2";
export const paths = [
  {
    id: "annotation",
    name: "Label images",
    title: "Find the road users",
    course: "image-detection",
    track: "annotation",
    minutes: 3,
    points: 10,
    question: "What are you using today?",
    options: ["Phone", "Tablet", "Computer", "Shared device"],
    lesson: "Count each visible person once, even if part of the body is hidden. Exclude vehicles and signs.",
    prompts: ["How many people are visible?", "How many cars are visible?", "How many people are outside the cars?"],
    choices: ["0", "1", "2", "3"],
    correct: [2, 1, 1]
  },
  {
    id: "speech",
    name: "Record my voice",
    title: "Share the sound of a language",
    course: "speech-transcription",
    track: "language",
    minutes: 5,
    points: 10,
    media: "audio",
    question: "Where can you record?",
    options: ["Quiet space", "Sometimes quiet", "Noisy space"],
    lesson: "Leave a moment of silence at each end. Speak at a natural pace, away from fans and traffic.",
    prompts: ["Say a greeting in your chosen language.", "Describe the weather in one sentence.", "Explain how to prepare a cup of tea."]
  },
  {
    id: "video",
    name: "Film everyday activities",
    title: "Show how your hands work",
    track: "video",
    course: "video-capture",
    minutes: 8,
    points: 15,
    media: "video",
    question: "Which camera can you use?",
    options: ["My phone", "Shared phone", "Other camera"],
    lesson: "Keep both hands in frame, use steady daylight and check the background for people and personal information.",
    prompts: ["Fold a cloth.", "Stack two books.", "Move a cup from left to right."]
  },
  {
    id: "writing",
    name: "Listen and type",
    title: "Catch every word",
    track: "language",
    course: "speech-transcription",
    minutes: 4,
    points: 10,
    question: "How do you usually listen?",
    options: ["Earphones", "Speaker", "Shared headphones"],
    lesson: "For a verbatim transcript, keep repetitions and corrections. Never guess a word you cannot hear.",
    prompts: ["We meet at the gate", "Bring two blue bags", "The bus leaves at noon"],
    dictation: true
  },
  {
    id: "translation",
    name: "Translate languages",
    title: "Make meaning travel",
    track: "language",
    course: "speech-transcription",
    minutes: 5,
    points: 10,
    question: "How often do you translate?",
    options: ["First time", "For friends or family", "At work"],
    lesson: "Preserve names, numbers and intent. Choose words that sound natural in the target language.",
    prompts: ["The meeting starts at nine.", "Please bring two empty baskets.", "We will call you when the bus arrives."]
  },
  {
    id: "evaluation",
    name: "Test AI answers",
    title: "Which answer would you trust?",
    track: "evaluation",
    course: "human-evaluation",
    minutes: 4,
    points: 10,
    question: "Have you used an AI assistant?",
    options: ["First time", "Sometimes", "Often"],
    lesson: "Follow the exact request, check the facts and prefer an honest limitation to an invented detail.",
    prompts: ["A shopper pays UGX 5,000 for two items at UGX 1,500 each. Choose the correct change.", "Asked for a date missing from a brief, which response is more reliable?", "The user asked for one fruit. Which reply follows the instruction?"],
    choices: [["UGX 2,500", "UGX 2,000"], ["The brief does not say. Can you confirm?", "It must be next Friday."], ["Mango and banana", "Mango"]],
    correct: [1, 0, 1]
  },
  {
    id: "expert",
    name: "Use my field knowledge",
    title: "Explain what you know",
    course: "human-evaluation",
    track: "evaluation",
    minutes: 7,
    points: 15,
    question: "Where did you learn this skill?",
    options: ["Self-taught", "Home or community", "On the job", "School or university"],
    lesson: "Explain the reasoning behind a decision. Use an example a beginner could apply and mention what could go wrong.",
    prompts: ["Describe a problem in your field.", "Explain how you would solve it.", "Describe one common mistake and how to catch it."]
  },
  {
    id: "qa",
    name: "Check other people’s work",
    title: "Spot the quality issue",
    course: "quality-governance",
    track: "annotation",
    minutes: 3,
    points: 10,
    question: "Have you reviewed someone’s work?",
    options: ["First time", "Informally", "At work"],
    lesson: "Compare the submission with the brief. Describe the exact issue and how to fix it.",
    prompts: ["The brief requires three photos. Two were submitted.", "An image must show no faces. A face is visible.", "All boxes fit tightly around every requested object."],
    choices: ["Accept", "Request correction"],
    correct: [1, 1, 0]
  }
];
export const empty = () => ({ profile: { name: "Amina Kato", country: "Uganda", city: "Kampala", phone: "+256700000001", langs: [], interests: [] }, step: 0, records: {}, drafts: {}, ledger: [], events: [], lessons: [], notes: [], joins: [] });
export function loadStage() {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") || empty();
  } catch {
    return empty();
  }
}
export const week = (t) => Math.floor((t + 3 * 36e5 + 3 * 864e5) / 6048e5);
export const today = (t) => new Date(t + 108e5).toISOString().slice(0, 10);
export const balance = (s) => s.ledger.reduce((a, r) => a + r.points, 0);
export function award(s, id, title, points, now) {
  if (s.ledger.some((r) => r.id === id)) return;
  s.ledger.push({ id, title, points, date: new Date(now).toISOString(), status: "Earned", referrer: "contributor@example.org" });
}
export function record(s, path, answers, info, now = Date.now()) {
  const id = path.id, old = s.records[id];
  if (old?.status === "Qualified") throw Error("This activity is already qualified.");
  if (old?.status === "Review") throw Error("A review is already pending.");
  if (answers.length !== 3 || !answers.every((x) => path.correct ? Number.isInteger(x) && x >= 0 && x < (Array.isArray(path.choices[0]) ? path.choices[0] : path.choices).length : path.media ? x?.key && x.size > 0 : typeof x === "string" && x.trim().length >= 3)) throw Error("Complete all three samples.");
  if (path.media && new Set(answers.map((x) => x.key)).size !== 3) throw Error("Use three separate files.");
  const score = path.correct ? answers.reduce((n, v, i) => n + Number(v === path.correct[i]), 0) : null;
  const status = score === null ? "Review" : score === 3 ? "Demonstrated" : "Practising";
  if (!s.joins.includes(path.track)) s.joins.push(path.track);
  const attempt = { answers, info, score, status, at: now, tries: (old?.tries || 0) + 1 };
  if (old?.status !== "Qualified" && !(old?.status === "Demonstrated" && status === "Practising")) s.records[id] = attempt;
  delete s.drafts[id];
  if (score !== null) award(s, id, path.title, path.points, now);
  s.events.push({ type: "submitted", id, at: now });
  mission(s, now);
  return attempt;
}
export function review(s, path, decision, feedback, now = Date.now()) {
  const r = s.records[path.id];
  if (r?.status !== "Review" || !["Qualified", "Retry"].includes(decision) || !feedback.trim()) throw Error("Select a pending submission and add feedback.");
  Object.assign(r, { status: decision, feedback: feedback.trim(), reviewed: now });
  if (decision === "Qualified") award(s, path.id, path.title, path.points, now);
  s.notes.unshift(path.name + " · " + decision + " — " + feedback.trim());
  mission(s, now);
}
export function mission(s, now) {
  const list = s.events.filter((x) => week(x.at) === week(now));
  const tasks = new Set(list.filter((x) => x.type === "submitted" && s.ledger.some((r) => r.id === x.id)).map((x) => x.id));
  const lesson = list.some((x) => x.type === "lesson");
  if (tasks.size >= 2 && lesson) award(s, "week-" + week(now), "Weekly mission", 10, now);
  return [Math.min(tasks.size, 2), lesson];
}
export function fit(s, id, language = "", needReview = false) {
  const r = s.records[id], p = s.profile;
  if (language && !p.langs.some((l) => l.name === language)) return "Needs information";
  if (!r) return p.interests.includes(id) ? "Trainable" : "Exploring";
  if (language && r.info.language !== language) return "Needs a sample";
  if (r.status === "Review") return "Awaiting review";
  if (["Practising", "Retry"].includes(r.status)) return "Trainable";
  if (!p.hours) return "Needs information";
  if (p.hours === "Unavailable") return "Unavailable";
  if (needReview && r.status !== "Qualified") return "Needs human review";
  return "Ready for shortlist";
}
