// Photo files live in the app's own folder; lists only remember their names.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Directory, File, Paths } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";
import { newId } from "./logic";
import type { PhotoTarget } from "./types";

const web = Platform.OS === "web"; // a browser has no app folder, so there the "name" is the picture itself
const TARGET = "remindme.photo-target";
const MAX_SIDE = 2048;
const folder = () => new Directory(Paths.document, "photos");

export const photoUri = (name: string) => (web ? name : new File(folder(), name).uri);

/** A photo's contents for a backup file, or null when the file is gone. */
export async function readPhoto(name: string): Promise<string | null> {
  if (web) return name;
  const f = new File(folder(), name);
  return f.exists ? f.base64() : null;
}

/** Puts a photo from a backup back, unless it is still there. */
export async function writePhoto(name: string, base64: string) {
  if (web || !/^[\w-]+\.jpg$/.test(name)) return; // never let a file name point outside our folder
  const dir = folder();
  dir.create({ intermediates: true, idempotent: true });
  const f = new File(dir, name);
  if (!f.exists) f.write(base64, { encoding: "base64" });
}

function leftovers(): File[] {
  const dir = new Directory(Paths.cache, "ImagePicker");
  return dir.exists ? dir.list().filter((f): f is File => f instanceof File) : [];
}

/** Shrinks a picture and keeps our own copy, so it survives being deleted from the gallery. */
async function keep(a: Pick<ImagePicker.ImagePickerAsset, "uri" | "width" | "height">): Promise<string> {
  const context = ImageManipulator.manipulate(a.uri);
  if (Math.max(a.width, a.height) > MAX_SIDE) context.resize(a.width > a.height ? { width: MAX_SIDE } : { height: MAX_SIDE });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG, base64: web });
  if (web) return `data:image/jpeg;base64,${saved.base64}`;
  const dir = folder();
  dir.create({ intermediates: true, idempotent: true });
  const name = `${newId()}.jpg`;
  new File(saved.uri).move(new File(dir, name));
  return name;
}

export type PhotoSource = "camera" | "gallery";
/** Returns the names of the added photos, or "denied" when the camera is not allowed. */
export async function pickPhotos(from: PhotoSource, target: PhotoTarget): Promise<string[] | "denied"> {
  if (from === "camera" && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return "denied";
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 1 };
  if (from === "camera" && !web) {
    for (const f of leftovers()) f.delete();
    await AsyncStorage.setItem(TARGET, JSON.stringify(target));
  }
  const result = await (from === "camera"
    ? ImagePicker.launchCameraAsync(options)
    : ImagePicker.launchImageLibraryAsync({ ...options, allowsMultipleSelection: true, orderedSelection: true })
  ).finally(() => !web && AsyncStorage.removeItem(TARGET));
  return keepAll(result.assets ?? []);
}

/** One unreadable picture must not throw away the others. */
async function keepAll(assets: ImagePicker.ImagePickerAsset[]): Promise<string[]> {
  const names: string[] = [];
  let failed: unknown;
  for (const a of assets) await keep(a).then((n) => names.push(n), (e) => (failed = e));
  if (failed && !names.length) throw failed;
  return names;
}

export async function readTarget(): Promise<PhotoTarget | null> {
  if (web) return null;
  try {
    const raw = await AsyncStorage.getItem(TARGET);
    await AsyncStorage.removeItem(TARGET);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * The photo taken while the phone closed the app. The answer from the camera is lost then, but the picture itself
 * is still in the image picker's temporary folder, which was emptied before the camera opened.
 */
export async function recoverPhotos(): Promise<string[]> {
  const names: string[] = [];
  for (const f of leftovers()) {
    if (!f.size) continue; // the camera was closed without taking a photo
    const { width, height } = await ImageManipulator.manipulate(f.uri).renderAsync();
    names.push(await keep({ uri: f.uri, width, height }));
  }
  return names;
}

/** Deletes files no list uses any more. Runs only at start-up, when nothing can still be undone. */
export function cleanPhotos(used: Set<string>) {
  if (web) return;
  try {
    const dir = folder();
    if (!dir.exists) return;
    for (const f of dir.list()) if (f instanceof File && !used.has(f.name)) f.delete();
  } catch (e) {
    console.warn("Could not tidy photos", e);
  }
}
