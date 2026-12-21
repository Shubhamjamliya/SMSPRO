// Pick a photo and upload it through the platform's generic media endpoint (web
// uploadAPI.uploadMedia → POST /uploads/image), returning the hosted URL. Used where the web
// stores a file URL in a form (contractor registration, stage photos, visit reports).
import * as ImagePicker from "expo-image-picker";
import { api } from "../api/client";
import { UPLOAD_TIMEOUT_MS } from "../config";

export async function uploadImage(asset, folder = "media") {
  const form = new FormData();
  form.append("file", { uri: asset.uri, name: asset.fileName || `upload-${Date.now()}.jpg`, type: asset.mimeType || "image/jpeg" });
  form.append("folder", folder);
  const res = await api.post("/uploads/image", form, { timeout: UPLOAD_TIMEOUT_MS });
  const url = (res?.data || res)?.url;
  if (!url) throw new Error("Upload succeeded but no link came back.");
  return String(url);
}

/** Lets the partner choose photos (camera roll); returns [] when they back out. */
export async function pickImages({ multiple = false, limit = 1 } = {}) {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error("Allow photo access to upload.");
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: multiple, selectionLimit: limit, quality: 0.8 });
  return res.canceled ? [] : res.assets;
}

/** Pick and upload; resolves with the uploaded URLs. */
export async function pickAndUpload(folder, opts) {
  const assets = await pickImages(opts);
  const urls = [];
  for (const a of assets) urls.push(await uploadImage(a, folder));
  return urls;
}
