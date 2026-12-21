// @native
// Sounds for new bookings. The ring repeats until stopAlertRing().
import { Audio } from "@/dom/browser";
import { hsLocal } from "@/modules/homeService/lib/storage";
import ringFile from "@/modules/Food/assets/audio/alert.mp3";
import chimeFile from "../../../../assets/sounds/chime.wav";

const chime = new Audio(chimeFile);
const ring = new Audio(ringFile);

export const playNotificationSound = async () => {
  try { await chime.play(); return true; } catch { return false; }
};
export const playAlertRing = (loop = true) => {
  if (!ring.paused && ring.loop && loop) return true;
  ring.pause();
  ring.loop = loop;
  ring.play().catch(() => {});
  return true;
};
export const stopAlertRing = () => ring.pause();

export const isSoundEnabled = () => {
  try {
    return JSON.parse(hsLocal.getItem("vendorData") || "{}").settings?.soundAlerts !== false;
  } catch {
    return true;
  }
};
