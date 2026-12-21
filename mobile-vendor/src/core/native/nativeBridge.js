// @native
// The web file also talks to the old WebView shell; the app only needs the shared de-duplication of
// order events that can arrive twice (socket and /food/sync).
const SEEN_LIMIT = 500;
const seen = new Set();

/** True once, false on repeats. */
export function markSeenEvent(eventId) {
  const id = String(eventId || '').trim();
  if (!id) return true;
  if (seen.has(id)) return false;
  seen.add(id);
  if (seen.size > SEEN_LIMIT) seen.delete(seen.values().next().value);
  return true;
}
