import { person, disabled } from "./studio-cloud.js";
import { hydrate } from "./contributor-state.js";
import {loadStage} from "./journey.mjs";
const stage=loadStage();
if(person.role==='contributor'&&stage.done)person.name=stage.profile.name;
const email = "contributor@example.org";
const date = "2026-12-10T09:00:00Z";
const jobs = [
  [
    "speech",
    "English conversation recording",
    "Speech and transcription",
    4,
    "Record a clear, natural conversation in a quiet room.",
  ],
  [
    "images",
    "Road sign bounding boxes",
    "Image annotation",
    3.5,
    "Draw tight boxes around each legible road sign.",
  ],
  [
    "video",
    "Product walkthrough",
    "Video collection",
    5,
    "Record a short demonstration of an everyday object.",
  ],
  [
    "review",
    "Audio quality review",
    "Dataset QA",
    2.5,
    "Check recordings for distortion and background noise.",
  ],
].map(([id, title, skill, reward, description], i) => ({
  id,
  title,
  skill,
  reward,
  description,
  currency: "USD",
  status: "published",
  submissionLimit: i ? 1 : 5,
  requiresApproval: i === 2,
  questions: i === 2 ? ["What device will you use?"] : [],
  instructions: "Use only material you have permission to share.",
}));
const rows = [0, 0, 3].map((index, i) => ({
  id: "item-" + i,
  task: jobs[index].id,
  email,
  date,
  number: i === 1 ? 2 : 1,
  status: i === 2 ? "Submitted" : "Approved",
  reward: jobs[index].reward,
  currency: "USD",
  title: jobs[index].title,
  work: "Sample recording",
  feedback: "Clear audio",
  reviewedAt: i === 2 ? undefined : date,
}));
const inbox = { unread: 0, items: [] };
const data = {
  journeyPreview:!new URLSearchParams(location.search).has('classic'),
  get learningRewards(){return loadStage().ledger},
  trackMembers:stage.joins.map(track=>({track,email,id:email+'/'+track,equipment:[]})),
  "vetella-test-tasks": jobs,
  "vetella-test-profiles": [
    { ...person, role: "contributor", name: "Amina Kato", ...(stage.done?{...stage.profile,languageRows:stage.profile.langs,languages:stage.profile.langs.map(l=>l.name).join(", ")}:{}), email },
  ],
  ["vetella-test-started:" + email]: ["speech", "review"],
  "vetella-task-submissions": rows,
  taskDiscussionsEnabled: true,
  ["vetella-academy-progress-v1:" + email]: { foundations: { lessons: [0] } },
  notificationUnread: 0,
};
const community = [
  {
    id: "welcome",
    author: "Vetella operations",
    admin: true,
    date,
    text: "Welcome to the community. What are you working on this week?",
  },
];
const taskMessages = [
  {
    id: "one",
    author: "Project team",
    date,
    text: "Welcome! Ask questions about the recording instructions here.",
    private: false,
  },
];
const feeds = new Map([
  ["@community", community],
  ["speech", taskMessages],
  [
    "review",
    [
      {
        id: "two",
        author: "Alex",
        text: "Can we review a second clip today?",
        date,
      },
    ],
  ],
]);
export async function workspaceSnapshot() {
  return {
    user: location.pathname.startsWith("/academy") ? null : person,
    data,
  };
}
export async function refreshWorkspace() {
  const view = await workspaceSnapshot();
  hydrate(view);
  return view;
}
export const signIn = disabled;
export const endSession = disabled;
export const signOut = () => location.replace("/auth");
export const change = disabled;
export async function api(action, input = {}) {
  if(action==="browser-push")return {configured:false,enabled:false};
  if(action==="studio-read")return {access:"admin",editions:{}};
  if (["document", "editor-document"].includes(action)) {
    const docs = await (await fetch("/assets/example-courses.json")).json();
    return docs[input.id];
  }
  if (action === "notifications" || action === "notification-read")
    return inbox;
  if (action === "chats")
    return [
      { id: "@community", title: "Community" },
      ...jobs.filter(
        (j) =>
          person.role === "admin" ||
          data["vetella-test-started:" + email].includes(j.id),
      ),
    ].map(({ id, title }) => {
      const last = feeds.get(id)?.at(-1);
      return {
        tasks: [{ id, title }],
        preview: last?.private ? "Private message" : last?.text,
        date: last?.date,
      };
    });
  if (!feeds.has(input.task)) feeds.set(input.task, []);
  const messages = feeds.get(input.task);
  if (action === "discussion") return { messages, older: false };
  if (action === "chat-file") return messages.find(m=>m.id===input.id)?.file;
  if (action === "discussion-post") {
    const parent = messages.find((m) => m.id === input.parent);
    messages.push({
      id: crypto.randomUUID(),
      mine: true,
      author: person.name,
      date: new Date().toISOString(),
      text: input.text || input.file?.name,
      file: input.file,
      private: parent?.private || input.visibility === "private",
      quote: parent?.text,
    });
    return { messages, older: false };
  }
  disabled();
}
