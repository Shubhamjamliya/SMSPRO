// A page that stays in the stack shows old data when the customer comes back to it (the web page
// is mounted afresh). Reloads on return, and every `every` ms while the page is open.
import { useFocusEffect } from "expo-router";
import { useCallback, useRef } from "react";
import { AppState } from "react-native";
import useLatest from "./useLatest";

export default function useFocusReload(reload, every = 0) {
  const reloadRef = useLatest(reload);
  const seenRef = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (seenRef.current) reloadRef.current();
      seenRef.current = true;
      if (!every) return undefined;
      const timer = setInterval(() => AppState.currentState === "active" && reloadRef.current(), every);
      const sub = AppState.addEventListener("change", (state) => state === "active" && reloadRef.current());
      return () => {
        clearInterval(timer);
        sub.remove();
      };
    }, [every, reloadRef]),
  );
}
