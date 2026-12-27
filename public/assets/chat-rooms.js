// Titles only, from the already authorised workspace. Each message request
// still checks membership separately on the server.
export function workspaceRooms(user, tasks, started, enabled, trackRooms = []) {
  if (!user || user.paused || !["admin", "contributor"].includes(user.role))
    return [];
  const rooms = new Map();
  rooms.set("community", {
    tasks: [{ id: "@community", title: "Community" }],
    project: false,
  });
  // Track forums: members (and admins) only. The server checks membership again.
  for (const t of trackRooms)
    rooms.set("track:" + t.id, { tasks: [{ id: "@track:" + t.id, title: t.title }], project: false, track: true });
  if (!enabled) return [...rooms.values()];
  const joined = new Set(started);
  for (const task of tasks) {
    if (!task.id || task.id === "@community") continue;
    if (
      user.role !== "admin" &&
      (task.status !== "published" ||
        (task.assignee && task.assignee !== user.email) ||
        !joined.has(task.id) ||
        (task.external && (!task.external.ready || task.external.withdrawn)))
    )
      continue;
    const key = "task:" + task.id;
    if (!rooms.has(key))
      rooms.set(key, { tasks: [], project: false });
    rooms.get(key).tasks.push({ id: task.id, title: task.title || "Task" });
  }
  return [...rooms.values()];
}
