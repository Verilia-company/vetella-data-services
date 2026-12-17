import {
  countries,
  languages,
  specialties,
  choices,
} from "./profile-options.js";
export const templates = {
  "Audio collection": ["Recording length", "Format", "Recording environment"],
  "Video collection": ["Clip length", "Resolution", "Orientation"],
  "Image collection": ["Subject", "Resolution", "Image format"],
  "Image annotation": ["Annotation type", "Tool", "Quality threshold"],
  "Audio transcription": ["Transcript style", "Timestamps", "File format"],
  Translation: ["Source language", "Target language", "Style guide"],
  "Model evaluation": [
    "Evaluation criteria",
    "Rating scale",
    "Example response",
  ],
  "Voice acting": ["Voice direction", "Script", "Audio format"],
  Survey: ["Survey topic", "Response format", "Estimated time"],
  Custom: [],
};
export const ruleOptions = {
  country: ["Country", Object.keys(countries)],
  languages: ["Language", languages],
  proficiency: ["Language proficiency", choices.proficiency],
  skill: ["Specialty", specialties],
  level: ["Skill level", choices.level],
  education: ["Education", choices.education],
  experience: ["Experience", choices.experience],
  devices: ["Device", choices.devices],
  systems: ["Operating system", choices.systems],
  camera: ["Camera", choices.camera],
  quiet: ["Quiet space", choices.quiet],
  microphone: ["Microphone", choices.microphone],
  connection: ["Internet", choices.connection],
  availability: ["Availability", choices.availability],
};
export function profileMatch(rules = {}, person = {}) {
  const missing = [],
    failed = [],
    preferred = [];
  const match = (key, values) =>
    !rules[key] || values.some((v) => rules[key].values.includes(v));
  for (const [key, rule] of Object.entries(rules)) {
    let values = [person[key]].flat();
    if (key === "languages" || key === "proficiency") {
      const rows =
        person.languageRows ??
        (person.languages || "")
          .split(",")
          .map((name) => ({ name: name.trim() }));
      values =
        key === "languages"
          ? rows.map((x) => x.name)
          : rows
              .filter((x) => match("languages", [x.name]))
              .map((x) => x.proficiency);
    }
    if (key === "skill" || key === "level") {
      const rows = person.skillRows ?? [{ name: person.skill }];
      values =
        key === "skill"
          ? rows.map((x) => x.name)
          : rows.filter((x) => match("skill", [x.name])).map((x) => x.level);
    }
    const label = ruleOptions[key][0] + " · " + rule.values.join(" / ");
    if (match(key, values)) {
      if (rule.mode === "preferred") preferred.push(label);
    } else if (rule.mode === "required")
      (values.some(Boolean) ? failed : missing).push(label);
  }
  return {
    missing,
    failed,
    preferred,
    eligible: !missing.length && !failed.length,
  };
}
export function capacity(t) {
  if (t.deliveryCap && t.received >= t.deliveryCap)
    return "All delivery slots are filled.";
  if (t.peopleCap && t.joined >= t.peopleCap)
    return "All contributor places are filled.";
  return "";
}
export function projection(t) {
  const scale = t.currency === "UGX" ? 1 : 100,
    units = (n) => Math.round(Number(n || 0) * scale);
  const count =
    Number(t.deliveryCap) ||
    Number(t.submissionLimit || 1) * Number(t.peopleCap || 1);
  const contributors = Math.min(
    count,
    Number(t.peopleCap) || Math.ceil(count / Number(t.submissionLimit || 1)),
  );
  const reward = units(t.reward),
    early = (t.upcoming || t.stage) && t.earlyBonus !== false ? Math.floor((reward + 5) / 10) : 0,
    shares = count * reward,
    qa = count * units(t.qaCost),
    fees = count * Math.floor((reward + early + 5) / 10);
  const gross =
    t.billingRate === "" || t.billingRate == null
      ? null
      : units(t.billingRate) *
        (t.billingBasis === "task"
          ? 1
          : t.billingBasis === "contributor"
            ? contributors
            : count);
  const retained = gross === null ? null : gross - shares - early * count - qa - fees;
  return {
    count,
    contributors,
    early: early * count / scale,
    shares: shares / scale,
    qa: qa / scale,
    fees: fees / scale,
    gross: gross === null ? null : gross / scale,
    retained: retained === null ? null : retained / scale,
    margin: gross ? (100 * retained) / gross : null,
  };
}
