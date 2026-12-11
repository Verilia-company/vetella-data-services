// Canonicalize bookmarked tabs only after the session identifies allowed sections.
const bookmarks = {
  Home: "overview",
  Tasks: "tasks",
  Learn: "learning",
  More: "more",
};
export function workspaceRoute(url, tabs) {
  const section = url.pathname.split("/")[2];
  const hash = url.hash.slice(1);
  const requested =
    section || (Object.hasOwn(bookmarks, hash) ? bookmarks[hash] : hash);
  const tab =
    requested === "more" || Object.hasOwn(tabs, requested)
      ? requested
      : "overview";
  const query = new URLSearchParams(url.search);
  query.delete("ref");
  if (requested && tab !== requested) query.delete("item");
  if (tab==="tasks" && query.get("item") && query.has("discussion") && Object.hasOwn(tabs,"community")) {
    query.delete("discussion");
    return {tab:"community",path:"/workspace/community?"+query,record:query.get("item")};
  }
  const path =
    "/workspace" +
    (tab === "overview" ? "" : "/" + tab) +
    (query.size ? "?" + query : "");
  return {
    tab,
    path,
    record: query.get("item"),
    discussion: query.has("discussion"),
  };
}
