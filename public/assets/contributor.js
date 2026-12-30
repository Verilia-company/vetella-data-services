import {mountTrainplex} from './trainplex-roster.js';
import {installMessages} from './member-panel.js';
import {trackNavigation} from "./workspace-navigation.js";
import {opportunityView} from './opportunity-view.js';
import {preliminary} from './opportunity.js';
import {enableOffers} from './course-offer.js';
import {watchWorkspaceForms,clearFormDraft,readDraft,writeDraft,forgetDraft} from "./tab-drafts.js";
import {mountPromotion} from './promotions.js';
import {observePrices} from './price-exposure.js';
import {wallet,coursePoints,paidPoints,pointValue} from './learning-points.js';
import {canRefer,rememberInvite,pendingInvite} from "./task-invite.js";
import { workspaceRooms } from "./chat-rooms.js";
import { tracks, membership, chatPins } from "./tracks.js";
import { trackView, needsTracks, consumeJoin } from "./tracks-view.js";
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
  prepareQuestionEditors,
} from "./eligibility-form.js";
import { showWorkspaceIcon } from "./workspace-install.js";
import { inboxMarkup, openInbox } from "./workspace-inbox.js";
import { workspaceRoute } from "./workspace-landing.js";
import { mobileView } from "./mobile-view.js";
import { questionFields } from "./eligibility-questions.js";
import { profileMatch, capacity } from "./task-plan.js";
import { completion } from "./profile-options.js";

import { api, change, signOut } from "./workspace-cloud.js";
import { offerBrowserPush, registrationPush } from "./workspace-push.js";
import { authPath, currentPage } from "./auth-route.js";

import { submissionWindow, submissionLimit, taskCurrency, taskMoney } from "./task-terms.js";
import { projectFinances, taskAdministration, showVerifiedShares } from "./task-operations.js";
import { readiness, taskApplication } from "./task-readiness.js";
import { projects } from "./projects.js";
import { clientOverview, projectView, briefDraftKey } from "./projects-view.js";
import { competencyView } from "./competency-view.js";
import { credentialText } from "./competency.js";
import { getSession, readLocal } from "./contributor-state.js";
import { courses, orders, money, owns } from "./commerce.js";
import { coursePath } from "./course-view.mjs";

import {
  operations, learnerCourses,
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
const openThread=installMessages(app,api);
enableQuestionEditor(app);
enableSharing(app);
enableOffers();
import {bindSupport} from './support.js';
const resources={help:"Help",support:"Support"};
const adminTabs = {
  agent:"Task assistant",
  analytics:"Analytics",
  learners:"Course progress",
  deliveries:"Email delivery",
  permissions:"Admin access",
  overview: "Overview",
  community: "Chats",
  projects: "Projects",
  tasks: "Tasks",
  opportunities: "Upcoming opportunities",
  tracks: "Tracks",
  reviews: "Reviews",
  assessments: "Assessments",
  courses: "Courses",
  pricing: "Price tests",
  users: "Users",
  orders: "Orders",
  discounts: "Discounts",
  payouts: "Task finances",
  enquiries: "Enquiries",
  notifications: "Notifications",
  referrals: "Referrals",
  profile: "My profile",
  ...resources,
};
const clientTabs = {
  overview: "Overview",
  projects: "Projects",
  notifications: "Notifications",
  profile: "My profile",
  ...resources,
};
const learnerTabs = {
  overview: "Overview",
  community: "Chats",
  tasks: "Tasks",
  opportunities: "Upcoming opportunities",
  tracks: "Tracks",
  learning: "My learning",
  certificates: "Certificates",
  submissions: "Submissions",
  assessments: "Assessments",
  earnings: "Earnings",
  purchases: "Purchases",
  notifications: "Notifications",
  referrals: "Referrals",
  profile: "My profile",
  ...resources,
};
let editingTask = null,
  message = "",
  openTask = null,
  openedRecord = "";
const draftKey = (email, id, submission = "") =>
  "vetella-work-draft:" +
  email +
  ":" +
  id +
  (submission ? ":" + submission : "");
function contribution(task, user) {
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
    specs: task.specs,
    fit: profileMatch(task.rules, profile(email)),
    full: active ? "" : capacity(task),
    criteria: task.criteria,
    instructions: task.instructions,
    url: task.url,
    active,
    application,
    share: !task.assignee,
    refer: canRefer(task),
    invited: !active && !application && !!pendingInvite(email,id),
    progress: taskUpdate(id, email),
    editable: hasWorkSlot(task, email),
    deliveries,
    remaining: active ? [] : readiness(task, email).remaining,
    approval: task.requiresApproval,
    questions: (task.questions ?? []).map(questionFields),
  };
}
function taskPage(task,details,discussion,share){
  const base="/workspace/tasks?item="+encodeURIComponent(task.id);
  const pages={overview:"Overview",people:"Participants",reviews:"Reviews",finances:"Finances"};
  if(task.id==="true-face-2026")pages.trainplex="TrainPlex";
  if(task.external)pages.documents="Documents";
  const requested=new URLSearchParams(location.search).get("view");
  const view=Object.hasOwn(pages,requested)?requested:"overview";
  const rows=entries().filter(r=>r.task===task.id);
  const pending=rows.filter(r=>r.status==="Submitted").length;
  const live=task.status==="published",ended=task.status==="ended";
  const nav='<nav class="project-nav" aria-label="Project pages">'+Object.entries(pages).map(([id,name])=>
    '<a href="'+base+'&amp;view='+id+'"'+(view===id?' aria-current="page"':'')+'>'+name+(id==="reviews"&&pending?' ('+pending+')':'')+'</a>').join('')+'</nav>';
  let body="";
  if(view==="overview"){
    const controls=ended?"<p>Closed to new work. Approved earnings remain available for tracking.</p>":task.pilotOf?"<p>Individual paid pilot · terms locked</p>":
      groupButtons(action("project-edit:"+task.id,task.external?"Edit project details":"Edit task","primary")+discussion+share);
    body=taskAdministration(task,view)+controls+
      '<article class="work-row"><h3>Project details</h3><p>'+esc(task.description)+'</p>'+details+
      '<p>'+(ended&&task.reward==null?'Contributor rate pending confirmation':taskMoney(task.reward??0,taskCurrency(task))+' per approval')+' · '+submissionLimit(task)+(submissionLimit(task)===1?' submission':' submissions')+' per contributor</p>'+
      (task.submissionsClose?'<p>Closes '+esc(task.submissionsClose)+'</p>':'')+'</article>'+
      (ended||task.pilotOf?"":groupButtons((task.external?"":action("duplicate:"+task.id,"Duplicate"))+
        action("toggle:"+task.id,task.upcoming?"Open reservations":live?"Unpublish":"Publish")));
  }else if(view==="trainplex"){
    body='<div data-trainplex-list="true"></div>';
  }else if(view==="reviews"){
    body=(task.external?'<p>Check Train Plex approval and vendor attribution before approving a full set.</p>':'')+reviewCards(rows,true,true);
  }else if(view==="documents"){
    body=task.external.documents.map(d=>'<article class="work-row"><h3>'+esc(d.title)+'</h3><p>Version '+esc(task.external.version)+'</p>'+
      d.paragraphs.map(line=>'<p>'+esc(line)+'</p>').join('')+'</article>').join('');
  }else{
    body=taskAdministration(task,view);
    if(view==="finances")body+='<h3>Contributor payouts</h3>'+earnings(rows,true,true);
  }
  return '<section class="project-page"><div class="row-top">'+status(ended?"Ended":live?"Published":"Draft")+action("refresh-finances","Refresh")+
    '</div><h2>'+esc(task.title)+'</h2>'+nav+body+'</section>';
}
function adminTasks(user,record) {
  const list = tasks().filter(t=>!preliminary(t));
  if (editingTask !== null) return "";
  const titles = new Map(projects().map((p) => [p.id, p.title]));
  if(record&&!list.some(t=>t.id===record))return link("/workspace/tasks","All tasks");
  const rows = list.filter(t=>!record||t.id===record).map((task) => {
    const state = task.status === "ended" ? "Ended" : task.status === "published" ? "Published" : "Draft";
    const assignee = state==="Ended" ? "Past participants" : task.assignee
      ? (profile(task.assignee)?.name ?? task.assignee)
      : "All contributors";
    const project = titles.get(task.projectId);
    const details =
      (task.external ? '<p class="work-text">'+esc(task.projectDetails??"")+"</p>" : task.instructions
        ? '<p class="work-text">' + esc(task.instructions) + "</p>"
        : "") +
      (task.url
        ? '<p><a href="' +
          esc(task.url) +
          '" target="_blank" rel="noopener">Open task materials ↗</a></p>'
        : "");
    const discussion = readLocal("taskDiscussionsEnabled", false)
      ? link(
          "/workspace/community?item=" + encodeURIComponent(task.id),
          "Task chat",
        )
      : "";
    const share =
      task.status === "published" && !task.assignee
        ? shareButton(
            "task",
            task.title,
            "/workspace/tasks?" + new URLSearchParams({ item: task.id }),
          )
        : "";
    if(record)return taskPage(task,details,discussion,share);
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
          : state==="Ended"&&task.reward==null?"Contributor rate pending confirmation":"Unpaid task") +
        " · " +
        (submissionLimit(task) === 1
          ? "One-off"
          : submissionLimit(task) + " submissions per contributor") +
        (task.due ? " · Target " + esc(task.due) : "") +
        " · " +
        esc(assignee) +
        (project ? " · " + esc(project) : "") +
        "</p>" +
        groupButtons(link("/workspace/tasks?item="+encodeURIComponent(task.id),"Open project","primary")+share),
    };
  });
  if(record)return rows[0];
  return (
    '<div class="work-toolbar">' +
    action("create-task", "Create task", "primary") +
    "</div>" +
    listing(rows, {
      title: "tasks",
      placeholder: "Task or specialty",
      filters: ["Published", "Draft", "Ended"],
      emptyTitle: "No tasks available",
      emptyText: "Create a task draft to prepare your next assignment.",
    })
  );
}
function panel(user, tab, admin, record) {
  if (tab === "opportunities" || tab === "tracks") return "";
  if (tab === "permissions" || tab === "deliveries" || tab === "learners" || tab === "agent" || tab === "pricing" || tab === "analytics" || tab === "help" || tab === "support") return "";
  if (tab === "community" || tab === "more" || tab === "profile") return "";
  if (tab === "notifications") return inboxMarkup();
  if (tab === "referrals") return referralView(admin);
  if (tab === "projects") return (admin && !record ? projectFinances(tasks(),entries()) : "") + projectView(user,record);
  if (admin && tab === "payouts") {
    const overview=projectFinances(tasks(),entries());
    return overview+(overview?"<h2>Approved work across all tasks</h2>":"")+operations(adminTabs[tab],tasks());
  }
  if (user.role === "client") return clientOverview();
  if (tab === "assessments") return competencyView(user);
  if (admin)
    return tab === "tasks"
      ? adminTasks(user,record)
      : operations(adminTabs[tab], tasks());
  const mine = entries().filter((row) => row.email === user.email);
  if (tab === "submissions") return reviewCards(mine);
  if (tab === "learning") return learnerCourses(user);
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
function learningWallet(user){
  const rows=readLocal('learningRewards',[]);
  const totals=wallet(user.email,rows,orders());
  const next=courses().find(c=>c.published&&!c.draftOnly&&paidPoints(c.price)>0&&!owns(user.email,c.id) &&
    !orders().some(o=>o.email===user.email&&o.course===c.id&&o.status==='pending'));
  return {...totals,rows,value:money(totals.available*pointValue),
    goal:next?{id:next.id,title:next.title,cost:coursePoints(next.price),url:coursePath(next.id)}:undefined,
    invite:id=>api("course-invite",{id})};
}
window.addEventListener("storage",e=>{
  if(e.key==="vetella-workspace-change")location.replace("/workspace");
});
let version = 0;
function render() {
  const user = getSession();
  if (!user || user.paused || user.role === "new") {
    location.replace(authPath(currentPage()));
    return;
  }
  const admin = user.role === "admin",
    learner = user.role === "contributor";
  const tabs = admin ? {...adminTabs} : learner ? learnerTabs : clientTabs;
  if(admin&&!user.opsOwner)delete tabs.permissions;
  const startProject=new URLSearchParams(location.search).get("start")==="1";
  // Study reminders link to /workspace/learning?course=…; accounts without a Learning tab open the course page instead.
  if(location.pathname==="/workspace/learning" && !Object.hasOwn(tabs,"learning")){
    const course=new URLSearchParams(location.search).get("course");
    location.replace("/academy"+(course&&/^[a-z0-9-]{1,80}$/.test(course)?"/"+course:""));return;
  }
  const { tab, path, record } = workspaceRoute(location, tabs);
  if(tab==="tasks" && record && preliminary(tasks().find(t=>t.id===record)) && !admin){
    location.replace("/workspace/opportunities?item="+encodeURIComponent(record));return;
  }
  if(learner && tab==="tasks" && record){
    const token=new URLSearchParams(location.search).get("ref");
    if(token && token.length<=2400)rememberInvite(user.email,record,token);
  }
  if (location.pathname + location.search + location.hash !== path)
    history.replaceState(history.state, "", path);
  if(learner)trackNavigation(location.pathname);
  const focused = record && openedRecord !== tab + "/" + record;
  if(admin && tab==="tasks" && focused && preliminary(tasks().find(t=>t.id===record)) && new URLSearchParams(location.search).has("edit")){
    editingTask=record;openedRecord=tab+"/"+record;
  }
  if (focused && tab === "tasks") {
    openTask = record;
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
        )
      : null;
  const person =
    tab === "profile"
      ? ((admin
          ? readLocal("staffProfiles", []).find((p) => p.email === user.email)
          : profile(user.email)) ?? user)
      : null;
  if(admin && tab==="tasks" && editingTask!==null)writeDraft(["builder",user.email],editingTask);
  else forgetDraft(["builder",user.email]);
  const dashboard =
    learner && ["overview", "tasks", "learning"].includes(tab)
      ? mobileView(user)
      : { jobs: [], learning: [], balances: [], pending: 0 };
  const missing =
    tab === "tasks" && record && !tasks().some((task) => task.id === record);
  const joined=learner&&tab==='tracks'?consumeJoin():null;
  const helloKey=['guide-intro',user.email.toLowerCase()];
  const hello=learner&&tab==='overview'&&readDraft(helloKey);
  if(hello)forgetDraft(helloKey);
  app.renderWorkspace({
    guide:learner?{open:joined||(hello?'community':''),ask:(track,text)=>api('guide-private',{track,text})}:undefined,
    ...dashboard,
    opsOwner:user.opsOwner,
    opsTeam:user.opsTeam,
    opsInbox:user.opsInbox,
    opsInvites:user.opsInvites,
    resumeProjects:learner&&tab==="overview"?tasks().filter(t=>t.external?.journey&&canStart(t,user.email)&&!submissionWindow(t)&&t.external.journey.current!=="Paid")
      .map(t=>({id:t.id,title:t.title,...t.external.journey})):[],
    staff: user.canSwitch || admin ? {
      photo: admin ? readLocal("staffProfiles", []).find(p=>p.email===user.email)?.photo : undefined,
      memberRole: user.memberRole ?? "new",
      switchMode: async input=>{
        await api("switch-workspace",input);
        forgetDraft(["staffSetup",user.email]);
        try{localStorage.setItem("vetella-workspace-change",crypto.randomUUID());}catch{}
        location.replace("/workspace");
      },
      save: async input=>{
        await change("profile",{...input,expectedRole:"admin"});
        forgetDraft(["staff",user.email]);
        message="Profile saved.";
        render();
      },
      signature: async ()=>(await api("staff-signature")).signature,
    } : undefined,
    role: user.role,
    name: user.name || "Member",
    email: user.email,
    unread: readLocal("notificationUnread", 0),
    title,
    tab,
    tabs,
    record,
    detail,
    external:detail&&tasks().find(t=>t.id===detail.id)?.external?{
       ...tasks().find(t=>t.id===detail.id).external,
       startProject,
       trainplexAccount:user.email,
       trainplex:detail.id==='true-face-2026'?trainer=>api('project-ops',{op:trainer?'plex-claim':'plex-mine',project:detail.id,trainer}):undefined,
       registerIntent:()=>api('project-ops',{op:'intent',project:detail.id}).catch(()=>{}),
       chat:readLocal("taskDiscussionsEnabled",false)&&startedTasks(user.email).includes(detail.id)&&tasks().find(t=>t.id===detail.id)?.external?.ready?"/workspace/community?item="+encodeURIComponent(detail.id):undefined,
       details:tasks().find(t=>t.id===detail.id).projectDetails,
       result:submissionsFor(detail.id,user.email)[0]?.status,
       pulse:async (seconds,revision)=>api('external-project',{id:detail.id,operation:'playback',seconds,revision}),
       save:async input=>{
         await change('external-project',{...input,id:detail.id});
         render();
         if(input.operation==='sign' && input.index===1 && tasks().find(t=>t.id===detail.id)?.external?.ready)
           void registrationPush(api,user.email,true).catch(()=>{});
       }
    }:undefined,
    person,
    step: new URLSearchParams(location.search).get("step"),
    progress:
      learner && ["overview","tasks","opportunities","referrals"].includes(tab)
        ? completion(profile(user.email) ?? {})
        : null,
    saveSection:
      learner && person
        ? async (input) => {
            await change("profile", input);
            return profile(user.email);
          }
        : undefined,
    initialRooms:
      tab === "community"
        ? workspaceRooms(
            user,
            tasks(),
            startedTasks(user.email),
            readLocal("taskDiscussionsEnabled", false),
            tracks.filter((t) => admin || membership(user.email, t.id)),
          )
        : undefined,
    pinned:
      tab === "community"
        ? chatPins(tasks())
        : undefined,
    learningWallet: (learner && ["overview","referrals","learning"].includes(tab)) || (admin && tab==="referrals") ? learningWallet(user):undefined,
    pipeline: tab==="opportunities" ? opportunityView(user,change,render) : undefined,
    tracks: tab==="tracks" && (admin||learner) ? trackView(user,change,render) : undefined,
    trackPrompt: learner && ["overview","tasks","profile"].includes(tab) && needsTracks(user),
    agent: admin && tab==="agent" ? input=>api("agent",input) : undefined,
    prices: admin && tab==="pricing" ? ()=>api("price-report",{}) : undefined,
    operationsApi:admin && ["deliveries","permissions"].includes(tab)?api:undefined,
    learningReport:admin && tab==="learners" ? request=>request?api("study-reminder",request):api("learning-report",{}) : undefined,
    analytics: admin && tab==="analytics" ? (days,email,offset)=>email
      ? api("analytics-sessions",{days,email,offset})
      : api("analytics",{days}) : undefined,
    tracking: learner && tab==="more" ? {enabled:profile(user.email)?.analyticsOptIn===true,save:enabled=>change("analytics-preference",{enabled})} : undefined,
    support: tab==="support" ? form=>{bindSupport(form,api,user.email)} : undefined,
    chatApi: tab === "community" ? api : undefined,
    version: ++version,
    projectEditor:admin && tab==="tasks" ? tasks().find(t=>t.id===editingTask&&t.external) : undefined,
    builder:
      admin && tab === "tasks" && editingTask !== null
        ? {
            ...(!tasks().some(t=>t.id===editingTask&&t.external) && taskForm(
              tasks().find((t) => t.id === editingTask),
              tasks().find((t) => "copy/" + t.id === editingTask),
            )),
            email: user.email,
            close: () => {
              editingTask = null;
              render();
            },
            save: async (input) => {
              const id = await change("task", input);
              editingTask = null;
              if(input.publish && input.upcoming || input.id && preliminary(tasks().find(t=>t.id===input.id))){
                forgetDraft(["builder",user.email]);
                location.assign("/workspace/opportunities?item="+encodeURIComponent(id));
                return;
              }
              openTask = id;
              if(id && record!==id)history.pushState({}, "", "/workspace/tasks?item="+encodeURIComponent(id));
              message = input.publish
                ? "Task published."
                : input.id
                  ? "Task saved."
                  : "Draft saved.";
              render();
              notify(message);
            },
          }
        : undefined,
    promotion:learner && !["help","support","opportunities","tracks"].includes(tab) ? node=>node ? mountPromotion(node,tab==='tasks'&&record?'detail':tab,record||'') : undefined : undefined,
    content: panel(user, tab, admin,record),
    message: missing ? "This task is unavailable for your account." : message,
  });
  if(admin&&tab==='tasks'&&record==='true-face-2026'){
    const host=app.querySelector('[data-trainplex-list]');
    if(host)mountTrainplex(host,fields=>api('project-ops',{...fields,project:'true-face-2026'}));
  }
  if(user.opsOwner&&admin)void showVerifiedShares(app,api);
  prepareQuestionEditors(app);
  if (tab === "notifications") {openInbox(app); if(focused)void openThread(record);} 
  if (tab === "learning" && learner) observePrices(app, "learning");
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
          if (!detail) target.scrollIntoView({ block: "center" });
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
  if (kind === "start") {
    input.answers = formAnswers(form, fields);
    input.ref=pendingInvite(getSession().email,input.id);
  }
  app.inert = true;
  try {
    if (kind === "admin-invite") {
      const email = input.address,
        status = form
          .closest(".work-row")
          .querySelector("[data-invite-status]");
      const result = await api("admin-invite", { address: email });
      clearFormDraft(form);
      status.textContent =
        result.status === "already_admin"
          ? email + " is already an administrator."
          : "Invitation email sent to " + email + ".";
      return;
    }
    if(kind==='campaign'){
      const file=form.querySelector('[data-pick-upload]')?.files?.[0];
      if(input.removeArt)delete input.art;
      else if(file){
        if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5000000)throw Error('Choose a PNG, JPEG or WebP under 5 MB.');
        const bitmap=await createImageBitmap(file);
        const canvas=document.createElement('canvas');
        canvas.width=canvas.height=96;
        const size=Math.min(bitmap.width,bitmap.height);
        canvas.getContext('2d').drawImage(bitmap,(bitmap.width-size)/2,(bitmap.height-size)/2,size,size,0,0,96,96);
        bitmap.close();
        input.art=canvas.toDataURL('image/jpeg',.68);
        if(input.art.length>8200)input.art=canvas.toDataURL('image/jpeg',.4);
      }
    }
    const result = await change(kind, input);
    clearFormDraft(form);
    if (kind === "deliver") {
      try {
        sessionStorage.removeItem(
          draftKey(getSession().email, input.task, input.submission),
        );
      } catch {}
      openTask = input.task;
    }
    if (kind === "client-project") {try{sessionStorage.removeItem(briefDraftKey);}catch{} forgetDraft(["contact"]);}
    if (kind === "task") {
      editingTask = null;
      openTask = result;
    }
    if (kind === "task-status") openTask = input.task;
    if (kind === "start") {rememberInvite(getSession().email,input.id,null);openTask = input.id;}
    if (kind === "start" || kind === "deliver")
      void offerBrowserPush(api, getSession()?.email, kind === "deliver" ? "submission" : "application").catch(() => {});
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
        "delete-account": "Account deleted permanently.",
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
      if (a === "refresh-finances") return location.reload();
      if (a === "edit" || a === "project-edit") editingTask = id;
      if (a === "duplicate") editingTask = "copy/" + id;
      if (a === "create-task") editingTask = "";
      if (a === "cancel-edit") editingTask = null;
      if (a === "toggle") {
        if(tasks().find(t=>t.id===id)?.status==="published"&&!window.confirm("Unpublish this project? Contributors will lose access until it is published again."))return;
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
            c.testRange ? "Price test" : c.price ? "Paid" : "Free",
            c.testRange ?? c.price,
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
      if(a==="skip-invite"){
        rememberInvite(user.email,id,null);
        render();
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
        const result = await change("start", { id,ref:pendingInvite(user.email,id) });
        rememberInvite(user.email,id,null);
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
    (getSession()?.role==="admin" && ["/workspace/payouts","/workspace/projects"].includes(url.pathname)) ||
    url.pathname === "/workspace/operations" ||
    url.pathname === "/workspace/checkin" ||
    url.pathname === "/workspace/voice" ||
    url.pathname === "/workspace/voices" ||
    url.pathname === "/workspace/courses/editor" ||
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
  watchWorkspaceForms(app,user,filterList);
  if(user.role==="admin" && location.pathname==="/workspace/tasks"){
    const active=readDraft(["builder",user.email]);
    if(active==="" || typeof active==="string" && tasks().some(t=>active===t.id||active==="copy/"+t.id))editingTask=active;
  }
  window.addEventListener("popstate", onTabChange);
  if(user.role==="contributor")document.addEventListener("visibilitychange",()=>{
    trackNavigation(location.pathname);
  });
  if (!redirectToCourse()) render();
}

