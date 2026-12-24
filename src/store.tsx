import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { completeReminder, DEFAULT_CATEGORY, emptyData, formatDue, insertAt, migrateGroups, newId, reorderSubset, usedPhotos } from "./logic";
import { dismissAlerts, SNOOZE_MINUTES, syncAlarms } from "./notifications";
import { cleanPhotos } from "./photos";
import type { Category, Data, Reminder } from "./types";

const KEY = "remindme.v2";
export type Snack = { id: number; text: string; undo?: () => void };

type Store = {
  data: Data;
  now: number;
  snack: Snack | null;
  showSnack: (text: string, undo?: () => void) => void;
  hideSnack: () => void;
  saveReminder: (r: Reminder) => void;
  toggleReminder: (id: string) => void;
  restoreReminder: (r: Reminder) => void;
  snooze: (id: string) => void;
  deleteReminder: (id: string) => void;
  clearCompleted: (ids: string[]) => void;
  reorderReminders: (subset: Reminder[]) => void;
  saveCategory: (c: Omit<Category, "id"> & { id?: string }) => string;
  deleteCategory: (id: string) => void;
  addCategoryPhotos: (id: string, names: string[]) => void;
  removeCategoryPhoto: (id: string, name: string) => void;
  reorderCategories: (list: Category[]) => void;
  setSettings: (s: Partial<Data["settings"]>) => void;
};
const Ctx = createContext<Store>(null as never);
export const useStore = () => useContext(Ctx);

async function load(): Promise<Data> {
  const raw = await AsyncStorage.getItem(KEY);
  if (raw) {
    const d = JSON.parse(raw) as Data;
    const base = emptyData();
    return { ...base, ...d, settings: { ...base.settings, ...d.settings } };
  }
  // First run of version 2. The old "groups" entry is left in place as a backup.
  const old = await AsyncStorage.getItem("groups");
  return old ? migrateGroups(JSON.parse(old)) : emptyData();
}

export function StoreProvider({ children, fallback }: { children: React.ReactNode; fallback: (error: boolean) => React.ReactNode }) {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [snack, setSnack] = useState<Snack | null>(null);
  const ref = useRef<Data | null>(null);

  useEffect(() => {
    load()
      .then((d) => {
        ref.current = d;
        setData(d);
        syncAlarms(d.reminders, true);
        cleanPhotos(usedPhotos(d));
      })
      .catch((e) => {
        // Never carry on with an empty list: the next save would wipe the real one.
        console.error(e);
        setFailed(true);
      });
  }, []);

  useEffect(() => {
    const refresh = () => {
      setNow(Date.now());
      if (ref.current) syncAlarms(ref.current.reminders);
    };
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    const sub = AppState.addEventListener("change", (s) => s === "active" && refresh());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);

  const update = useCallback((fn: (d: Data) => Data) => {
    if (!ref.current) return;
    const next = fn(ref.current);
    ref.current = next;
    setData(next);
    setNow(Date.now());
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch((e) => {
      console.error(e);
      setSnack({ id: Date.now(), text: "Could not save. Check your phone's free space." });
    });
    syncAlarms(next.reminders);
  }, []);

  const actions = useMemo(() => {
    const showSnack = (text: string, undo?: () => void) => setSnack({ id: Date.now() + Math.random(), text, undo });
    const setReminder = (r: Reminder) => update((d) => ({ ...d, reminders: d.reminders.map((x) => (x.id === r.id ? r : x)) }));
    const setPhotos = (id: string, fn: (p: string[]) => string[]) =>
      update((d) => ({ ...d, categories: d.categories.map((c) => (c.id === id ? { ...c, photos: fn(c.photos ?? []) } : c)) }));
    const find = (id: string) => ref.current?.reminders.find((r) => r.id === id);
    return {
      showSnack,
      hideSnack: () => setSnack(null),
      saveReminder: (r: Reminder) =>
        update((d) =>
          d.reminders.some((x) => x.id === r.id)
            ? { ...d, reminders: d.reminders.map((x) => (x.id === r.id ? r : x)) }
            : { ...d, reminders: [r, ...d.reminders] },
        ),
      toggleReminder: (id: string) => {
        const before = find(id);
        if (!before) return;
        if (before.done) return setReminder({ ...before, done: false, doneAt: null });
        const after = completeReminder(before, Date.now());
        setReminder(after);
        dismissAlerts(id);
        showSnack(after.done ? "Completed" : `Done. Next: ${formatDue(after.dueAt!, Date.now())}`, () => setReminder(before));
      },
      /** Puts a completed reminder back at the top, where new ones go. */
      restoreReminder: (r: Reminder) => {
        const index = ref.current?.reminders.findIndex((x) => x.id === r.id) ?? -1;
        const before = find(r.id);
        if (!before) return;
        const without = (d: Data) => d.reminders.filter((x) => x.id !== r.id);
        update((d) => ({ ...d, reminders: [r, ...without(d)] }));
        showSnack(`"${r.title}" is back on the list`, () => update((d) => ({ ...d, reminders: insertAt(without(d), index, before) })));
      },
      snooze: (id: string) => {
        const r = find(id);
        if (!r || r.done) return;
        setReminder({ ...r, snoozeUntil: Date.now() + SNOOZE_MINUTES * 60_000 });
        dismissAlerts(id);
        showSnack(`Snoozed for ${SNOOZE_MINUTES} minutes`);
      },
      deleteReminder: (id: string) => {
        const index = ref.current?.reminders.findIndex((r) => r.id === id) ?? -1;
        const r = find(id);
        if (!r) return;
        update((d) => ({ ...d, reminders: d.reminders.filter((x) => x.id !== id) }));
        dismissAlerts(id);
        showSnack("Reminder deleted", () => update((d) => ({ ...d, reminders: insertAt(d.reminders, index, r) })));
      },
      clearCompleted: (ids: string[]) => {
        const gone = new Set(ids);
        const before = ref.current?.reminders ?? [];
        update((d) => ({ ...d, reminders: d.reminders.filter((r) => !gone.has(r.id)) }));
        showSnack(`${ids.length} completed deleted`, () =>
          update((d) => {
            const have = new Set(d.reminders.map((r) => r.id));
            return { ...d, reminders: [...d.reminders, ...before.filter((r) => gone.has(r.id) && !have.has(r.id))] };
          }),
        );
      },
      reorderReminders: (subset: Reminder[]) => {
        const sorted = ref.current?.settings.sort !== "custom";
        update((d) => ({ ...d, reminders: reorderSubset(d.reminders, subset), settings: { ...d.settings, sort: "custom" } }));
        if (sorted) showSnack("Now using your own order");
      },
      saveCategory: (c: Omit<Category, "id"> & { id?: string }) => {
        const id = c.id ?? newId();
        const cat = { ...c, id };
        update((d) => ({
          ...d,
          categories: d.categories.some((x) => x.id === id) ? d.categories.map((x) => (x.id === id ? { ...x, ...cat } : x)) : [...d.categories, cat],
        }));
        return id;
      },
      addCategoryPhotos: (id: string, names: string[]) => setPhotos(id, (p) => [...p, ...names]),
      removeCategoryPhoto: (id: string, name: string) => {
        const index = ref.current?.categories.find((c) => c.id === id)?.photos?.indexOf(name) ?? -1;
        if (index < 0) return;
        setPhotos(id, (p) => p.filter((x) => x !== name));
        showSnack("Photo removed", () => setPhotos(id, (p) => insertAt(p, index, name)));
      },
      deleteCategory: (id: string) => {
        const before = ref.current;
        if (!before || id === DEFAULT_CATEGORY) return;
        const index = before.categories.findIndex((c) => c.id === id);
        const cat = before.categories[index];
        const items = before.reminders.filter((r) => r.categoryId === id);
        update((d) => ({
          ...d,
          categories: d.categories.filter((c) => c.id !== id),
          reminders: d.reminders.filter((r) => r.categoryId !== id),
        }));
        showSnack(`"${cat.name}" deleted`, () =>
          update((d) => ({ ...d, categories: insertAt(d.categories, index, cat), reminders: [...d.reminders, ...items] })),
        );
      },
      reorderCategories: (list: Category[]) => update((d) => ({ ...d, categories: reorderSubset(d.categories, list) })),
      setSettings: (s: Partial<Data["settings"]>) => update((d) => ({ ...d, settings: { ...d.settings, ...s } })),
    };
  }, [update]);

  const value = useMemo(() => (data ? { data, now, snack, ...actions } : null), [data, now, snack, actions]);
  if (!value) return <>{fallback(failed)}</>;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
