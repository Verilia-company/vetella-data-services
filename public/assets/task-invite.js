import {capacity} from "./task-plan.js";

export function canRefer(task, now = new Date()) {
  if (!task || task.external || (task.stage && task.stage!=="Confirmed") || task.status !== "published" || task.assignee || capacity(task)) return false;
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Kampala", year: "numeric", month: "2-digit", day: "2-digit"
  }).format(now);
  return !task.submissionsClose || task.submissionsClose >= today;
}

// Keep a pending invitation across a training detour, scoped to this tab, account and task.
// The server binds it only when the application or task start succeeds.
const pending = new Map();
const key = (email, task) => "vetella-invite:" + JSON.stringify([email,task]);
export function rememberInvite(email,task,token) {
  const id=key(email,task);
  pending.set(id,token);
  try {
    if(token) sessionStorage.setItem(id,token);
    else sessionStorage.removeItem(id);
  } catch {}
}
export function pendingInvite(email,task) {
  const id=key(email,task);
  if(pending.has(id)) return pending.get(id);
  try {return sessionStorage.getItem(id)} catch {return null}
}
