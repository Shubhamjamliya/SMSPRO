// Home Services cart badge for the bottom bar; useHsCart keeps it current.
import { useSyncExternalStore } from "react";

let count = 0;
const listeners = new Set();

export function setServicesCartCount(next) {
  if (next === count) return;
  count = next;
  listeners.forEach((fn) => fn());
}

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const useServicesCartCount = () => useSyncExternalStore(subscribe, () => count);
