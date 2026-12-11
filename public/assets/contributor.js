import {
  certificateView,
  downloadCertificate,
  myCertificates,
  showCertificateShare,
} from "./certificates-view.js";
import { enableSharing, shareButton } from "./share-link.js";
import {
  referralBalances,
  referralView,
  showReferralLink,
} from "./workspace-referrals.js";
import {
  enableQuestionEditor,
  formAnswers,
  formQuestions,
  prepareQuestionEditors,
} from "./eligibility-form.js";
import { showWorkspaceIcon } from "./workspace-install.js";
import { inboxMarkup, openInbox } from "./workspace-inbox.js";
import { workspaceRoute } from "./workspace-landing.js";
import { mobileView } from "./mobile-view.js";
import { questionFields } from "./eligibility-questions.js";
import { skillTypes } from "./workspace-data.js";

import { api, change, signOut } from "./workspace-cloud.js";
import { authPath, currentPage } from "./auth-route.js";
import { discussionMarkup, enableDiscussions } from "./task-discussion.js";
import { submissionLimit, taskCurrency, taskMoney } from "./task-terms.js";
import { taskAdministration } from "./task-operations.js";
import { readiness, taskApplication } from "./task-readiness.js";
import { projects } from "./projects.js";
import { clientOverview, projectView, briefDraftKey } from "./projects-view.js";
import { competencyView } from "./competency-view.js";
import { credentialText } from "./competency.js";
import { getSession, readLocal } from "./contributor-state.js";
import { courses, orders } from "./commerce.js";
import { coursePath } from "./course-view.mjs";

import {
  operations,
  receipts,
  reviewCards,
  earnings,
  taskForm,
  groupButtons,
} from "./operations.js";
import {
  tasks,
  entries,
  profile,
  canStart,
  canDeliver,
  hasWorkSlot,
  submissionsFor,
  startedTasks,
  taskUpdate,
  downloadCSV,
} from "./workspace-data.js";
import {
  tabPath,
  esc,
  action,
  link,
  submit,
  status,
  listing,
  filterList,
} from "./workspace-ui.js";

const app = document.querySelector("#contributor-app");
enableQuestionEditor(app);
enableSharing(app);
const adminTabs = {
  overview: "Overview",
  community: "Community",
  projects: "Projects",
  tasks: "Tasks",
  reviews: "Reviews",
  assessments: "Assessments",
  courses: "Courses",
  users: "Users",
  orders: "Orders",
  discounts: "Discounts",
  payouts: "Task finances",
  enquiries: "Enquiries",
  notifications: "Notifications",
  referrals: "Referrals",
  profile: "My profile",
};
const clientTabs = {
  overview: "Overview",
  projects: "Projects",
  notifications: "Notifications",
  profile: "My profile",
};
const learnerTabs = {
  overview: "Overview",
  community: "Community",
  tasks: "Tasks",
  learning: "My learning",
  certificates: "Certificates",
  submissions: "Submissions",
  assessments: "Assessments",
  earnings: "Earnings",
  purchases: "Purchases",
  notifications: "Notifications",
  referrals: "Referrals",
  profile: "My profile",
};
let editingTask = null,
  message = "",
  openTask = null,
  openedRecord = "";
const openDiscussions = new Set();
const loadDiscussion = enableDiscussions(app, (id, closed) =>
  id ? openDiscussions.add(id) : openDiscussions.delete(closed),
);
const draftKey = (email, id, submission = "") =>
  "vetella-work-draft:" +
  email +
  ":" +
  id +
  (submission ? ":" + submission : "");
function contribution(task, user, discussion) {
  if (!task || !canStart(task, user.email)) return null;
  const { id } = task,
    email = user.email,
    own = submissionsFor(id, email);
  const active = startedTasks(email).includes(id);
  const application = active ? null : taskApplication(task, email);
  function delivery(entry) {
    const key = entry?.id ?? "";
    let work = entry?.work ?? "";
    try {
      work = sessionStorage.getItem(draftKey(email, id, key)) ?? work;
    } catch {}
    return { key, work, number: entry?.number, feedback: entry?.feedback };
  }
  const deliveries = own
    .filter((row) => canDeliver(task, email, row, own))
    .map(delivery);
  if (canDeliver(task, email, null, own)) deliveries.push(delivery());
  return {
    id,
    title: task.title,
    description: task.description,
    criteria: task.criteria,
    instructions: task.instructions,
    url: task.url,
    active,
    application,
    share: !task.assignee,
    refer: !task.assignee && task.reward > 0,
    progress: taskUpdate(id, email),
    editable: hasWorkSlot(task, email),
    deliveries,
    remaining: active ? [] : readiness(task, email).remaining,
    approval: task.requiresApproval,
    questions: (task.questions ?? []).map(questionFields),
    discussion: discussion || openDiscussions.has(id),
  };
}
function adminTasks(user) {
  const list = tasks();
  if (editingTask !== null) {
    const task = list.find((t) => t.id === editingTask);
    return (
      '<section class="work-row"><h2>' +
      (task ? "Edit task" : "New task") +
      "</h2>" +
      taskForm(task) +
      "</section>"
    );
  }
  const titles = new Map(projects().map((p) => [p.id, p.title]));
  const rows = list.map((task) => {
    const state = task.status === "published" ? "Published" : "Draft";
    const assignee = task.assignee
      ? (profile(task.assignee)?.name ?? task.assignee)
      : "All contributors";
    const project = titles.get(task.projectId);
    const details =
      (task.instructions
        ? '<p class="work-text">' + esc(task.instructions) + "</p>"
        : "") +
      (task.url
        ? '<p><a href="' +
          esc(task.url) +
          '" target="_blank" rel="noopener">Open task materials ↗</a></p>'
        : "");
    const controls =
      details +
      taskAdministration(task) +
      groupButtons(
        action("edit:" + task.id, "Edit task") +
          action(
            "toggle:" + task.id,
            state === "Draft" ? "Publish task" : "Unpublish task",
          ),
      );
    const discussion = readLocal("taskDiscussionsEnabled", false)
      ? discussionMarkup(task, true, openDiscussions.has(task.id))
      : "";
    const share =
      task.status === "published" && !task.assignee
        ? shareButton(
            "task",
            task.title,
            "/workspace/tasks?" + new URLSearchParams({ item: task.id }),
          )
        : "";
    return {
      state,
      search: [
        task.title,
        task.skill,
        task.description,
        assignee,
        project,
      ].join(" "),
      html:
        '<div class="row-top"><div><p class="row-meta">' +
        esc(task.skill ?? "Annotation") +
        "</p><h3>" +
        esc(task.title) +
        "</h3></div>" +
        status(state) +
        "</div><p>" +
        esc(task.description) +
        "</p>" +
        '<p class="task-terms">' +
        (task.reward
          ? taskMoney(task.reward, taskCurrency(task)) + " per approval"
          : "Unpaid task") +
        " · " +
        (submissionLimit(task) === 1
          ? "One-off"
          : submissionLimit(task) + " submissions per contributor") +
        (task.due ? " · Target " + esc(task.due) : "") +
        " · " +
        esc(assignee) +
        (project ? " · " + esc(project) : "") +
        "</p>" +
        share +
        '<details data-task-detail="' +
        esc(task.id) +
        '" ' +
        (openTask === task.id ? "open" : "") +
        "><summary>" +
        "Manage task" +
        "</summary>" +
        discussion +
        controls +
        "</details>",
    };
  });
  return (
    '<div class="work-toolbar">' +
    action("create-task", "Create task", "primary") +
    "</div>" +
    listing(rows, {
      title: "tasks",
      placeholder: "Task or specialty",
      filters: ["Published", "Draft"],
      emptyTitle: "No tasks available",
      emptyText: "Create a task draft to prepare your next assignment.",
    })
  );
}
function panel(user, tab, admin) {
  if (tab === "community" || tab === "more" || tab === "profile") return "";
  if (tab === "notifications") return inboxMarkup();
  if (tab === "referrals") return referralView(admin);
  if (tab === "projects") return projectView(user);
  if (user.role === "client") return clientOverview();
  if (tab === "assessments") return competencyView(user);
  if (admin)
    return tab === "tasks"
      ? adminTasks(user)
      : operations(adminTabs[tab], tasks());
  const mine = entries().filter((row) => row.email === user.email);
  if (tab === "submissions") return reviewCards(mine);
  if (tab === "certificates") return certificateView();
  if (tab === "earnings")
    return (
      earnings(mine) +
      referralBalances() +
      link(tabPath("referrals"), "View referral rewards")
    );
  if (tab === "purchases")
    return receipts(orders().filter((row) => row.email === user.email));
  return "";
}
let version = 0;
function render() {
  const user = getSession();
  if (!user || user.paused || user.role === "new") {
    location.replace(authPath(currentPage()));
    return;
  }
  const admin = user.role === "admin",
    learner = user.role === "contributor";
  const tabs = admin ? adminTabs : learner ? learnerTabs : clientTabs;
  const { tab, path, record, discussion } = workspaceRoute(location, tabs);
  if (location.pathname + location.search + location.hash !== path)
    history.replaceState(history.state, "", path);
  const focused = record && openedRecord !== tab + "/" + record;
  if (focused && tab === "tasks") {
    openTask = record;
    if (discussion) openDiscussions.add(record);
  }
  const title =
    tab === "overview"
      ? admin
        ? "Operations overview"
        : "Hello, " + (user.name || "there").split(/\s+/)[0]
      : tab === "more"
        ? "More"
        : tabs[tab];
  document.title = title + " · Vetella Workspace";
  const detail =
    learner && tab === "tasks" && record
      ? contribution(
          tasks().find((t) => t.id === record),
          user,
          discussion,
        )
      : null;
  const person =
    tab === "profile"
      ? ((admin
          ? readLocal("staffProfiles", []).find((p) => p.email === user.email)
          : profile(user.email)) ?? user)
      : null;
  const skills = person
    ? [
        ...new Set(
          [...skillTypes, ...tasks().map((t) => t.skill), person.skill].filter(
            Boolean,
          ),
        ),
      ]
    : [];
  const dashboard =
    learner && ["overview", "tasks", "learning"].includes(tab)
      ? mobileView(user)
      : { jobs: [], learning: [], balances: [], pending: 0 };
  const missing =
    tab === "tasks" && record && !tasks().some((task) => task.id === record);
  app.renderWorkspace({
    ...dashboard,
    role: user.role,
    name: user.name || "Member",
    email: user.email,
    unread: readLocal("notificationUnread", 0),
    title,
    tab,
    tabs,
    record,
    detail,
    person,
    skills,
    version: ++version,
    content: panel(user, tab, admin),
    message: missing ? "This task is unavailable for your account." : message,
  });
  if (tab === "community")
    loadDiscussion(app.querySelector("[data-community]"));
  prepareQuestionEditors(app);
  if (tab === "notifications") openInbox(app);
  if (focused) {
    openedRecord = tab + "/" + record;
    const id = CSS.escape(record);
    const target = app.querySelector(
      '[data-task-detail="' + id + '"], [data-record-id="' + id + '"]',
    );
    if (target) {
      if (target.matches("details")) target.open = true;
      requestAnimationFrame(() => {
        if (target.isConnected) {
          const chat = discussion && target.querySelector("[data-discussion]");
          if (chat) chat.scrollIntoView({ block: "start" });
          else if (!detail) target.scrollIntoView({ block: "center" });
        }
      });
    }
  } else if (!record) openedRecord = "";
}
function notify(text) {
  const target = app.querySelector(".workspace-status");
  if (!target) return;
  target.textContent = text;
  target.focus();
}
app.addEventListener("submit", async (event) => {
  const form = event.target,
    kind = form.dataset.form;
  if (!kind) return;
  event.preventDefault();
  const fields = new FormData(form);
  const input = Object.fromEntries([...fields].map(([k, v]) => [k, v.trim()]));
  if (kind === "task") {
    input.requirements = fields.getAll("requirements");
    input.questions = formQuestions(form);
  }
  if (kind === "start") input.answers = formAnswers(form, fields);
  if (kind === "task" && input.id)
    input.expected = tasks().find((t) => t.id === input.id)?.updated;
  app.inert = true;
  try {
    if (kind === "admin-invite") {
      const email = input.address,
        status = form
          .closest(".work-row")
          .querySelector("[data-invite-status]");
      const result = await api("admin-invite", { address: email });
      status.textContent =
        result.status === "already_admin"
          ? email + " is already an administrator."
          : "Invitation email sent to " + email + ".";
      return;
    }
    const result = await change(kind, input);
    if (kind === "deliver") {
      sessionStorage.removeItem(
        draftKey(getSession().email, input.task, input.submission),
      );
      openTask = input.task;
    }
    if (kind === "client-project") sessionStorage.removeItem(briefDraftKey);
    if (kind === "task") {
      editingTask = null;
      openTask = result;
    }
    if (kind === "task-status") openTask = input.task;
    if (kind === "start") openTask = input.id;
    if (kind === "screen")
      openTask = form.closest("[data-task-detail]")?.dataset.taskDetail;
    message =
      {
        start:
          result === "Pending"
            ? "Application sent for review."
            : "Task started.",
        deliver: "Work submitted for review.",
        onboard: "Workspace created.",
        "client-project": "Project brief submitted.",
        "confirm-payment": "Payment recorded. Course access is active.",
        review: "Review saved.",
        payout: "Payout recorded.",
        profile: "Profile saved.",
        screen: "Eligibility decision saved.",
      }[kind] ?? "Changes saved.";
    if (kind === "onboard" && redirectToCourse()) return;
    render();
    notify(message);
  } catch (error) {
    if (kind === "admin-invite")
      form
        .closest(".work-row")
        .querySelector("[data-invite-status]").textContent = error.message;
    else notify(error.message);
  } finally {
    app.inert = false;
  }
});
app.addEventListener("click", async (event) => {
  const el = event.target.closest("[data-action]");
  if (!el) return;
  const [a, id] = el.dataset.action.split(":"),
    user = getSession();
  try {
    message = "";
    if (a === "logout") {
      await signOut();
      return;
    }
    if (a === "app-icon") {
      await showWorkspaceIcon();
      return;
    }

    if (user?.role === "admin") {
      if (a === "edit") editingTask = id;
      if (a === "create-task") editingTask = "";
      if (a === "cancel-edit") editingTask = null;
      if (a === "toggle") {
        await change("visibility", {
          id,
          previous: tasks().find((t) => t.id === id)?.status,
        });
        openTask = id;
        message = "Task visibility updated.";
      }
      if (a === "export-catalogue") {
        downloadCSV(
          "vetella-course-inventory.csv",
          [
            "Course",
            "Category",
            "Access",
            "Price UGX",
            "Minutes",
            "Lessons",
            "Individual videos",
            "Playlists",
            "Reader resources",
            "Questions",
            "Visibility",
          ],
          courses(true).map((c) => [
            c.title,
            c.category,
            c.price ? "Paid" : "Free",
            c.price,
            c.minutes,
            c.lessons,
            c.videos - (c.playlists ?? 0),
            c.playlists ?? 0,
            c.readings ?? 0,
            c.questions,
            c.draftOnly || !c.published ? "Closed" : "Open",
          ]),
        );
        return;
      }
      if (a === "export-orders") {
        downloadCSV(
          "vetella-orders.csv",
          [
            "Receipt",
            "Date",
            "Contributor",
            "Course",
            "Gross UGX",
            "Discount UGX",
            "Net order UGX",
            "Status",
          ],
          orders().map((o) => [
            o.id,
            o.date,
            o.email,
            o.title ?? o.course,
            o.price ?? o.amount,
            o.saving ?? 0,
            o.amount,
            o.status,
          ]),
        );
        return;
      }
    }
    if (user?.role === "contributor") {
      if (a === "claim-certificate") {
        await change("course-certificate", { id });
        message = "Your certificate is ready.";
      }
      if (a === "download-certificate" || a === "share-certificate") {
        const record = myCertificates().find((item) => item.id === id);
        if (!record) return;
        el.disabled = true;
        try {
          if (a === "download-certificate") await downloadCertificate(record);
          else
            await showCertificateShare(
              record,
              el
                .closest("[data-record-id]")
                .querySelector("[data-certificate-share]"),
            );
        } finally {
          el.disabled = false;
        }
        return;
      }
      if (a === "refer") {
        el.disabled = true;
        const feedback = el.parentElement.querySelector(
          "[data-referral-status]",
        );
        try {
          const { path } = await api("referral-link", { id });
          const copied = await showReferralLink(el, path);
          feedback.textContent = copied
            ? "Referral link copied."
            : "Select and copy your referral link.";
        } catch (error) {
          feedback.textContent = error.message;
        } finally {
          el.disabled = false;
        }
        return;
      }
      if (a === "credential") {
        const url = URL.createObjectURL(
          new Blob([credentialText(id)], { type: "text/plain;charset=utf-8" }),
        );
        const file = document.createElement("a");
        file.href = url;
        file.download = "Vetella-specialty-" + id + ".txt";
        file.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return;
      }
      if (a === "open-task") {
        navigate(tabPath("tasks") + "?item=" + encodeURIComponent(id));
        return;
      }
      if (
        a === "start" &&
        canStart(
          tasks().find((t) => t.id === id),
          user.email,
        )
      ) {
        const result = await change("start", { id });
        openTask = id;
        message =
          result === "Pending"
            ? "Application sent for review."
            : "Task started. Your work saves as a draft until you submit.";
      }
    }
    render();
    if (a === "edit" || a === "create-task")
      app.querySelector("[name=title]")?.focus();
    else if (a === "start")
      app.querySelector('[data-task-draft="' + CSS.escape(id) + '"]')?.focus();
    else if (message) notify(message);
  } catch (error) {
    notify(error.message);
  }
});
app.addEventListener("input", (event) => {
  const el = event.target;
  if (el.name === "currency" && el.form?.dataset.form === "task") {
    const labels = {
      reward: "Reward on approval",
      billingRate: "Client billing amount",
    };
    for (const [name, label] of Object.entries(labels)) {
      const amount = el.form.elements.namedItem(name);
      amount.step = el.value === "USD" ? ".01" : "1";
      amount.labels[0].firstChild.textContent = label + " (" + el.value + ")";
    }
  }
  if (el.matches("[data-search],[data-status]")) filterList(el);
  if (el.dataset.taskDraft && getSession()?.role === "contributor") {
    try {
      sessionStorage.setItem(
        draftKey(
          getSession().email,
          el.dataset.taskDraft,
          el.form.elements.submission.value,
        ),
        el.value,
      );
    } catch {
      el.closest("form").querySelector("[data-draft-status]").textContent =
        "Draft could not be saved. Keep this tab open.";
    }
  }
});
function closeMore() {
  if (location.pathname !== "/workspace/more") return;
  if (history.state?.fromWorkspace) history.back();
  else {
    history.replaceState(null, "", "/workspace");
    onTabChange();
  }
}
app.addEventListener("click", (event) => {
  if (event.target.closest("[data-close-more]")) closeMore();
});
window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !document.querySelector("dialog[open]"))
    closeMore();
});
function navigate(path) {
  if (location.pathname + location.search !== path)
    history.pushState({ fromWorkspace: true }, "", path);
  onTabChange();
}
app.addEventListener("click", (event) => {
  const anchor = event.target.closest("a[href]");
  if (
    !anchor ||
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    anchor.target ||
    anchor.hasAttribute("download")
  )
    return;
  const url = new URL(anchor.href);
  const root = tabPath("overview");
  if (
    url.origin !== location.origin ||
    url.searchParams.has("previewRole") ||
    url.searchParams.has("ref") ||
    url.hash ||
    !(url.pathname === root || url.pathname.startsWith(root + "/"))
  )
    return;
  event.preventDefault();
  navigate(url.pathname + url.search);
});
function onTabChange() {
  editingTask = null;
  message = "";
  openTask = null;
  openedRecord = "";
  render();
  window.scrollTo(0, 0);
  app.querySelector("h1")?.focus({ preventScroll: true });
}
function redirectToCourse() {
  const id = new URLSearchParams(location.search).get("course");
  if (
    getSession()?.role === "contributor" &&
    courses().some((c) => c.id === id)
  ) {
    location.replace(coursePath(id));
    return true;
  }
  return false;
}
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
export function openDashboard() {
  const user = getSession();
  if (
    user &&
    !user.paused &&
    ["admin", "contributor", "client"].includes(user.role)
  ) {
    document.title =
      { admin: "Admin", client: "Client", contributor: "Contributor" }[
        user.role
      ] + " dashboard | Vetella";
  }
  window.addEventListener("popstate", onTabChange);
  if (!redirectToCourse()) render();
}
