// @native
// Camera and gallery for the restaurant screens.
import { pickFiles } from "@/dom/files";
import { toast } from "@/dom/toast";
import { compressImage } from "@/shared/utils/imageCompression";

// The screens' wrapper branch expects base64 replies; here the file inputs open native pickers.
export const isFlutterBridgeAvailable = () => false;
export const convertBase64ToFile = () => { throw new Error("Photos come from the native camera."); };

const pick = async (options, onSelectFile) => {
  try {
    const [file] = await pickFiles({ accept: "image/*", ...options });
    if (file) onSelectFile(await compressImage(file));
  } catch {
    toast.error("Could not open the photo. Please try again.");
  }
};
export const openCamera = ({ onSelectFile }) => pick({ capture: "environment" }, onSelectFile);
export const openGallery = ({ onSelectFile }) => pick({ from: "gallery" }, onSelectFile);
