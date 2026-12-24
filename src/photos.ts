// Photo files live in the app's own folder; lists only remember their names.
import { Directory, File, Paths } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";
import { newId } from "./logic";

const web = Platform.OS === "web"; // a browser has no app folder, so there the "name" is the picture itself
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
export async function pickPhotos(from: PhotoSource): Promise<string[] | "denied"> {
  if (from === "camera" && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return "denied";
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 1 };
  const result =
    from === "camera"
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync({ ...options, allowsMultipleSelection: true, orderedSelection: true });
  const names: string[] = [];
  for (const a of result.assets ?? []) names.push(await keep(a));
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
