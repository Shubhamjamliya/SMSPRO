// The focused page's scroll view: window.scrollTo, scrollIntoView and sticky bars use it.
import { createContext } from "react";

let page = null;
/** Called by the page host while its screen is focused. Returns a release function. */
export const registerPage = (entry) => { page = entry; return () => { if (page === entry) page = null; }; };
export const scrollPage = (y) => page?.scroller.current?.scrollTo?.({ y, animated: true });
export function scrollPageTo(node, gap = 90) {
  const p = page;
  if (!p?.scroller.current) return;
  node.measureInWindow((x, y) => p.frame.current?.measureInWindow((fx, fy) => p.scroller.current?.scrollTo({ y: Math.max(0, p.offset.current + y - fy - gap), animated: true })));
}

/** { y: Animated.Value, content: ref, height } for sticky elements. */
export const PageScrollContext = createContext(null);
