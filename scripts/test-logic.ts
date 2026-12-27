// Run with: npm test
import assert from "node:assert/strict";
import * as L from "../src/logic.ts";
const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();
let n = 0;
const test = (name: string, f: () => void) => { f(); n++; console.log("ok", name); };

test("old groups carry over", () => {
  const d = L.migrateGroups([{ id: "1", title: "Food", items: [{ id: "2", title: "Milk", done: false }, { id: "3", title: "Eggs", done: true }] }]);
  assert.deepEqual(d.categories.map((c) => c.name), ["Reminders", "Food"]);
  assert.deepEqual(d.reminders.map((r) => [r.title, r.done, r.categoryId]), [["Milk", false, "g1"], ["Eggs", true, "g1"]]);
  assert.equal(L.migrateGroups(null).reminders.length, 0);
});
test("the 31st stays the 31st", () => {
  const a = at(2026, 1, 31, 9);
  assert.equal(L.nextOccurrence(a, "monthly", a), at(2026, 2, 28, 9));
  assert.equal(L.nextOccurrence(a, "monthly", at(2026, 2, 28, 9)), at(2026, 3, 31, 9));
  assert.equal(L.nextOccurrence(at(2024, 2, 29, 9), "yearly", at(2027, 3, 1)), at(2028, 2, 29, 9));
});
test("next occurrence matches a slow count", () => {
  for (const rep of ["daily", "weekly", "monthly", "yearly"] as const)
    for (let i = 0; i < 300; i++) {
      const a = at(2024, 1 + (i % 12), 1 + (i % 31), i % 24, 30);
      const after = a + i * 5.3 * 86400_000;
      let k = 0;
      while (L.occurrence(a, rep, k) <= after) k++;
      assert.equal(L.nextOccurrence(a, rep, after), L.occurrence(a, rep, k));
    }
});
test("ticking a repeat moves it on, ticking a single finishes it", () => {
  const due = at(2026, 5, 1, 18);
  const r = L.makeReminder({ title: "x", dueAt: due, repeat: "daily" });
  assert.equal(L.completeReminder(r, at(2026, 5, 1, 12)).dueAt, at(2026, 5, 2, 18));
  assert.equal(L.completeReminder(r, at(2026, 5, 4, 12)).dueAt, at(2026, 5, 4, 18));
  assert.equal(L.completeReminder({ ...r, repeat: "none" }, due).done, true);
});
test("alarms", () => {
  const now = at(2026, 5, 1, 12);
  const mk = (dueAt: number, repeat: any) => L.makeReminder({ dueAt, repeat });
  assert.deepEqual(L.planTriggers(mk(at(2026, 5, 1, 18), "none"), now), [{ kind: "date", at: at(2026, 5, 1, 18) }]);
  assert.deepEqual(L.planTriggers(mk(at(2026, 4, 1, 18), "none"), now), []);
  assert.deepEqual(L.planTriggers(mk(at(2026, 5, 1, 18), "daily"), now), [{ kind: "daily", hour: 18, minute: 0 }]);
  const later = L.planTriggers(mk(at(2026, 5, 9, 18), "daily"), now); // must not ring before the 9th
  assert.equal(later.length, 10);
  assert.deepEqual(later[0], { kind: "date", at: at(2026, 5, 9, 18) });
  assert.equal(L.planTriggers(mk(at(2026, 4, 30, 9), "monthly"), now)[0].kind, "date");
  assert.deepEqual(L.planTriggers(mk(at(2026, 5, 4, 9), "weekly"), now), [{ kind: "weekly", weekday: 2, hour: 9, minute: 0 }]);
  assert.deepEqual(L.planTriggers({ ...mk(now + 9e6, "none"), done: true }, now), []);
  const early = L.completeReminder(mk(at(2026, 5, 1, 18), "daily"), now); // done early: silent tonight
  assert.deepEqual(L.planTriggers(early, now)[0], { kind: "date", at: at(2026, 5, 2, 18) });
});
test("dragging in a filtered list leaves other items alone", () => {
  const all = ["a", "b", "c", "d", "e"].map((id) => ({ id }));
  const out = L.reorderSubset(all, [{ id: "e" }, { id: "b" }, { id: "d" }]);
  assert.equal(out.map((x) => x.id).join(""), "aecbd");
  assert.deepEqual(L.move([1, 2, 3], 0, 2), [2, 3, 1]);
  assert.deepEqual(L.move([1, 2, 3], 0, -1), [1, 2, 3]);
});
test("today includes overdue but not tomorrow", () => {
  const now = at(2026, 5, 1, 12), v = { kind: "smart", id: "today" } as const;
  const f = (dueAt: number | null) => L.inView(L.makeReminder({ dueAt }), v, now);
  assert.deepEqual([f(at(2026, 4, 2)), f(at(2026, 5, 1, 23, 59)), f(at(2026, 5, 2)), f(null)], [true, true, false, false]);
  assert.equal(L.defaultDue(v, at(2026, 5, 1, 23, 30)), at(2026, 5, 1, 23, 59));
  assert.equal(L.defaultDue(v, at(2026, 5, 1, 14, 20)), at(2026, 5, 1, 15));
});
test("typing offers matching completed items", () => {
  const now = at(2026, 5, 1, 12), v = { kind: "category", id: "w" } as const;
  const d = L.emptyData();
  const add = (title: string, done: boolean, doneAt = 1, categoryId = "w") => d.reminders.push(L.makeReminder({ title, done, doneAt, categoryId }));
  add("Whole milk", true, 1); add("whole Milk", true, 5); add("Jalapeño", true); add("Eggs", true); add("Eggs", false); add("Milk", true, 9, "other");
  const f = (q: string, view: any = v) => L.suggestDone(d, view, q, now).map((r) => r.title);
  assert.deepEqual(f("mil"), ["whole Milk"]); // newest copy, this list only
  assert.deepEqual(f("milk wh"), ["whole Milk"]);
  assert.deepEqual(f("ilk"), []);
  assert.deepEqual(f("jalapen"), ["Jalapeño"]);
  assert.deepEqual(f("egg"), []); // already on the list
  assert.deepEqual(f("  "), []);
  assert.deepEqual(f("milk", { kind: "smart", id: "all" }), ["Milk", "whole Milk"]);
  for (let i = 0; i < 8; i++) add(`Cheese ${i}`, true);
  assert.equal(f("ch").length, 8); // every match, no limit
});
test("restoring drops an old date but keeps a future one", () => {
  const now = at(2026, 5, 1, 12);
  const mk = (dueAt: number | null) => L.makeReminder({ dueAt, done: true, doneAt: 1, checklist: [{ id: "1", title: "a", done: true }] });
  const old = L.reviveReminder(mk(now - 1), now, null);
  assert.deepEqual([old.done, old.dueAt, old.anchorAt, old.checklist[0].done], [false, null, null, false]);
  assert.equal(L.reviveReminder(mk(now + 5), now, null).dueAt, now + 5);
  assert.equal(L.reviveReminder(mk(now - 5), now, now + 9).anchorAt, now + 9);
});
test("photos in use", () => {
  const d = L.emptyData();
  d.categories[0].photos = ["a"];
  d.reminders.push(L.makeReminder({ title: "x", photos: ["b", "c"], done: true }), L.makeReminder({ title: "y" }));
  assert.deepEqual([...L.usedPhotos(d)], ["a", "b", "c"]);
});
test("starred items come first in every sort", () => {
  const d = L.emptyData();
  for (const [title, starred] of [["d", false], ["c", true], ["b", false], ["a", true]] as const) d.reminders.push(L.makeReminder({ title, starred }));
  const f = () => L.activeIn(d, { kind: "smart", id: "all" }, Date.now()).map((r) => r.title).join("");
  assert.equal(f(), "cadb");
  d.settings.sort = "title";
  assert.equal(f(), "acbd");
  d.settings.sort = "custom";
  d.reminders[1].starred = false; // unstarring returns it to its old place
  assert.equal(f(), "adcb");
});
test("saving an edit keeps what changed meanwhile", () => {
  const now = at(2026, 5, 1, 12);
  const old = L.makeReminder({ title: "Pills", dueAt: at(2026, 5, 1, 9), repeat: "daily" });
  const latest = L.completeReminder(old, now); // Complete tapped on the alert while the editor was open
  const s = L.applyEdit(old, { ...old, title: "Vitamins" }, latest, now);
  assert.deepEqual([s.title, s.dueAt], ["Vitamins", at(2026, 5, 2, 9)]);
  const cleared = L.applyEdit({ ...old, snoozeUntil: 5 }, { ...old, snoozeUntil: 5, dueAt: null, anchorAt: null, repeat: "none" }, undefined, now);
  assert.deepEqual([cleared.dueAt, cleared.snoozeUntil, L.planTriggers(cleared, now).length], [null, null, 0]);
});
test("a repeat started in the past goes to its next date", () => {
  const now = at(2026, 5, 1, 12), r = L.makeReminder({ title: "x" }), past = at(2026, 5, 1, 9);
  assert.equal(L.applyEdit(r, { ...r, dueAt: past, anchorAt: past, repeat: "monthly" }, undefined, now).dueAt, at(2026, 6, 1, 9));
  assert.equal(L.applyEdit(r, { ...r, dueAt: past, anchorAt: past }, undefined, now).dueAt, past);
});
test("a new time brings a completed reminder back so it can alert", () => {
  const now = at(2026, 5, 1, 12), r = L.makeReminder({ title: "x", done: true, doneAt: 1 }), due = at(2026, 5, 2, 9);
  const s = L.applyEdit(r, { ...r, dueAt: due, anchorAt: due }, r, now);
  assert.deepEqual([s.done, L.planTriggers(s, now).length], [false, 1]);
  assert.equal(L.applyEdit(r, { ...r, title: "y" }, r, now).done, true);
});
test("undo puts items back in place, search ignores accents", () => {
  const all = ["a", "b", "c", "d"].map((id) => ({ id }));
  assert.equal(L.putBack([all[1], all[3]], all, new Set(["a", "c"])).map((x) => x.id).join(""), "abcd");
  const d = L.emptyData();
  d.reminders.push(L.makeReminder({ title: "Pizza Rústicas" }));
  assert.deepEqual([L.search(d, "rustica").length, L.search(d, "RÚSTICA").length], [1, 1]);
});
test("a category moves to the top when its content changes", () => {
  const d = L.emptyData();
  d.categories = ["a", "b", "c"].map((id) => ({ id, name: id, color: "blue" as const }));
  const [r1, r2] = [L.makeReminder({ title: "1", categoryId: "b" }), L.makeReminder({ title: "2", categoryId: "c" })];
  d.reminders = [r1, r2];
  const f = (next: Partial<typeof d>) => L.bumpChanged(d, { ...d, ...next }).categories.map((c) => c.id).join("");
  assert.equal(f({ reminders: [r1, { ...r2, done: true }] }), "cab"); // ticked
  assert.equal(f({ reminders: [r1] }), "cab"); // deleted
  assert.equal(f({ reminders: [L.makeReminder({ title: "3", categoryId: "b" }), r1, r2] }), "bac"); // added
  assert.equal(f({ reminders: [{ ...r1, categoryId: "c" }, r2] }), "cab"); // moved to c
  assert.equal(f({ categories: d.categories.map((c) => (c.id === "c" ? { ...c, photos: ["p"] } : c)) }), "cab");
  assert.equal(f({ reminders: [r2, r1] }), "abc"); // dragged
  assert.equal(f({ reminders: [r1, { ...r2 }] }), "abc"); // saved without a change
  assert.equal(f({ reminders: [] }), "abc"); // several at once
  assert.equal(f({ categories: d.categories.map((c) => ({ ...c, name: "x" })) }), "abc"); // renamed
});
test("backup survives a round trip, and other files are refused", () => {
  const d = L.emptyData();
  d.categories.push({ id: "w", name: "Walmart", color: "green", photos: ["a.jpg"] });
  d.reminders = [
    L.makeReminder({ title: "Milk", categoryId: "w", starred: true, photos: ["b.jpg"], checklist: [{ id: "1", title: "2%", done: true }] }),
    L.makeReminder({ title: "Pay", dueAt: at(2026, 5, 1, 9), repeat: "monthly" }),
  ];
  const b = L.readBackup("\uFEFF" + JSON.stringify({ app: "RemindMe", version: 1, savedAt: 5, data: d, photos: { "a.jpg": "xx" } }));
  assert.deepEqual(b.data, d);
  assert.deepEqual(b.photos, { "a.jpg": "xx" });
  for (const bad of ["", "{", "null", "[]", "{}", JSON.stringify(d), JSON.stringify({ app: "RemindMe", version: 1, data: {} }), JSON.stringify({ app: "RemindMe", version: 2, data: d })])
    assert.throws(() => L.readBackup(bad));
});
test("saved data is repaired without losing items", () => {
  const d = L.readData({ categories: [null, { id: "x" }], reminders: [null, { id: "1", title: "A", categoryId: "gone", dueAt: "soon", repeat: "hourly" }] });
  assert.deepEqual(d.categories.map((c) => [c.id, c.name]), [["x", "List"], ["default", "Reminders"]]);
  assert.deepEqual([d.reminders.length, d.reminders[0].categoryId, d.reminders[0].dueAt, d.reminders[0].repeat], [1, "default", null, "none"]);
});
test("list as a message, and lists for the widget", () => {
  const d = L.emptyData();
  d.reminders = [
    L.makeReminder({ title: "Milk" }),
    L.makeReminder({ title: "Fruit", starred: true, checklist: [{ id: "1", title: "Pears", done: false }, { id: "2", title: "Figs", done: true }] }),
    L.makeReminder({ title: "Old", done: true }),
  ];
  const active = L.activeIn(d, { kind: "category", id: "default" }, 0);
  assert.equal(L.listText("Shop", active), "Shop\n\u2022 Fruit\n   - Pears\n\u2022 Milk");
  const colors = { blue: "#111111" } as any;
  assert.deepEqual(L.widgetLists(d, colors, colors, 0).lists[0].items.map((i) => i.title), ["Fruit", "Milk"]);
});
console.log(`${n} tests passed`);
