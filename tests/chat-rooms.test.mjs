import { test } from "node:test";
import assert from "node:assert/strict";
import { workspaceRooms } from "../public/assets/chat-rooms.js";

const user = { role: "contributor", email: "one@example.test" };
const tasks = [
  { id: "a", title: "One", status: "published", projectId: "project" },
  { id: "b", title: "Two", status: "published", projectId: "project" },
  { id: "c", title: "Three", status: "draft" },
  {
    id: "d",
    title: "Four",
    status: "published",
    assignee: "other@example.test",
  },
  { id: "e", title: "Five", status: "published" },
];
const ids = (rooms) => rooms.map((room) => room.tasks.map((t) => t.id));
test("admin can open chats without previews and each task has its own room", () => {
  const rooms = workspaceRooms({ role: "admin" }, tasks, [], true);
  assert.deepEqual(ids(rooms), [
    ["@community"],
    ["a"],
    ["b"],
    ["c"],
    ["d"],
    ["e"],
  ]);
  assert.ok(rooms.every((room) => !room.preview && !room.project));
  assert.deepEqual(rooms[4].tasks[0], { id: "d", title: "Four" });
});
test("chat fallback only shows eligible started work and honours the task switch", () => {
  const joined = ["a", "c", "d"];
  assert.deepEqual(ids(workspaceRooms(user, tasks, joined, true)), [
    ["@community"],
    ["a"],
  ]);
  assert.deepEqual(ids(workspaceRooms(user, tasks, joined, false)), [
    ["@community"],
  ]);
  for (const account of [
    null,
    { role: "client" },
    { role: "admin", paused: true },
  ]) {
    assert.deepEqual(workspaceRooms(account, tasks, joined, true), []);
  }
});
