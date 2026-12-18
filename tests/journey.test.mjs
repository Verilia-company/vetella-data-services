import test from "node:test";
import assert from "node:assert/strict";
import { balance, empty, paths, fit, record, review, mission, week, loadStage, key } from "../public/assets/journey.mjs";
import { wallet } from "../public/assets/learning-points.js";
const [image, speech, video, writing, translation, ai, expert, qa] = paths;
const now = Date.parse("2026-12-18T12:00:00Z");
const text = ["a sample", "another sample", "third sample"];
const clips = [1, 2, 3].map((key2) => ({ size: 123, key: key2 }));
test("all four tracks have activities", () => {
  assert.equal(new Set(paths.map((t) => t.track)).size, 4);
  assert.equal(new Set(paths.map((t) => t.id)).size, 8);
});
test("all activities reject incomplete attempts without credit", () => {
  for (const path of paths) {
    const s = empty();
    assert.throws(() => record(s, path, [], {}));
    assert.equal(balance(s), 0);
  }
});
test("retakes teach without repeated credit or erasing a stronger score", () => {
  for (const path of [image, ai, qa]) {
    const s = empty();
    record(s, path, [0, 0, 0], {}, now);
    assert.equal(fit(s, path.id), "Trainable");
    record(s, path, path.correct, {}, now);
    record(s, path, [0, 0, 0], {}, now);
    assert.equal(s.records[path.id].score, 3);
    assert.equal(balance(s), 10);
    assert.equal(wallet("contributor@example.org", s.ledger, []).available, 10);
    assert.equal(fit(s, path.id), "Needs information");
    s.profile.hours = "5–9";
    assert.equal(fit(s, path.id), "Ready for shortlist");
    assert.equal(fit(s, path.id, "", true), "Needs human review");
  }
});
test("manual work earns once, only after review and supports revision", () => {
  for (const path of [speech, video, writing, translation, expert]) {
    const s = empty(), answers = path.media ? clips : text;
    record(s, path, answers, {}, now);
    assert.equal(balance(s), 0);
    assert.throws(() => record(s, path, answers, {}, now));
    review(s, path, "Retry", "Try again", now);
    assert.equal(balance(s), 0);
    record(s, path, answers, {}, now);
    review(s, path, "Qualified", "Clear samples", now);
    assert.equal(balance(s), path.points);
    assert.throws(() => review(s, path, "Qualified", "Duplicate", now));
  }
});
test("speech evidence stays language specific", () => {
  const s = empty();
  s.profile.langs = [{ name: "Luganda" }, { name: "Lugbara" }];
  s.profile.hours = "5–9";
  record(s, speech, clips, { language: "Luganda" }, now);
  review(s, speech, "Qualified", "Good", now);
  assert.equal(fit(s, "speech", "Lugbara"), "Needs a sample");
  assert.equal(fit(s, "speech", "Luganda"), "Ready for shortlist");
  s.profile.hours = "Unavailable";
  assert.equal(fit(s, "speech", "Luganda"), "Unavailable");
});
test("weekly rewards need two different activities and a lesson, reset on Monday in Uganda", () => {
  const s = empty();
  record(s, ai, ai.correct, {}, now);
  record(s, ai, ai.correct, {}, now);
  s.events.push({ type: "lesson", at: now });
  mission(s, now);
  assert.equal(balance(s), 10);
  record(s, image, image.correct, {}, now);
  mission(s, now);
  assert.equal(balance(s), 30);
  assert.deepEqual(mission(s, now + 6048e5), [0, false]);
  const monday = Date.parse("2026-12-20T21:00:00Z");
  assert.notEqual(week(monday), week(monday - 1));
});
test("draft survives storage round trip, clears on submission", () => {
  const s = empty();
  s.drafts.annotation = { index: 1, answers: [2], time: 20 };
  globalThis.localStorage = { getItem: (k) => k === key ? JSON.stringify(s) : null };
  const restored = loadStage();
  delete globalThis.localStorage;
  assert.deepEqual(restored.drafts, s.drafts);
  record(restored, image, image.correct, {}, now);
  assert.equal(restored.drafts.annotation, void 0);
});
test("reject repeated media", () => assert.throws(() => record(empty(), speech, Array(3).fill(clips[0]), {}, now)));
