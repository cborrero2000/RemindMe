// Backups the person saves themselves, and the safety copies the app keeps in case its saved data gets damaged.
import { Directory, File, Paths } from "expo-file-system";
import { Platform, Share } from "react-native";
import native from "../modules/remindme-native";
import { readBackup, readData, usedPhotos, type Backup } from "./logic";
import { readPhoto, writePhoto } from "./photos";
import type { Data } from "./types";

const web = Platform.OS === "web";
const HOUR = 3600_000;

/** False when the person cancelled. */
export async function saveBackup(data: Data): Promise<boolean> {
  const now = new Date();
  const photos: Record<string, string> = {};
  for (const name of usedPhotos(data)) {
    const p = await readPhoto(name);
    if (p) photos[name] = p;
  }
  const text = JSON.stringify({ app: "RemindMe", version: 1, savedAt: now.getTime(), data, photos } satisfies Backup);
  const p = (n: number) => String(n).padStart(2, "0");
  const name = `RemindMe-backup-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`;
  if (web) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    a.download = name;
    a.click();
    return true;
  }
  const file = new File(Paths.cache, name);
  file.write(text);
  try {
    if (native) return await native.saveFile(file.uri, name, "application/json");
    return (await Share.share({ url: file.uri })).action !== Share.dismissedAction;
  } finally {
    if (file.exists) file.delete();
  }
}

/** null when the person cancelled; throws when the file is not one of our backups. */
export async function pickBackup(): Promise<Backup | null> {
  let text: string;
  if (web) {
    const picked = await new Promise<Blob | null>((done) => {
      const input = Object.assign(document.createElement("input"), { type: "file", accept: ".json" });
      input.onchange = () => done(input.files?.[0] ?? null);
      input.oncancel = () => done(null);
      input.click();
    });
    if (!picked) return null;
    text = await picked.text();
  } else {
    let picked: File;
    try {
      // Drive and other apps label the file in different ways, so any type may be chosen; readBackup checks it.
      picked = [await File.pickFileAsync(undefined, "*/*")].flat()[0] as File;
    } catch (e) {
      if (/cancel/i.test(String(e))) return null;
      throw e;
    }
    text = await picked.text();
  }
  return readBackup(text);
}

/** Puts back the pictures of a backup. The lists themselves are saved by the store. */
export async function restorePhotos(b: Backup) {
  for (const name of usedPhotos(b.data)) if (b.photos[name]) await writePhoto(name, b.photos[name]);
}

// Safety copies: the latest one, and an older one that is replaced once a day.
export type Copy = { savedAt: number; data: Data };
const folder = () => new Directory(Paths.document, "copies");
const LATEST = "latest.json";
const OLDER = "older.json";

function readCopy(name: string): Copy | null {
  try {
    const f = new File(folder(), name);
    if (!f.exists) return null;
    const c = JSON.parse(f.textSync());
    return { savedAt: Number(c.savedAt) || 0, data: readData(c.data) };
  } catch (e) {
    console.warn("Unreadable copy", name, e);
    return null;
  }
}
export const readCopies = (): Copy[] => (web ? [] : [readCopy(LATEST), readCopy(OLDER)].filter((c) => c !== null));

let olderAt: number | null = null;
export function keepCopy(data: Data) {
  if (web || !data.reminders.length) return; // empty lists must never push out a good copy
  try {
    const dir = folder();
    dir.create({ intermediates: true, idempotent: true });
    const latest = new File(dir, LATEST);
    const older = new File(dir, OLDER);
    // Written under another name first, so a copy is never left half written.
    const next = new File(dir, "next.json");
    if (next.exists) next.delete();
    next.write(JSON.stringify({ savedAt: Date.now(), data }));
    olderAt ??= readCopy(OLDER)?.savedAt ?? 0;
    const previous = latest.exists ? readCopy(LATEST) : null;
    if (previous && Date.now() - olderAt > 24 * HOUR) {
      if (older.exists) older.delete();
      latest.move(older);
      olderAt = previous.savedAt;
    } else if (latest.exists) latest.delete();
    next.move(new File(dir, LATEST));
  } catch (e) {
    console.warn("Could not keep a copy", e);
  }
}
