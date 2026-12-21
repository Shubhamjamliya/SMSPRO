// @native
// Work photos are resized before they go into the JSON body as base64.
import { toJpegDataUrl } from "@/dom/compress";

export const compressImageToDataUrl = (file, options) => toJpegDataUrl(file, options);
