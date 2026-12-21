// localStorage / sessionStorage for native. Reads are synchronous, as the screens expect: every
// key is loaded into memory before the first screen renders. Login tokens are kept in
// SecureStore, everything else in AsyncStorage. sessionStorage lives only while the app runs.
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";

const PREFIX = "partner:";
const SECRET_INDEX = "partner.secret.keys";
const isSecret = (key) => /token|^auth_|bank/i.test(key);
const secretName = (key) => `partner.${key.replace(/[^\w.-]/g, "_")}`;
// SecureStore warns above 2 KB per value; longer tokens are split.
const CHUNK = 1900;

async function writeSecret(key, value) {
  const name = secretName(key);
  const parts = value.match(new RegExp(`[\\s\\S]{1,${CHUNK}}`, "g")) || [""];
  await SecureStore.setItemAsync(`${name}.n`, String(parts.length));
  await Promise.all(parts.map((p, i) => SecureStore.setItemAsync(`${name}.${i}`, p)));
}
async function readSecret(key) {
  const name = secretName(key);
  const n = Number(await SecureStore.getItemAsync(`${name}.n`));
  if (!n) return null;
  const parts = await Promise.all(Array.from({ length: n }, (_, i) => SecureStore.getItemAsync(`${name}.${i}`)));
  return parts.some((p) => p === null) ? null : parts.join("");
}

// Writes are queued so a set followed by a remove lands in that order.
let queue = Promise.resolve();
const later = (job) => { queue = queue.then(job).catch(() => {}); };
export const storageSettled = () => queue;

class MemoryStorage {
  constructor(persist) {
    this.map = new Map();
    this.persist = persist;
  }
  get length() { return this.map.size; }
  key(i) { return [...this.map.keys()][i] ?? null; }
  getItem(key) { return this.map.has(String(key)) ? this.map.get(String(key)) : null; }
  setItem(key, value) {
    const k = String(key);
    const v = String(value);
    if (this.map.get(k) === v) return;
    this.map.set(k, v);
    if (!this.persist) return;
    if (isSecret(k)) {
      const index = JSON.stringify([...this.map.keys()].filter(isSecret));
      later(async () => { await writeSecret(k, v); await SecureStore.setItemAsync(SECRET_INDEX, index); });
    } else later(() => AsyncStorage.setItem(PREFIX + k, v));
  }
  removeItem(key) {
    const k = String(key);
    if (!this.map.delete(k) || !this.persist) return;
    if (isSecret(k)) {
      const index = JSON.stringify([...this.map.keys()].filter(isSecret));
      later(async () => { await SecureStore.deleteItemAsync(`${secretName(k)}.n`); await SecureStore.deleteItemAsync(`${secretName(k)}.0`); await SecureStore.setItemAsync(SECRET_INDEX, index); });
    } else later(() => AsyncStorage.removeItem(PREFIX + k));
  }
  clear() { for (const k of [...this.map.keys()]) this.removeItem(k); }
}

export const localStorage = new MemoryStorage(true);
export const sessionStorage = new MemoryStorage(false);

/** Load saved keys into memory. Call once, before rendering any screen. */
export async function hydrateStorage() {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX));
    for (const [k, v] of await AsyncStorage.multiGet(keys)) if (v !== null) localStorage.map.set(k.slice(PREFIX.length), v);
  } catch {
    // A broken cache must not stop the app from opening.
  }
  try {
    const index = JSON.parse((await SecureStore.getItemAsync(SECRET_INDEX)) || "[]");
    await Promise.all(index.map(async (k) => { const v = await readSecret(k); if (v !== null) localStorage.map.set(k, v); }));
  } catch {
    // Unreadable tokens mean signing in again.
  }
}
