// <input type="file">: camera / photo library / document picker. Returns File-like objects that
// FormData accepts as they are: { uri, name, type, size }.
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { Alert, Linking } from "react-native";
import { toast } from "./toast";

const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "video/mp4": "mp4" };

export class NativeFile {
  constructor({ uri, name, type, size, width, height }) {
    this.uri = uri;
    this.name = name;
    this.type = type;
    this.size = size ?? 0;
    this.width = width;
    this.height = height;
    this.lastModified = Date.now();
  }
}
export const isNativeFile = (v) => Boolean(v && typeof v === "object" && typeof v.uri === "string" && "type" in v);

const fromImage = (a) => {
  const type = a.mimeType || (a.type === "video" ? "video/mp4" : "image/jpeg");
  return new NativeFile({ uri: a.uri, name: a.fileName || `${a.type === "video" ? "video" : "photo"}-${Date.now()}.${EXT[type] || "jpg"}`, type, size: a.fileSize, width: a.width, height: a.height });
};

async function fromCamera(mediaTypes, front) {
  const p = await ImagePicker.requestCameraPermissionsAsync();
  if (!p.granted) {
    if (p.canAskAgain) toast.error("Camera permission is needed to take a photo.");
    else Alert.alert("Camera is blocked", "Allow camera access for SMSPRO Partner in your phone settings to take photos.", [{ text: "Not now" }, { text: "Open settings", onPress: () => Linking.openSettings() }]);
    return [];
  }
  const r = await ImagePicker.launchCameraAsync({ mediaTypes, quality: 0.8, cameraType: front ? "front" : "back" });
  return r.canceled ? [] : r.assets.map(fromImage);
}
async function fromLibrary(mediaTypes, multiple) {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes, quality: 0.8, allowsMultipleSelection: Boolean(multiple) });
  return r.canceled ? [] : r.assets.map(fromImage);
}
async function fromDocuments(accept, multiple) {
  const types = String(accept || "*/*").split(",").map((t) => t.trim()).filter(Boolean).map((t) => ({ ".pdf": "application/pdf", ".csv": "text/*", ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ".xls": "application/vnd.ms-excel", ".doc": "application/msword", ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }[t] || (t.startsWith(".") ? "*/*" : t)));
  const r = await DocumentPicker.getDocumentAsync({ type: types, multiple: Boolean(multiple), copyToCacheDirectory: true });
  return r.canceled ? [] : r.assets.map((a) => new NativeFile({ uri: a.uri, name: a.name, type: a.mimeType || "application/octet-stream", size: a.size }));
}

const ask = (options) => new Promise((resolve) => {
  Alert.alert("Add file", undefined, [...options.map(([text, value]) => ({ text, onPress: () => resolve(value) }))], { cancelable: true, onDismiss: () => resolve(null) });
});

export async function pickFiles({ accept = "", multiple = false, capture, from } = {}) {
  try {
    const a = String(accept).toLowerCase();
    const anything = !a || a.includes("*/*");
    const image = anything || /image|\.jpe?g|\.png|\.webp/.test(a);
    const video = /video|\.mp4/.test(a);
    const docs = anything || /pdf|csv|xls|doc|application|text/.test(a);
    const media = image && video ? ["images", "videos"] : video ? ["videos"] : ["images"];
    if (from === "gallery") return await fromLibrary(media, multiple);
    if (capture) return await fromCamera(media, capture === "user");
    if (!image && !video) return await fromDocuments(accept, multiple);
    const choice = await ask([...(docs ? [["Choose a document", "doc"]] : []), ["Choose from gallery", "library"], ["Take a photo", "camera"]]);
    if (choice === "camera") return await fromCamera(media);
    if (choice === "library") return await fromLibrary(media, multiple);
    if (choice === "doc") return await fromDocuments(accept, multiple);
    return [];
  } catch (err) {
    toast.error(err?.message || "Could not open the file picker.");
    return [];
  }
}
