import {
  countries,
  languages,
  specialties,
  choices, meaningful, validPhone, primaryMissing,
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
function rows(input, type) {
  const language = type === "languageRows";
  const values = input[type];
  if (!Array.isArray(values) || !values.length || values.length > 12)
    throw Error("Choose between 1 and 12 entries.");
  const seen = new Set();
  return values.map((row) => {
    const name = primary(
      language ? languages : specialties,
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
function place(country, i) {
  const list = regions(country);
  const region = list.length ? primary(list,i.region ?? "") : text(i.region ?? "");
  const city = text(i.city ?? "");
  if (!meaningful(region) || !meaningful(city)) throw Error("Enter your region and city or town.");
  return { region, city };
}

export function initialProfile(i, name) {
  const p = {
    country:country(i.country), skill:primary(specialties,i.skill),
    languages:primary(languages,i.languages), availability:primary(choices.availability,i.availability ?? "")
  };
  Object.assign(p, profileSection(p,{...i, country:p.country, section:"location"}), {
    languageRows: [{ name:p.languages, proficiency:primary(choices.proficiency,i.proficiency ?? "") }],
    skillRows: [{ name:p.skill, level:primary(choices.level,i.level ?? ""), paid:primary(choices.paid,i.paid ?? "") }],
  });
  if(i.otherLanguages!==undefined){
    if(!Array.isArray(i.otherLanguages)||i.otherLanguages.length>2)throw Error("Add up to two other languages.");
    Object.assign(p,profileSection(p,{section:"languages",languageRows:[...p.languageRows,...i.otherLanguages]}));
  }
  if (primaryMissing({...p,name}).length) throw Error("Enter your full name.");
  return p;
}

export function profileSection(p, i) {
  switch (i.section) {
    case "basics": {
      const name = text(i.name);
      if (!meaningful(name)) throw Error("Enter your full name.");
      const selected = country(i.country);
      return {
        name,
        country: selected,
        ...(selected !== p.country ? place(selected, i) : {}),
      };
    }
    case "location": {
      if (i.country !== p.country)
        throw Error("Your country changed. Refresh your profile.");
      const location = place(p.country,i);
      const phone = text(i.phone ?? "", 26).replace(/[\s()-]/g, "");
      if (!validPhone(phone))
        throw Error("Use a phone number with its international dialling code.");
      const contact = primary(choices.contact, i.contact ?? "");
      return { ...location, phone, contact };
    }
    case "languages": {
      const languageRows = rows(i, "languageRows");
      const labels = languageRows.map((x) => x.name).join(", ");
      if (labels.length > 160) throw Error("Choose fewer working languages.");
      return { languageRows, languages: labels };
    }
    case "skills": {
      const skillRows = rows(i, "skillRows");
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
      primary(choices.availability,i.availability ?? "");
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
