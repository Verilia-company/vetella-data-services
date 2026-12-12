import { ruleOptions, templates } from "../public/assets/task-plan.js";
import { people, startedTasks } from "../public/assets/workspace-data.js";
export function taskPlan(input, old, rows, limit) {
  const rules = input.rules ?? old?.rules ?? {};
  if (typeof rules !== "object" || Array.isArray(rules))
    throw Error("Check the profile filters.");
  for (const [key, r] of Object.entries(rules)) {
    if (
      !Object.hasOwn(ruleOptions, key) ||
      !["required", "preferred"].includes(r?.mode) ||
      !Array.isArray(r.values) ||
      !r.values.length ||
      r.values.length > ruleOptions[key][1].length ||
      r.values.some((v) => !ruleOptions[key][1].includes(v))
    )
      throw Error("Choose valid profile filters.");
  }
  const template = input.template ?? old?.template ?? "Custom";
  if (!Object.hasOwn(templates, template)) throw Error("Choose a task type.");
  const specs = {};
  for (const key of templates[template]) {
    const value =
      input.specs?.[key] ??
      (old?.template === template ? old.specs?.[key] : "") ??
      "";
    if (typeof value !== "string" || value.length > 160)
      throw Error("Check the delivery specifications.");
    if (value.trim()) specs[key] = value.trim();
  }
  function cap(key) {
    const value = input[key] ?? old?.[key] ?? "";
    if (value === "") return null;
    if (!/^\d{1,6}$/.test(String(value)) || Number(value) < 1)
      throw Error("Use whole limits from 1 to 999,999.");
    return Number(value);
  }
  const peopleCap = cap("peopleCap"),
    deliveryCap = cap("deliveryCap");
  const joined = old
    ? people().filter((p) => startedTasks(p.email).includes(old.id)).length
    : 0;
  if (
    (peopleCap && joined > peopleCap) ||
    (deliveryCap && rows.length > deliveryCap)
  )
    throw Error("Limits must cover current participants and submissions.");
  if (input.assignee && (peopleCap > 1 || deliveryCap > limit))
    throw Error("Targets exceed individual assignment capacity.");
  if (peopleCap && deliveryCap && peopleCap * limit < deliveryCap)
    throw Error(
      "Increase the contributor or submission limit to reach the delivery target.",
    );
  return {
    template,
    specs,
    rules: Object.fromEntries(
      Object.entries(rules).map(([k, r]) => [
        k,
        { mode: r.mode, values: [...new Set(r.values)] },
      ]),
    ),
    peopleCap,
    deliveryCap,
    joined,
    received: rows.length,
  };
}
