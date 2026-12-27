import {payTerms} from './opportunity.js';
import {canRefer} from "./task-invite.js";
import {profileMatch,capacity} from "./task-plan.js";
import {profile} from "./workspace-data.js";
import { readLocal, progressKey } from "./contributor-state.js";
import {
  tasks,
  entries,
  canStart,
  taskStatus,
  startedTasks,
  payoutTotals,
  submissionsFor,
  hasWorkSlot,
} from "./workspace-data.js";
import { readiness, taskApplication } from "./task-readiness.js";
import {
  byTaskCurrency,
  taskMoney,
  taskCurrency,
  submissionLimit,
  submissionWindow,
} from "./task-terms.js";
import { courses, owns } from "./commerce.js";
import { alignedProgress, learningPath } from "./course-progress.js";
import { coursePath } from "./course-view.mjs";

export function mobileView({ email, name }) {
  const mine = entries().filter((r) => r.email === email);
  const rewards = readLocal("referralRewards", []).map((r) => ({
    ...r,
    status: "Approved",
  }));
  const balances = byTaskCurrency([
    ...mine.filter((r) => r.status === "Approved" && r.reward > 0),
    ...rewards,
  ]).map(([currency, rows]) => taskMoney(payoutTotals(rows).due, currency));
  const joined = new Set(startedTasks(email));
  const jobs = tasks()
    .filter((t) => canStart(t, email))
    .map((t) => {
      const active = joined.has(t.id);
      const rows = submissionsFor(t.id, email, mine);
      const revision = rows.some((r) => r.status === "Revision requested");
      const application = active ? null : taskApplication(t, email);
      const fit=profileMatch(t.rules,profile(email));
      const full=active ? (t.deliveryCap && t.received>=t.deliveryCap?'All delivery slots are filled.':'') : capacity(t);
      const status = revision
        ? "Revision requested"
        : full ? 'Full' : !active && !fit.eligible ? (fit.failed.length?'Requirements unmet':'Update profile')
        : !active && !readiness(t, email).met
          ? "Training required"
          : ({
              Pending: "Application pending",
              Approved: "Eligible to start",
              Declined: "Application declined",
            }[application?.status] ?? taskStatus(t, email, rows));
      const window = submissionWindow(t);
      const group =
        revision || (active && hasWorkSlot(t, email))
          ? "Active"
          : active ||
              application?.status === "Pending" ||
              application?.status === "Declined"
            ? "History"
            : "Discover";
      return {
        id: t.id,
        refer:canRefer(t),
        active,
        chat: active && (!t.external || (t.external.ready && !t.external.withdrawn)) && readLocal("taskDiscussionsEnabled", false),
        title: t.title,
        skill: t.skill || "Annotation",
        status,
        group,
        reward: t.reward ? taskMoney(payTerms(t,email).reward, taskCurrency(t))+(payTerms(t,email).earlyBonus?" incl. 10% bonus":"") : "Unpaid",
        due: t.due,
        window: revision ? "" : full || window,
        rank:active?0:full||!fit.eligible?-1:fit.preferred.length,
        limit: submissionLimit(t),
        count: rows.length,
      };
    }).sort((a,b)=>b.rank-a.rank);
  const records = readLocal(progressKey(), {});
  const learning = courses().flatMap((c) => {
    const owned = owns(email, c.id);
    if (!owned && !records[c.id]) return [];
    const { done, max, next } = learningPath(
      alignedProgress(records[c.id], c),
      c,
    );
    return [
      {
        title: c.title,
        done,
        max,
        url:
          coursePath(c.id) +
          (owned || (c.published && !c.price) ? "#" + next : ""),
      },
    ];
  });
  return {
    name: name || "Contributor",
    unread: readLocal("notificationUnread", 0),
    balances,
    jobs,
    learning,
    pending: mine.filter((r) => r.status === "Submitted").length,
  };
}
