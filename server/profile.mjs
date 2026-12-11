import {
  countries,
  languages,
  specialties,
  choices,
} from "../public/assets/profile-options.js";
import { regions } from "../public/assets/profile-regions.js";

function text(value, max = 80) {
  if (typeof value !== "string" || value.trim().length > max)
    throw Error("Check your profile fields.");
  return value.trim();
}
function pick(list, value, previous) {
  const v = text(value, 160);
  if (v && v !== previous && !list.includes(v))
    throw Error("Choose a listed option.");
  return v;
}
function primary(list, value, previous) {
  const choice = pick(list, value, previous);
  if (!choice) throw Error("Complete the required fields.");
  return choice;
}
function country(value, previous) {
  return primary(Object.keys(countries), value, previous);
}
function languageList(value, previous) {
  const labels = text(value, 160);
  if (!labels) throw Error("Complete the required fields.");
  if (labels === previous) return labels;
  return [...new Set(labels.split(",").map((v) => primary(languages, v)))].join(
    ", ",
  );
}
export function basics(i, previous) {
  const p = previous ?? {};
  const selected = country(i.country, p.country);
  const region = pick(
    [...regions(selected), "Not listed"],
    i.region ?? "",
    selected === p.country ? p.region : undefined,
  );
  if (i.availability && !choices.availability.includes(i.availability))
    throw Error("Choose a valid availability.");
  return {
    country: selected,
    region,
    availability: i.availability || "",
    ...(previous && !i.skill && !p.skill
      ? {}
      : { skill: primary(specialties, i.skill, p.skill) }),
    ...(previous && !i.languages && !p.languages
      ? {}
      : { languages: languageList(i.languages, p.languages) }),
  };
}
function rows(input, type, p) {
  const language = type === "languageRows";
  const old =
    p[type]?.map((x) => x.name) ??
    (language ? p.languages?.split(",").map((x) => x.trim()) : [p.skill]) ??
    [];
  const values = input[type];
  if (!Array.isArray(values) || !values.length || values.length > 12)
    throw Error("Choose between 1 and 12 entries.");
  const seen = new Set();
  return values.map((row) => {
    const name = primary(
      [...(language ? languages : specialties), ...old],
      row?.name,
    );
    if (seen.has(name)) throw Error("Choose each option only once.");
    seen.add(name);
    return language
      ? { name, proficiency: primary(choices.proficiency, row.proficiency) }
      : {
          name,
          level: primary(choices.level, row.level),
          paid: primary(choices.paid, row.paid),
        };
  });
}
function fields(input, names) {
  return Object.fromEntries(
    names.map((key) => [key, pick(choices[key], input[key] ?? "")]),
  );
}
function checks(input, key) {
  const values = input[key] ?? [];
  if (!Array.isArray(values) || values.length > choices[key].length)
    throw Error("Check your selections.");
  return [...new Set(values.map((value) => primary(choices[key], value)))];
}
export function profileSection(p, i) {
  switch (i.section) {
    case "basics": {
      const name = text(i.name);
      if (!name) throw Error("Enter your full name.");
      const selected = country(i.country, p.country);
      return {
        name,
        country: selected,
        ...(selected !== p.country ? { region: "", city: "" } : {}),
      };
    }
    case "location": {
      if (i.country !== p.country)
        throw Error("Your country changed. Refresh your profile.");
      const region = pick(
        [...regions(p.country), "Not listed"],
        i.region ?? "",
        p.region,
      );
      const phone = text(i.phone ?? "", 26).replace(/[\s()-]/g, "");
      if (phone && !/^\+[1-9]\d{6,14}$/.test(phone))
        throw Error("Use a phone number with its international dialling code.");
      const contact = pick(choices.contact, i.contact ?? "");
      if (contact && contact !== "Email" && !phone)
        throw Error("Enter a phone number for this contact method.");
      return { region, phone, contact, city: text(i.city ?? "") };
    }
    case "languages": {
      const languageRows = rows(i, "languageRows", p);
      const labels = languageRows.map((x) => x.name).join(", ");
      if (labels.length > 160) throw Error("Choose fewer working languages.");
      return { languageRows, languages: labels };
    }
    case "skills": {
      const skillRows = rows(i, "skillRows", p);
      return { skillRows, skill: skillRows[0].name };
    }
    case "background":
      return {
        ...fields(i, ["education", "industry", "occupation", "experience"]),
        institution: text(i.institution ?? "", 120),
      };
    case "equipment":
      return {
        ...fields(i, ["connection", "camera", "microphone", "quiet"]),
        devices: checks(i, "devices"),
        systems: checks(i, "systems"),
      };
    case "schedule":
      return {
        ...fields(i, ["availability", "hours", "start"]),
        days: checks(i, "days"),
        shifts: checks(i, "shifts"),
      };
    case "payment":
      return {
        ...fields(i, ["payout"]),
        mobileMoneyNumber: text(i.mobileMoneyNumber ?? "", 40),
        paymentAccountName: text(i.paymentAccountName ?? "", 100),
        paymentAccountNumber: text(i.paymentAccountNumber ?? "", 60),
      };
    default:
      throw Error("Unknown profile section.");
  }
}
