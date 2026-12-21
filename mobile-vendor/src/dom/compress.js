// Photo resizing, cropping and base64, on expo-image-manipulator.
import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { NativeFile } from "./files";

const FORMAT = { "image/webp": [SaveFormat.WEBP, "webp"], "image/png": [SaveFormat.PNG, "png"], "image/jpeg": [SaveFormat.JPEG, "jpg"] };

async function render(uri, { maxDimension = 0, quality = 0.8, type = "image/jpeg", crop, base64 = false } = {}) {
  const context = ImageManipulator.manipulate(uri);
  if (crop) context.crop({ originX: Math.max(0, Math.round(crop.x)), originY: Math.max(0, Math.round(crop.y)), width: Math.round(crop.width), height: Math.round(crop.height) });
  let image = await context.renderAsync();
  if (maxDimension && Math.max(image.width, image.height) > maxDimension) {
    context.resize(image.width >= image.height ? { width: maxDimension } : { height: maxDimension });
    image = await context.renderAsync();
  }
  const [format] = FORMAT[type] || FORMAT["image/jpeg"];
  return image.saveAsync({ compress: quality, format, base64 });
}

export async function photoSize(uri) {
  const { width, height } = await ImageManipulator.manipulate(uri).renderAsync();
  return { width, height };
}

/** Resized copy of a picked photo, as an upload-ready file. */
export async function resizeFile(file, { maxDimension = 1200, quality = 0.8, type = "image/jpeg", crop } = {}) {
  const out = await render(file.uri || file, { maxDimension, quality, type, crop });
  const base = String(file.name || "photo").replace(/\.[^.]+$/, "");
  return new NativeFile({ uri: out.uri, name: `${base}.${(FORMAT[type] || FORMAT["image/jpeg"])[1]}`, type, size: new File(out.uri).size || 0, width: out.width, height: out.height });
}
export const cropFile = (uri, crop, name = "cropped-image.jpg") => resizeFile({ uri, name }, { maxDimension: 0, crop, quality: 0.92 });
export async function toJpegDataUrl(file, { maxDimension = 1280, quality = 0.72 } = {}) {
  const out = await render(file.uri, { maxDimension, quality, base64: true });
  return `data:image/jpeg;base64,${out.base64}`;
}

/** browser-image-compression(file, options) */
export default async function imageCompression(file, { maxWidthOrHeight = 1200, initialQuality = 0.8, fileType } = {}) {
  if (!file?.uri || !String(file.type || "image/").startsWith("image/")) return file;
  return resizeFile(file, { maxDimension: maxWidthOrHeight, quality: initialQuality, type: fileType || file.type });
}
