import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import native from "../modules/remindme-native";
import { keepCopy, readCopies, type Copy } from "./backup";
import { bumpChanged, completeReminder, DEFAULT_CATEGORY, emptyData, formatDue, insertAt, migrateGroups, newId, putBack, readData, reorderSubset, usedPhotos, widgetLists } from "./logic";
import { dismissAlerts, SNOOZE_MINUTES, syncAlarms } from "./notifications";
import { cleanPhotos, readTarget, recoverPhotos } from "./photos";
import { palettes } from "./theme";
import type { Category, Data, PhotoTarget, Reminder } from "./types";

const KEY = "remindme.v2";
const DAMAGED = "remindme.damaged"; // what could not be read, kept in case it can still be repaired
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
  completeMany: (ids: string[], done: boolean) => void;
  moveMany: (ids: string[], categoryId: string) => void;
  deleteMany: (ids: string[]) => void;
  replaceAll: (d: Data) => void;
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

/** Shown by the recovery screen when the saved data cannot be read. */
export type Recovery = { copies: Copy[]; use: (d: Data) => void; retry: () => void };

async function load(): Promise<Data> {
  const raw = await AsyncStorage.getItem(KEY);
  if (raw) return readData(JSON.parse(raw));
  if (readCopies().some((c) => c.data.reminders.length)) throw new Error("The saved lists are gone");
  // First run of version 2. The old "groups" entry is left in place as a backup.
  const old = await AsyncStorage.getItem("groups");
  return old ? migrateGroups(JSON.parse(old)) : emptyData();
}

export function StoreProvider({ children, fallback }: { children: React.ReactNode; fallback: (recovery: Recovery | null) => React.ReactNode }) {
  const [data, setData] = useState<Data | null>(null);
  const [copies, setCopies] = useState<Copy[] | null>(null); // set when the saved data could not be read
  const [now, setNow] = useState(Date.now());
  const [snack, setSnack] = useState<Snack | null>(null);
  const ref = useRef<Data | null>(null);
  const actionsRef = useRef<{ addRecovered: (t: PhotoTarget, names: string[]) => void; applyTicks: () => void } | null>(null);
  const published = useRef("");
  const applying = useRef(false);
  const publish = useCallback((d: Data) => {
    if (!native) return;
    try {
      const json = JSON.stringify(widgetLists(d, palettes.light.category, palettes.dark.category, Date.now()));
      if (json === published.current) return;
      native.publish(json);
      published.current = json;
    } catch (e) {
      console.warn("Could not update the widgets", e); // must never get in the way of the lists themselves
    }
  }, []);

  const start = useCallback(() => {
    setCopies(null);
    load()
      .then(async (d) => {
        const target = await readTarget();
        ref.current = d;
        setData(d);
        syncAlarms(d.reminders, true);
        publish(d);
        actionsRef.current?.applyTicks();
        keepCopy(d);
        // Pictures of the safety copies are kept too, so going back to one brings them back.
        const used = new Set([d, ...readCopies().map((c) => c.data)].flatMap((x) => [...usedPhotos(x)]));
        if (target && "draft" in target) target.draft.photos?.forEach((p) => used.add(p));
        cleanPhotos(used);
        if (target) recoverPhotos().then((names) => names.length && actionsRef.current?.addRecovered(target, names)).catch(console.warn);
      })
      .catch((e) => {
        // Never carry on with an empty list: the next save would wipe the real one.
        console.warn("Could not read the saved lists", e);
        setCopies(readCopies());
      });
  }, [publish]);
  useEffect(start, [start]);

  const recover = useCallback(
    async (d: Data) => {
      try {
        const raw = await AsyncStorage.getItem(KEY);
        if (raw) await AsyncStorage.setItem(DAMAGED, raw);
      } catch (e) {
        console.warn(e);
      }
      await AsyncStorage.setItem(KEY, JSON.stringify(d)).catch(console.warn);
      ref.current = d;
      setData(d);
      syncAlarms(d.reminders, true);
      publish(d);
    },
    [publish],
  );

  useEffect(() => {
    const refresh = () => {
      setNow(Date.now());
      if (ref.current) syncAlarms(ref.current.reminders);
      actionsRef.current?.applyTicks();
    };
    let kept: Data | null = null;
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") refresh();
      else if (s === "background" && ref.current && ref.current !== kept) keepCopy((kept = ref.current));
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);

  const commit = useCallback((next: Data) => {
    ref.current = next;
    setData(next);
    setNow(Date.now());
    syncAlarms(next.reminders);
    publish(next);
    return AsyncStorage.setItem(KEY, JSON.stringify(next)).then(
      () => true,
      (e) => {
        console.error(e);
        setSnack({ id: Date.now(), text: "Could not save. Check your phone's free space." });
        return false;
      },
    );
  }, [publish]);
  const update = useCallback(async (fn: (d: Data) => Data) => (ref.current ? commit(bumpChanged(ref.current, fn(ref.current))) : false), [commit]);

  const actions = useMemo(() => {
    const showSnack = (text: string, undo?: () => void) => setSnack({ id: Date.now() + Math.random(), text, undo });
    const setReminder = (r: Reminder) => update((d) => ({ ...d, reminders: d.reminders.map((x) => (x.id === r.id ? r : x)) }));
    const setPhotos = (id: string, fn: (p: string[]) => string[]) =>
      update((d) => ({ ...d, categories: d.categories.map((c) => (c.id === id ? { ...c, photos: fn(c.photos ?? []) } : c)) }));
    const find = (id: string) => ref.current?.reminders.find((r) => r.id === id);
    /** Changes several reminders in one go (null deletes), with one Undo for all of them. */
    const changeMany = (ids: string[], message: string, fn: (r: Reminder) => Reminder | null) => {
      const set = new Set(ids);
      const before = ref.current?.reminders ?? [];
      const old = new Map(before.map((r) => [r.id, r]));
      const saved = update((d) => ({ ...d, reminders: d.reminders.flatMap((r) => (set.has(r.id) ? (fn(r) ?? []) : r)) }));
      dismissAlerts(...ids);
      showSnack(message, () => update((d) => ({ ...d, reminders: putBack(d.reminders.map((r) => (set.has(r.id) ? old.get(r.id)! : r)), before, set) })));
      return saved;
    };
    const items = (n: number) => `${n} item${n === 1 ? "" : "s"}`;
    return {
      completeMany: (ids: string[], done: boolean) =>
        void changeMany(ids, done ? `${items(ids.length)} completed` : `${items(ids.length)} back on the list`, (r) =>
          r.done === done ? r : done ? completeReminder(r, Date.now()) : { ...r, done: false, doneAt: null },
        ),
      moveMany: (ids: string[], categoryId: string) => {
        const name = ref.current?.categories.find((c) => c.id === categoryId)?.name ?? "";
        changeMany(ids, `${items(ids.length)} moved to ${name}`, (r) => ({ ...r, categoryId }));
      },
      deleteMany: (ids: string[]) => void changeMany(ids, `${items(ids.length)} deleted`, () => null),
      /** Items ticked on a home screen widget. The widget forgets them only once they are saved here. */
      applyTicks: async () => {
        if (!native || !ref.current || applying.current) return;
        applying.current = true;
        try {
          const ticks = native.ticks();
          const ids = ticks.filter((id) => find(id)?.done === false);
          const saved = !ids.length || (await changeMany(ids, `${items(ids.length)} ticked on the home screen`, (r) => completeReminder(r, Date.now())));
          if (ticks.length && saved) native.clearTicks(ticks);
        } catch (e) {
          console.warn(e);
        }
        applying.current = false;
      },
      replaceAll: (d: Data) => {
        const before = ref.current;
        commit(d);
        showSnack("Backup restored", before ? () => void commit(before) : undefined);
      },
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
      clearCompleted: (ids: string[]) => void changeMany(ids, `${ids.length} completed deleted`, () => null),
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
      /** The phone closed the app while the camera was open: put the photo where it was meant to go. */
      addRecovered: (target: PhotoTarget, names: string[]) => {
        if ("draft" in target) {
          const r = { ...target.draft, photos: [...(target.draft.photos ?? []), ...names] };
          update((d) => ({ ...d, reminders: d.reminders.some((x) => x.id === r.id) ? d.reminders.map((x) => (x.id === r.id ? r : x)) : [r, ...d.reminders] }));
          showSnack("Your photo and reminder were saved");
        } else if (ref.current?.categories.some((c) => c.id === target.categoryId)) {
          setPhotos(target.categoryId, (p) => [...p, ...names]);
          showSnack("Your photo was saved");
        }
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
        dismissAlerts(...items.map((r) => r.id));
        update((d) => ({
          ...d,
          categories: d.categories.filter((c) => c.id !== id),
          reminders: d.reminders.filter((r) => r.categoryId !== id),
        }));
        showSnack(`"${cat.name}" deleted`, () =>
          update((d) => ({ ...d, categories: insertAt(d.categories, index, cat), reminders: putBack(d.reminders, before.reminders, new Set(items.map((r) => r.id))) })),
        );
      },
      reorderCategories: (list: Category[]) => update((d) => ({ ...d, categories: reorderSubset(d.categories, list) })),
      setSettings: (s: Partial<Data["settings"]>) => update((d) => ({ ...d, settings: { ...d.settings, ...s } })),
    };
  }, [update, commit]);

  actionsRef.current = actions;
  const value = useMemo(() => (data ? { data, now, snack, ...actions } : null), [data, now, snack, actions]);
  if (!value) return <>{fallback(copies && { copies, use: recover, retry: start })}</>;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
