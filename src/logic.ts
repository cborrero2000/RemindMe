// Pure functions only (no React, no native code) so scripts/test-logic.ts can check them.
import type { Category, Data, Reminder, Repeat, Sort, View } from "./types";
import type { CategoryColor } from "./theme";

export const DEFAULT_CATEGORY = "default";
const HOUR = 3600_000;
const DAY = 24 * HOUR;
const PERIOD: Record<Exclude<Repeat, "none">, number> = {
  daily: DAY,
  weekly: 7 * DAY,
  monthly: 28 * DAY,
  yearly: 365 * DAY,
};

let counter = 0;
export const newId = () => `${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const emptyData = (): Data => ({
  categories: [{ id: DEFAULT_CATEGORY, name: "Reminders", color: "blue" }],
  reminders: [],
  settings: { theme: "system", sort: "custom" },
});

export const makeReminder = (p: Partial<Reminder>): Reminder => ({
  id: newId(),
  title: "",
  notes: "",
  categoryId: DEFAULT_CATEGORY,
  checklist: [],
  starred: false,
  done: false,
  doneAt: null,
  createdAt: Date.now(),
  dueAt: null,
  anchorAt: p.dueAt ?? null,
  repeat: "none",
  snoozeUntil: null,
  ...p,
});

const text = (v: unknown) => (typeof v === "string" ? v : "");
const time = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const names = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : undefined);

/** Checks saved data and fills in anything missing. Throws when it is not our data at all. */
export function readData(raw: any): Data {
  if (!raw || !Array.isArray(raw.categories) || !Array.isArray(raw.reminders)) throw new Error("Not RemindMe data");
  const base = emptyData();
  const isColor = (c: unknown) => ["blue", "green", "orange", "red", "purple", "teal", "pink", "gray"].includes(c as string);
  const categories: Category[] = raw.categories
    .filter((c: any) => c && typeof c.id === "string")
    .map((c: any) => ({ ...c, name: text(c.name) || "List", color: isColor(c.color) ? c.color : "blue", ...(c.photos ? { photos: names(c.photos) } : null) }));
  if (!categories.some((c) => c.id === DEFAULT_CATEGORY)) categories.push(base.categories[0]);
  const known = new Set(categories.map((c) => c.id));
  const reminders: Reminder[] = raw.reminders
    .filter((r: any) => r && typeof r.id === "string")
    .map((r: any) => ({
      ...makeReminder({}),
      ...r,
      title: text(r.title),
      notes: text(r.notes),
      categoryId: known.has(r.categoryId) ? r.categoryId : DEFAULT_CATEGORY,
      checklist: Array.isArray(r.checklist)
        ? r.checklist.filter(Boolean).map((c: any) => ({ id: text(c.id) || newId(), title: text(c.title), done: !!c.done }))
        : [],
      ...(r.photos ? { photos: names(r.photos) } : null),
      starred: !!r.starred,
      done: !!r.done,
      doneAt: time(r.doneAt),
      createdAt: time(r.createdAt) ?? 0,
      dueAt: time(r.dueAt),
      anchorAt: time(r.anchorAt),
      repeat: r.repeat in REPEAT_LABEL ? r.repeat : "none",
      snoozeUntil: time(r.snoozeUntil),
    }));
  return { ...base, ...raw, categories, reminders, settings: { ...base.settings, ...raw.settings } };
}

export type Backup = { app: "RemindMe"; version: 1; savedAt: number; data: Data; photos: Record<string, string> };
export function readBackup(file: string): Backup {
  const b = JSON.parse(file.replace(/^\uFEFF/, ""));
  if (b?.app !== "RemindMe") throw new Error("Not a RemindMe backup");
  if (b.version !== 1) throw new Error("This backup was made by a newer version");
  const photos = Object.fromEntries(Object.entries(b.photos ?? {}).filter(([, v]) => typeof v === "string")) as Record<string, string>;
  return { app: "RemindMe", version: 1, savedAt: time(b.savedAt) ?? 0, data: readData(b.data), photos };
}

/** A list as plain text, for sending in a message. */
export const listText = (title: string, items: Reminder[]) =>
  [title, ...items.flatMap((r) => [`\u2022 ${rowTitle(r)}`, ...r.checklist.filter((c) => !c.done && c.title !== rowTitle(r)).map((c) => `   - ${c.title}`)])].join("\n");
export const rowTitle = (r: Reminder) => r.title || r.checklist[0]?.title || r.notes || (r.photos?.length ? "Photo" : "Untitled");

/** What the home screen widgets need to know. */
export const widgetLists = (d: Data, light: Record<CategoryColor, string>, dark: Record<CategoryColor, string>, now: number) => ({
  lists: d.categories.map((c) => ({
    id: c.id,
    name: c.name,
    light: light[c.color],
    dark: dark[c.color],
    items: activeIn(d, { kind: "category", id: c.id }, now).map((r) => ({ id: r.id, title: rowTitle(r), due: r.dueAt })),
  })),
});

/** Version 1 stored [{id,title,items:[{id,title,done}]}] under "groups". */
export function migrateGroups(groups: unknown): Data {
  const data = emptyData();
  if (!Array.isArray(groups)) return data;
  const colors: CategoryColor[] = ["green", "orange", "purple", "teal", "pink", "red", "blue"];
  groups.forEach((g, gi) => {
    if (!g || typeof g !== "object") return;
    const id = `g${g.id ?? newId()}`;
    data.categories.push({ id, name: String(g.title ?? "List").trim() || "List", color: colors[gi % colors.length] });
    (Array.isArray(g.items) ? g.items : []).forEach((i: any, ii: number) => {
      if (!i) return;
      data.reminders.push(
        makeReminder({
          id: `${id}-${i.id ?? ii}`,
          title: String(i.title ?? ""),
          categoryId: id,
          done: !!i.done,
          doneAt: i.done ? Date.now() : null,
          createdAt: Number(i.id) || Date.now(),
        }),
      );
    });
  });
  return data;
}

/* ---------- Dates ---------- */
export const startOfDay = (t: number) => new Date(t).setHours(0, 0, 0, 0);
export const addDays = (t: number, n: number) => {
  const d = new Date(t);
  d.setDate(d.getDate() + n);
  return d.getTime();
};
export const atHour = (t: number, h: number) => new Date(t).setHours(h, 0, 0, 0);

export function occurrence(anchor: number, repeat: Repeat, k: number): number {
  const d = new Date(anchor);
  if (repeat === "daily") d.setDate(d.getDate() + k);
  else if (repeat === "weekly") d.setDate(d.getDate() + 7 * k);
  else if (repeat === "monthly" || repeat === "yearly") {
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + (repeat === "monthly" ? k : 12 * k));
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  }
  return d.getTime();
}

/** First occurrence strictly after `after`. */
export function nextOccurrence(anchor: number, repeat: Repeat, after: number): number {
  if (repeat === "none" || anchor > after) return anchor;
  // Start a little early (months and leap years vary in length), then walk forward.
  const longest = repeat === "monthly" ? 31 * DAY : repeat === "yearly" ? 366 * DAY : PERIOD[repeat];
  let k = Math.max(0, Math.floor((after - anchor) / longest) - 1);
  while (occurrence(anchor, repeat, k) <= after) k++;
  return occurrence(anchor, repeat, k);
}

/** Ticking a repeating reminder moves it to its next date instead of finishing it. */
export function completeReminder(r: Reminder, now: number): Reminder {
  if (r.repeat !== "none" && r.dueAt) {
    return {
      ...r,
      dueAt: nextOccurrence(r.anchorAt ?? r.dueAt, r.repeat, Math.max(now, r.dueAt)),
      snoozeUntil: null,
      checklist: r.checklist.map((c) => ({ ...c, done: false })),
    };
  }
  return { ...r, done: true, doneAt: now, snoozeUntil: null };
}

/**
 * What to store when the editor saves. Only the fields the person changed are taken from `edited`, because
 * the reminder may have moved on meanwhile (for example Complete was tapped on its alert).
 */
export function applyEdit(initial: Reminder, edited: Reminder, latest: Reminder | undefined, now: number): Reminder {
  const changed = (Object.keys(edited) as (keyof Reminder)[]).filter((k) => JSON.stringify(edited[k]) !== JSON.stringify(initial[k]));
  const r: Reminder = latest ? { ...latest, ...Object.fromEntries(changed.map((k) => [k, edited[k]])) } : { ...edited };
  if (!changed.includes("dueAt") && !changed.includes("repeat")) return r;
  r.snoozeUntil = null;
  if (!r.dueAt) return r;
  // A repeat that starts in the past goes straight to its next date instead of showing as overdue.
  if (r.repeat !== "none" && r.dueAt <= now) r.dueAt = nextOccurrence(r.anchorAt ?? r.dueAt, r.repeat, now);
  // A new time on a completed reminder means it is wanted again; completed ones never alert.
  if (r.done && r.dueAt > now) return { ...r, done: false, doneAt: null };
  return r;
}

export type Trigger =
  | { kind: "date"; at: number }
  | { kind: "daily"; hour: number; minute: number }
  | { kind: "weekly"; weekday: number; hour: number; minute: number }
  | { kind: "monthly"; day: number; hour: number; minute: number }
  | { kind: "yearly"; month: number; day: number; hour: number; minute: number };

/** Which alarms the phone should hold for one reminder. */
export function planTriggers(r: Reminder, now: number): Trigger[] {
  if (r.done) return [];
  const out: Trigger[] = [];
  if (r.snoozeUntil && r.snoozeUntil > now) out.push({ kind: "date", at: r.snoozeUntil });
  if (!r.dueAt) return out;
  if (r.repeat === "none") {
    if (r.dueAt > now) out.push({ kind: "date", at: r.dueAt });
    return out;
  }
  const anchor = r.anchorAt ?? r.dueAt;
  const first = r.dueAt > now ? r.dueAt : nextOccurrence(anchor, r.repeat, now);
  const a = new Date(anchor);
  const f = new Date(first);
  const time = { hour: f.getHours(), minute: f.getMinutes() };
  // An open-ended phone alarm fires at the very next match, so only use one when that IS `first`.
  const startsNow = occurrence(first, r.repeat, -1) <= now;
  const fixedDay = a.getDate() <= 28 || (r.repeat === "yearly" && a.getMonth() !== 1);
  if (startsNow) {
    if (r.repeat === "daily") return [...out, { kind: "daily", ...time }];
    if (r.repeat === "weekly") return [...out, { kind: "weekly", weekday: f.getDay() + 1, ...time }];
    if (r.repeat === "monthly" && fixedDay) return [...out, { kind: "monthly", day: f.getDate(), ...time }];
    if (r.repeat === "yearly" && fixedDay)
      return [...out, { kind: "yearly", month: f.getMonth(), day: f.getDate(), ...time }];
  }
  // Otherwise hold the next 10 dates; they are topped up whenever the app opens.
  let at = first;
  for (let i = 0; i < 10; i++) {
    out.push({ kind: "date", at });
    at = nextOccurrence(anchor, r.repeat, at);
  }
  return out;
}

/* ---------- Lists ---------- */
export function inView(r: Reminder, v: View, now: number): boolean {
  if (v.kind === "category") return r.categoryId === v.id;
  switch (v.id) {
    case "today":
      return !!r.dueAt && r.dueAt < addDays(startOfDay(now), 1);
    case "scheduled":
      return !!r.dueAt;
    case "important":
      return r.starred;
    case "noalert":
      return !r.dueAt;
    default:
      return true;
  }
}

export function sortReminders(list: Reminder[], sort: Sort): Reminder[] {
  if (sort === "custom") return list;
  const l = [...list];
  if (sort === "time") l.sort((a, b) => (a.dueAt ?? Infinity) === (b.dueAt ?? Infinity) ? 0 : (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity));
  if (sort === "created") l.sort((a, b) => b.createdAt - a.createdAt);
  if (sort === "title") l.sort((a, b) => a.title.localeCompare(b.title));
  return l;
}

/** Starred ones first; within each half the order stays as it was. */
export const starredFirst = (list: Reminder[]) => [...list.filter((r) => r.starred), ...list.filter((r) => !r.starred)];

export const activeIn = (d: Data, v: View, now: number) =>
  v.kind === "smart" && v.id === "completed" ? [] : starredFirst(sortReminders(d.reminders.filter((r) => !r.done && inView(r, v, now)), d.settings.sort));
export const doneIn = (d: Data, v: View, now: number) =>
  d.reminders.filter((r) => r.done && inView(r, v, now)).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0));

/** Put `subset` (some of `all`, in a new order) back into the slots those items already use. */
export function reorderSubset<T extends { id: string }>(all: T[], subset: T[]): T[] {
  const ids = new Set(subset.map((s) => s.id));
  const byId = new Map(all.map((x) => [x.id, x]));
  const queue = subset.map((s) => byId.get(s.id)).filter((x): x is T => !!x);
  let i = 0;
  return all.map((x) => (ids.has(x.id) ? queue[i++] : x));
}

export function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list;
  const l = [...list];
  l.splice(to, 0, ...l.splice(from, 1));
  return l;
}

export function insertAt<T>(list: T[], index: number, item: T): T[] {
  const l = [...list];
  l.splice(Math.min(index, l.length), 0, item);
  return l;
}

/** Lower case without accents, so "rustica" finds "Rústica". */
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Undo for a delete: put the items with these ids back where they were in `before`. */
export function putBack<T extends { id: string }>(now: T[], before: T[], ids: Set<string>): T[] {
  let l = now;
  const have = new Set(now.map((x) => x.id));
  before.forEach((x, i) => {
    if (ids.has(x.id) && !have.has(x.id)) l = insertAt(l, i, x);
  });
  return l;
}

export const search = (d: Data, q: string) => {
  const s = plain(q.trim());
  if (!s) return [];
  return d.reminders
    .filter((r) => [r.title, r.notes, ...r.checklist.map((c) => c.title)].some((t) => plain(t).includes(s)))
    .sort((a, b) => Number(a.done) - Number(b.done));
};

const words = (s: string) =>
  plain(s)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** Completed reminders to offer while typing: every typed word must begin a word of the title. */
export function suggestDone(d: Data, v: View, typed: string, now: number): Reminder[] {
  const typedWords = words(typed);
  if (!typedWords.length) return [];
  const key = (r: Reminder) => `${r.categoryId}|${words(r.title).join(" ")}`;
  const seen = new Set(d.reminders.filter((r) => !r.done).map(key)); // already on the list
  const out: Reminder[] = [];
  for (const r of doneIn(d, v, now)) {
    const title = words(r.title);
    if (seen.has(key(r)) || !typedWords.every((q) => title.some((w) => w.startsWith(q)))) continue;
    seen.add(key(r)); // the same item bought twice is offered once
    out.push(r);
  }
  return out;
}

/**
 * Moves a category to the top when its content changed between `before` and `after`: an item added, edited, ticked,
 * deleted or moved in, or its photos. Dragging items, renaming, and changes across several categories don't count.
 */
export function bumpChanged(before: Data, after: Data): Data {
  const old = new Map(before.reminders.map((r) => [r.id, r]));
  const touched = new Set<string>();
  for (const r of after.reminders) {
    const o = old.get(r.id);
    if (o !== r && JSON.stringify(o) !== JSON.stringify(r)) touched.add(r.categoryId);
    old.delete(r.id);
  }
  if (!touched.size) old.forEach((r) => touched.add(r.categoryId)); // what is left was deleted
  const cats = new Map(before.categories.map((c) => [c.id, c]));
  for (const c of after.categories) if (cats.has(c.id) && cats.get(c.id)!.photos !== c.photos) touched.add(c.id);
  if (touched.size !== 1) return after;
  const [id] = touched;
  const i = after.categories.findIndex((c) => c.id === id);
  if (i < 1 || !cats.has(id)) return after; // already first, deleted, or just brought back by Undo
  return { ...after, categories: move(after.categories, i, 0) };
}

/** Every photo some list still needs. */
export const usedPhotos = (d: Data) => new Set([...d.categories, ...d.reminders].flatMap((x) => x.photos ?? []));

/** A completed reminder made ready to use again. An old date is replaced by `fallback`. */
export function reviveReminder(r: Reminder, now: number, fallback: number | null): Reminder {
  const dueAt = r.dueAt && r.dueAt > now ? r.dueAt : fallback;
  return {
    ...r,
    done: false,
    doneAt: null,
    snoozeUntil: null,
    dueAt,
    anchorAt: dueAt,
    checklist: r.checklist.map((c) => ({ ...c, done: false })),
  };
}

/* ---------- Text ---------- */
export const formatTime = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
export function formatDue(t: number, now: number): string {
  const days = Math.round((startOfDay(t) - startOfDay(now)) / DAY);
  const time = formatTime(t);
  if (days === 0) return `Today, ${time}`;
  if (days === 1) return `Tomorrow, ${time}`;
  if (days === -1) return `Yesterday, ${time}`;
  const d = new Date(t);
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  const date = d.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
  return `${date}, ${time}`;
}
export const REPEAT_LABEL: Record<Repeat, string> = {
  none: "Don't repeat",
  daily: "Every day",
  weekly: "Every week",
  monthly: "Every month",
  yearly: "Every year",
};

export type Preset = { label: string; at: number };
export function timePresets(now: number): Preset[] {
  const out: Preset[] = [];
  const h = new Date(now).getHours();
  if (h < 21) out.push({ label: "In 1 hour", at: Math.ceil((now + HOUR) / 300_000) * 300_000 });
  if (h < 17) out.push({ label: "This evening", at: atHour(now, 18) });
  out.push({ label: "Tomorrow morning", at: atHour(addDays(now, 1), 9) });
  out.push({ label: "Next week", at: atHour(addDays(now, 7), 9) });
  return out;
}

/** The time a quick-added reminder starts with, so it lands in the list you are looking at. */
export function defaultDue(v: View, now: number): number | null {
  if (v.kind !== "smart") return null;
  if (v.id === "today") {
    const next = atHour(now + HOUR, new Date(now + HOUR).getHours());
    return startOfDay(next) === startOfDay(now) ? next : new Date(now).setHours(23, 59, 0, 0);
  }
  if (v.id === "scheduled") return atHour(addDays(now, 1), 9);
  return null;
}

export const categoryOf = (d: Data, id: string): Category => d.categories.find((c) => c.id === id) ?? d.categories[0];
