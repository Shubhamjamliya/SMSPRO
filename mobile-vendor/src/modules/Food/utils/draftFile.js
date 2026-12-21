// @native
// A picked photo kept with an unfinished form: the file is on the phone, so its address is enough.
import { File as DiskFile } from "expo-file-system";
import { File } from "@/dom/browser";

const TYPES = { png: "image/png", webp: "image/webp", heic: "image/heic", heif: "image/heif" };

/** The picked file behind a stored address, or null when Android has cleared it. */
export function draftFile({ uri, name, type } = {}) {
  try {
    const disk = new DiskFile(uri);
    if (!disk.exists) return null;
    const mime = type || TYPES[String(uri).split(".").pop().toLowerCase()] || "image/jpeg";
    return new File([{ uri, size: disk.size || 0 }], name || String(uri).split("/").pop(), { type: mime });
  } catch {
    return null;
  }
}
