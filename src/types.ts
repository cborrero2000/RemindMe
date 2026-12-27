import type { CategoryColor } from "./theme";

export type Repeat = "none" | "daily" | "weekly" | "monthly" | "yearly";
export type CheckItem = { id: string; title: string; done: boolean };
export type Category = { id: string; name: string; color: CategoryColor; photos?: string[] };
export type Reminder = {
  id: string;
  title: string;
  notes: string;
  categoryId: string;
  checklist: CheckItem[];
  /** File names, see photos.ts. */
  photos?: string[];
  starred: boolean;
  done: boolean;
  doneAt: number | null;
  createdAt: number;
  /** When it is due next. */
  dueAt: number | null;
  /** First date the user picked. Repeats count from here so "the 31st" stays the 31st. */
  anchorAt: number | null;
  repeat: Repeat;
  snoozeUntil: number | null;
};
/** Where a photo being taken belongs. Kept on disk in case the phone closes the app meanwhile. */
export type PhotoTarget = { categoryId: string } | { draft: Reminder };
export type ThemePref = "system" | "light" | "dark";
export type Sort = "custom" | "time" | "created" | "title";
export type Data = {
  categories: Category[];
  reminders: Reminder[];
  settings: { theme: ThemePref; sort: Sort; lastBackup?: number };
};
export type SmartView = "today" | "scheduled" | "important" | "noalert" | "all" | "completed";
export type View = { kind: "smart"; id: SmartView } | { kind: "category"; id: string };
