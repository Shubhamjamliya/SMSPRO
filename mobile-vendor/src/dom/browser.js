// The browser globals the screens use, backed by native APIs: window events, location,
// visibility, clipboard, sharing, vibration, geolocation, audio and dialogs.
import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import * as Clipboard from "expo-clipboard";
import { WEB_ORIGIN } from "@/config";
import { File as DiskFile, Paths } from "expo-file-system";
import { Image as ExpoImage } from "expo-image";
import * as Location from "expo-location";
import * as Sharing from "expo-sharing";
import { Alert, AppState, Dimensions, Linking, Share, Vibration } from "react-native";
import { elementById } from "./elements";
import { isNativeFile, pickFiles } from "./files";
import { google } from "./google";
import { go, historyLength, locationNow, reloadScreen } from "./navigation";
import { scrollPage, scrollPageTo } from "./page-scroll";
import { localStorage, sessionStorage } from "./storage";
import { connectWindowTouches } from "./touch";

// ---------- Events ----------

class Emitter {
  listeners = new Map();
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
  }
  removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
  dispatchEvent(event) {
    for (const fn of [...(this.listeners.get(event.type) || [])]) {
      try { (fn.handleEvent || fn)(event); } catch (err) { if (__DEV__) console.warn(`[event ${event.type}]`, err?.message); }
    }
    return true;
  }
}
export class Event {
  constructor(type, init = {}) { this.type = type; this.bubbles = init.bubbles; }
  preventDefault() {}
  stopPropagation() {}
}
export class CustomEvent extends Event {
  constructor(type, init = {}) { super(type, init); this.detail = init.detail ?? null; }
}
/** Text held for saving, or the picked file it was made from. */
export class Blob {
  constructor(parts = [], { type = "" } = {}) {
    const source = parts[0];
    if (source?.uri) { this.uri = source.uri; this.name = source.name; this.size = source.size || 0; } else { this.parts = parts; this.size = parts.reduce((n, p) => n + (p?.length || 0), 0); }
    this.type = type || source?.type || "";
  }
  static [Symbol.hasInstance](v) { return isNativeFile(v) || Boolean(v?.parts); }
}
/** FormData.append takes picked files as they are, so a File made from one keeps its uri. */
export class File {
  constructor(parts, name, options = {}) {
    const source = parts?.[0];
    if (source?.uri) this.uri = source.uri;
    else this.parts = parts;
    this.name = name || source?.name;
    this.type = options.type || source?.type;
    this.size = source?.size || 0;
    this.lastModified = options.lastModified || Date.now();
  }
  static [Symbol.hasInstance](v) { return isNativeFile(v); }
}
/** addEventListener for one-shot loaders; it fills the same slot as onload / onerror. */
class Loader {
  addEventListener(type, fn) { const key = `on${type}`; const before = this[key]; this[key] = (e) => { before?.(e); fn(e); }; }
}
export class FileReader extends Loader {
  readAsDataURL(file) {
    const job = /^data:/.test(file?.uri || "") ? Promise.resolve(file.uri) : new DiskFile(file.uri).base64().then((b64) => `data:${file.type || "application/octet-stream"};base64,${b64}`);
    job.then((result) => { this.result = result; const e = { target: this }; this.onload?.(e); this.onloadend?.(e); }, (error) => { this.error = error; this.onerror?.({ target: this }); });
  }
}
/** new Image(): preloading and measuring. */
export class Image extends Loader {
  set src(uri) {
    this._src = uri;
    ExpoImage.loadAsync({ uri }).then((ref) => { this.width = this.naturalWidth = ref.width; this.height = this.naturalHeight = ref.height; this.onload?.({ target: this }); }, (e) => this.onerror?.(e));
  }
  get src() { return this._src; }
}
// Looks where the element is a few times a second and reports when it comes into or leaves view.
export class IntersectionObserver {
  constructor(callback, { rootMargin = "0px" } = {}) { this.callback = callback; this.margin = parseInt(rootMargin, 10) || 0; this.seen = new Map(); }
  observe(target) {
    this.seen.set(target, null);
    const look = () => target?.measureInWindow?.((x, y, width, height) => {
      if (!this.seen.has(target)) return;
      const isIntersecting = y < Dimensions.get("window").height + this.margin && y + height > -this.margin;
      if (isIntersecting === this.seen.get(target)) return;
      this.seen.set(target, isIntersecting);
      this.callback([{ isIntersecting, target, intersectionRatio: isIntersecting ? 1 : 0 }], this);
    });
    look();
    this.timer ||= setInterval(() => this.looks.forEach((fn) => fn()), 300);
    (this.looks ||= []).push(look);
  }
  unobserve(target) { this.seen.delete(target); if (!this.seen.size) this.disconnect(); }
  disconnect() { clearInterval(this.timer); this.timer = null; this.looks = []; this.seen.clear(); }
}
export class MutationObserver { observe() {} disconnect() {} }
export class ResizeObserver { observe() {} unobserve() {} disconnect() {} }
/** Web Notifications do not exist here; push.js shows native ones. */
export const Notification = { permission: "granted", requestPermission: async () => "granted" };
export const getComputedStyle = () => ({ getPropertyValue: () => "" });

/** element.scrollIntoView(): scroll the page or list that holds it. */
export function scrollIntoView(node) {
  const el = node?.current ?? node;
  if (el?.scrollToMe) el.scrollToMe();
  else if (el?.measureInWindow) scrollPageTo(el);
}

const events = new Emitter();
const docEvents = new Emitter();
connectWindowTouches((event) => { events.dispatchEvent(event); docEvents.dispatchEvent(event); });
let visible = AppState.currentState !== "background";
AppState.addEventListener("change", (state) => {
  const next = state === "active";
  if (next === visible) return;
  visible = next;
  docEvents.dispatchEvent(new Event("visibilitychange"));
  events.dispatchEvent(new Event(next ? "focus" : "blur"));
});

export const emitOnline = (online) => {
  navigator.onLine = online;
  events.dispatchEvent(new Event(online ? "online" : "offline"));
};

// ---------- Location ----------

const locationObject = {
  get pathname() { return locationNow().pathname; },
  get search() { return locationNow().search; },
  get href() { const l = locationNow(); return l.pathname + l.search; },
  set href(url) { openUrl(url, true); },
  hash: "", origin: WEB_ORIGIN, host: "", hostname: "", protocol: "https:",
  assign: (url) => openUrl(url, true),
  replace: (url) => openUrl(url, true),
  reload: () => reloadScreen(),
  toString() { return locationObject.href; },
};
function openUrl(url, replace) {
  const target = String(url || "");
  if (/^(https?:|tel:|mailto:|sms:|whatsapp:|geo:|upi:)/i.test(target)) Linking.openURL(target).catch(() => {});
  else if (target.startsWith("file:")) shareFile(target);
  else if (target.startsWith("data:")) shareDataUrl(target).catch(() => {});
  else go(target, { replace });
}

async function shareDataUrl(url) {
  const [, mimeType = "image/jpeg", body] = url.match(/^data:([^;,]+)[^,]*,(.*)$/s) || [];
  if (!body) return;
  const file = new DiskFile(Paths.cache, `file-${Date.now()}.${mimeType.split("/")[1].replace("jpeg", "jpg")}`);
  file.write(body, { encoding: "base64" });
  await shareFile(file.uri, { mimeType });
}

export async function shareFile(uri, options) {
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, options);
}

// ---------- Dialogs ----------

/** window.confirm, as a promise. */
export const confirmAsync = (message) => new Promise((resolve) => {
  const [title, ...rest] = String(message ?? "Are you sure?").split("\n");
  Alert.alert(rest.length ? title : "Please confirm", rest.length ? rest.join("\n").trim() : title, [
    { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
    { text: "OK", onPress: () => resolve(true) },
  ], { cancelable: true, onDismiss: () => resolve(false) });
});
export const promptAsync = (message, initial = "") => new Promise((resolve) => askText({ message: String(message ?? ""), initial: String(initial ?? ""), resolve }));
// The root layout installs the dialog (see prompt.js).
let askText = ({ resolve }) => resolve(null);
export const installPrompt = (show) => { askText = show; };
export const alert = (message) => Alert.alert("", String(message ?? ""));

// ---------- Audio ----------

let audioReady = false;
export class Audio {
  constructor(src) { this._src = src; this.loop = false; this.volume = 1; this.currentTime = 0; this.paused = true; this.muted = false; }
  set src(v) { if (v !== this._src) this._release(); this._src = v; }
  get src() { return this._src; }
  addEventListener() {}
  removeEventListener() {}
  setAttribute() {}
  removeAttribute() {}
  load() {}
  async play() {
    if (this.muted || !this._src) return;
    if (!audioReady) { audioReady = true; await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: "duckOthers" }).catch(() => {}); }
    this._player ??= createAudioPlayer(typeof this._src === "string" ? { uri: this._src } : this._src);
    this._player.loop = this.loop;
    this._player.volume = this.volume;
    await this._player.seekTo(0).catch(() => {});
    this._player.play();
    this.paused = false;
  }
  pause() { this._player?.pause(); this.paused = true; }
  _release() { this._player?.remove(); this._player = null; }
}

// ---------- navigator ----------

const position = (p) => ({ coords: { ...p.coords, latitude: p.coords.latitude, longitude: p.coords.longitude }, timestamp: p.timestamp });
async function allowLocation() {
  const p = await Location.requestForegroundPermissionsAsync();
  if (p.granted) return true;
  if (!p.canAskAgain) Alert.alert("Location is blocked", "Allow location access for SMSPRO Partner in your phone settings.", [{ text: "Not now" }, { text: "Open settings", onPress: () => Linking.openSettings() }]);
  return false;
}
const DENIED = { code: 1, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3, message: "Location permission was denied." };
const watches = new Map();
let watchId = 0;
const geolocation = {
  async getCurrentPosition(ok, fail, options = {}) {
    try {
      if (!(await allowLocation())) { fail?.(DENIED); return; }
      const accuracy = options.enableHighAccuracy ? Location.Accuracy.High : Location.Accuracy.Balanced;
      const timeout = new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error("Timed out finding your location."), { code: 3 })), options.timeout || 15000));
      const last = await Location.getLastKnownPositionAsync({ maxAge: options.maximumAge || 60000 });
      const found = await Promise.race([Location.getCurrentPositionAsync({ accuracy }), timeout]).catch((err) => { if (last) return last; throw err; });
      ok?.(position(found));
    } catch (err) {
      fail?.({ ...DENIED, code: err?.code === 3 ? 3 : 2, message: err?.message || "Could not find your location." });
    }
  },
  watchPosition(ok, fail, options = {}) {
    const id = ++watchId;
    watches.set(id, null);
    (async () => {
      if (!(await allowLocation())) { fail?.(DENIED); return; }
      const sub = await Location.watchPositionAsync({ accuracy: options.enableHighAccuracy ? Location.Accuracy.High : Location.Accuracy.Balanced, timeInterval: 4000, distanceInterval: 5 }, (p) => ok?.(position(p)));
      if (watches.has(id)) watches.set(id, sub);
      else sub.remove();
    })().catch((err) => fail?.({ ...DENIED, code: 2, message: err?.message }));
    return id;
  },
  clearWatch(id) { watches.get(id)?.remove?.(); watches.delete(id); },
};

export const navigator = {
  onLine: true,
  language: "en-IN",
  languages: ["en-IN", "en"],
  userAgent: "SMSPRO-Partner-Android",
  platform: "Android",
  geolocation,
  clipboard: { writeText: (t) => Clipboard.setStringAsync(String(t)).then(() => undefined), readText: () => Clipboard.getStringAsync() },
  vibrate(pattern) { if (!pattern || (Array.isArray(pattern) && !pattern.length)) Vibration.cancel(); else Vibration.vibrate(Array.isArray(pattern) ? [0, ...pattern] : pattern); return true; },
  share: ({ title, text, url }) => Share.share({ title, message: [text, url].filter(Boolean).join("\n") }),
  permissions: { query: async () => { const p = await Location.getForegroundPermissionsAsync(); return { state: p.granted ? "granted" : p.canAskAgain ? "prompt" : "denied", addEventListener() {}, removeEventListener() {} }; } },
};

// ---------- window & document ----------

export const window = {
  addEventListener: (t, fn) => events.addEventListener(t, fn),
  removeEventListener: (t, fn) => events.removeEventListener(t, fn),
  dispatchEvent: (e) => events.dispatchEvent(e),
  location: locationObject,
  localStorage,
  sessionStorage,
  navigator,
  history: { back: () => go(-1), forward() {}, go: (n) => go(n), pushState() {}, replaceState() {}, state: null, get length() { return historyLength(); } },
  get innerWidth() { return Dimensions.get("window").width; },
  get innerHeight() { return Dimensions.get("window").height; },
  devicePixelRatio: 2,
  scrollY: 0,
  scrollTo: (a, b) => scrollPage(typeof a === "object" ? a?.top ?? 0 : b ?? 0),
  scrollBy() {},
  open(url) { openUrl(url, false); return { closed: false, focus() {}, close() {}, opener: null, document: { write() {}, close() {} }, location: { set href(u) { openUrl(u, false); } } }; },
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }),
  getSelection: () => null,
  setTimeout: (...a) => setTimeout(...a),
  clearTimeout: (id) => clearTimeout(id),
  setInterval: (...a) => setInterval(...a),
  clearInterval: (id) => clearInterval(id),
  requestAnimationFrame: (fn) => requestAnimationFrame(fn),
  cancelAnimationFrame: (id) => cancelAnimationFrame(id),
  requestIdleCallback: (fn) => setTimeout(() => fn({ didTimeout: false, timeRemaining: () => 10 }), 1),
  alert,
  isSecureContext: true,
  google,
  Notification: undefined,
};
const inert = () => ({ style: { setProperty() {}, removeProperty() {} }, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, setAttribute() {}, removeAttribute() {}, getAttribute: () => null, appendChild() {}, removeChild() {}, remove() {}, click() {}, addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], contains: () => false, focus() {}, blur() {}, scrollHeight: 0, scrollTop: 0 });
export const document = {
  ...inert(),
  addEventListener: (t, fn) => docEvents.addEventListener(t, fn),
  removeEventListener: (t, fn) => docEvents.removeEventListener(t, fn),
  body: { ...inert(), scrollTo: () => scrollPage(0) },
  head: inert(),
  documentElement: inert(),
  activeElement: null,
  title: "",
  get visibilityState() { return visible ? "visible" : "hidden"; },
  get hidden() { return !visible; },
  getElementById: (id) => elementById(id)?.current || null,
  createElement: (tag) => (tag === "a" ? { ...inert(), href: "", download: "", setAttribute(k, v) { this[k] = v; }, click() { saveLink(this); } } : tag === "input" ? { ...inert(), click() { pickLink(this); } } : inert()),
};
// <a download> builds: CSV exports and invoices go to the share sheet.
function saveLink({ href, download }) {
  const file = texts.get(href);
  const inline = /^data:([^,;]*)[^,]*,(.*)$/s.exec(href || "");
  if (inline) saveAndShare(download || "export.txt", decodeURIComponent(inline[2]), { mimeType: inline[1] }).catch((err) => alert(err?.message || "Could not save the file."));
  else if (file) saveAndShare(download || "export.txt", file.parts.join(""), { mimeType: file.type?.split(";")[0] }).catch((err) => alert(err?.message || "Could not save the file."));
  else if (download && /^https?:/.test(href)) downloadAndShare(href, download).catch(() => alert("Could not download the file. Please try again."));
  else if (href) openUrl(href, false);
}
// document.createElement("input") with type=file.
async function pickLink(input) {
  const files = await pickFiles({ accept: input.accept, multiple: input.multiple, capture: input.capture });
  if (files.length) input.onchange?.({ target: { files, value: "" } });
  else input.oncancel?.();
}

/** URL.createObjectURL(file): a picked file already has an address; text gets one for saving. */
const texts = new Map();
let textId = 0;
export const objectUrl = (file) => {
  if (file?.uri) return file.uri;
  if (!file?.parts) return "";
  const url = `text:${++textId}`;
  texts.set(url, file);
  return url;
};
export const revokeUrl = () => {};
/** A picked file that is not uploaded yet (the web checks for "blob:"). */
export const isLocalUrl = (url) => /^(blob|file|content|text):/i.test(String(url ?? ""));

// ---------- Saving files ----------

const safeName = (name) => String(name || "file").replace(/[^\w.-]+/g, "_");
export const tapped = (target) => {
  const e = { type: "mousedown", target, preventDefault() {}, stopPropagation() {} };
  for (const type of ["mousedown", "pointerdown", "touchstart", "click"]) docEvents.dispatchEvent({ ...e, type });
};
/** Write text or base64 to a file and open the share sheet (the web's download). */
export async function saveAndShare(name, data, { base64 = false, mimeType } = {}) {
  const file = new DiskFile(Paths.cache, safeName(name));
  if (file.exists) file.delete();
  file.create();
  file.write(base64 ? Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) : data);
  await shareFile(file.uri, { mimeType, dialogTitle: name });
  return file.uri;
}
/** Download a file from the server, then share it. */
export async function downloadAndShare(url, name, headers) {
  const target = new DiskFile(Paths.cache, safeName(name || url.split("/").pop().split("?")[0]));
  if (target.exists) target.delete();
  const file = await DiskFile.downloadFileAsync(url, target, headers ? { headers } : undefined);
  await shareFile(file.uri);
  return file.uri;
}

export { localStorage, sessionStorage };
