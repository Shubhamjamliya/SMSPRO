// Camera / gallery picking (web @food/utils/imageUploadUtils openCamera / openGallery) and the
// multipart file shape React Native's FormData expects ({uri, name, type}).
import * as ImagePicker from "expo-image-picker";
import { api } from "../api/client";
import { UPLOAD_TIMEOUT_MS } from "../config";

const MAX_BYTES = 5 * 1024 * 1024;

const extFromMime = (type = "") => {
  const mime = String(type).toLowerCase();
  if (mime.includes("png")) return "png";
  if (mime.includes("webp")) return "webp";
  if (mime.includes("heic") || mime.includes("heif")) return "heic";
  return "jpg";
};

/** A picked image: {uri, name, type, size}. */
const toFile = (asset, key = "upload") => {
  const type = asset.mimeType || "image/jpeg";
  return { uri: asset.uri, name: asset.fileName || `${key}.${extFromMime(type)}`, type, size: asset.fileSize || 0 };
};

/**
 * source: "camera" | "gallery". Resolves to a file or null if the partner backed out.
 * Throws on denied permission or an image over 5MB (same limit as the web).
 */
export async function pickImage(source = "gallery", { key = "upload", quality = 0.7, aspect } = {}) {
  const perm = source === "camera"
    ? await ImagePicker.requestCameraPermissionsAsync()
    : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error(source === "camera" ? "Allow camera access to take a photo." : "Allow photo access to choose an image.");
  const options = { mediaTypes: ["images"], quality, ...(aspect ? { allowsEditing: true, aspect } : {}) };
  const res = source === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (res.canceled || !res.assets?.length) return null;
  const file = toFile(res.assets[0], key);
  if (file.size && file.size > MAX_BYTES) throw new Error("Image size should be less than 5MB");
  return file;
}

export const isLocalFile = (value) => Boolean(value && typeof value === "object" && typeof value.uri === "string");

/** Append a picked file to FormData; returns false when there is nothing to send. */
export function appendFile(form, key, value) {
  if (!isLocalFile(value)) return false;
  form.append(key, { uri: value.uri, name: value.name || `${key}.jpg`, type: value.type || "image/jpeg" });
  return true;
}

/** POST /uploads/image (web uploadAPI.uploadMedia); resolves with the hosted URL. */
export async function uploadImage(file, folder = "appzeto/delivery") {
  const form = new FormData();
  appendFile(form, "file", file);
  form.append("folder", folder);
  const res = await api.post("/uploads/image", form, { timeout: UPLOAD_TIMEOUT_MS });
  const d = res?.data || res;
  const url = d?.url || d?.secure_url;
  if (!url) throw new Error("Upload failed");
  return String(url);
}
