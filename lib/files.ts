import * as DocumentPicker from "expo-document-picker";
import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";

const folder = () => new Directory(Paths.cache, "shared");

/** Shared files are plain copies, so do not leave them lying around. */
export function cleanShared() {
  if (Platform.OS === "web") return;
  try {
    if (folder().exists) folder().delete();
  } catch (e) {
    console.warn("Could not remove shared files", e);
  }
}

export async function shareFile(name: string, text: string, mimeType: string): Promise<void> {
  if (Platform.OS === "web") {
    const url = URL.createObjectURL(new Blob([text], { type: mimeType }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  const dir = folder();
  if (!dir.exists) dir.create();
  const file = new File(dir, name);
  if (file.exists) file.delete();
  file.create();
  file.write(text);
  await Sharing.shareAsync(file.uri, { mimeType });
}

/** Returns null when nothing was chosen. */
export async function pickText(): Promise<string | null> {
  const r = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
  const asset = r.assets?.[0];
  if (r.canceled || !asset) return null;
  if (Platform.OS === "web") return asset.file ? asset.file.text() : null;
  const file = new File(asset.uri);
  const text = await file.text();
  try {
    file.delete();
  } catch {
    // the system clears its cache by itself
  }
  return text;
}
