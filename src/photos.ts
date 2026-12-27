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

/** Shrinks a picture and keeps our own copy, so it survives being deleted from the gallery. */
async function keep(a: ImagePicker.ImagePickerAsset): Promise<string> {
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
  if (!web) await AsyncStorage.setItem(TARGET, JSON.stringify(target));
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

/** Photos from a camera or gallery that was open when the phone closed the app. They can arrive a moment after start-up. */
export async function recoverPhotos(): Promise<string[]> {
  for (let i = 0; i < 10; i++) {
    const result = await ImagePicker.getPendingResultAsync();
    if (result && "assets" in result && result.assets) return keepAll(result.assets);
    await new Promise((done) => setTimeout(done, 400));
  }
  return [];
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
