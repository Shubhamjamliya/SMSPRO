import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { BellRing, Volume2 } from "lucide-react";
import constructionAdminApi from "../services/adminApi";
import { enableSound, startRinging } from "../../shared/ringer";

const POLL_MS = 5000;
const SEEN_KEY = "admin_announced_bookings";

const readSeen = () => {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(SEEN_KEY) || "[]"));
  } catch {
    return new Set();
  }
};

/**
 * Rings the office, on any admin page, when a booking needs a contractor assigned: nobody
 * accepted it in time, or the contractor the office chose did not. A booking that comes back
 * a second time rings again.
 */
export default function AdminBookingAlert() {
  const navigate = useNavigate();
  const location = useLocation();
  const [items, setItems] = useState([]);
  const [blocked, setBlocked] = useState(false);
  const seen = useRef(readSeen());

  const check = useCallback(async () => {
    let rows;
    try {
      ({ rows } = await constructionAdminApi.getAllBookings({ view: "needs_admin", limit: 50 }));
    } catch {
      return; // no permission for bookings, or offline: stay quiet
    }
    const keys = new Set(rows.map((r) => `${r.kind}-${r.id}`));
    const fresh = rows.filter((r) => !seen.current.has(`${r.kind}-${r.id}`));
    // Forget what has left the list, so the same booking coming back is news again.
    seen.current = keys;
    sessionStorage.setItem(SEEN_KEY, JSON.stringify([...keys]));
    setItems((current) => [...current.filter((r) => keys.has(`${r.kind}-${r.id}`)), ...fresh]);
  }, []);

  useEffect(() => {
    check();
    const timer = setInterval(check, POLL_MS);
    return () => clearInterval(timer);
  }, [check]);

  const ringing = items.length > 0;
  useEffect(() => (ringing ? startRinging(setBlocked) : undefined), [ringing]);

  if (!ringing) return null;
  const latest = items[items.length - 1];

  const assign = () => {
    setItems([]);
    const base = location.pathname.startsWith("/admin/construction") ? "/admin/construction" : "/admin/amc";
    navigate(`${base}/all-bookings?view=needs_admin`);
  };

  return (
    <div className="fixed bottom-5 right-5 z-[150] w-[22rem] max-w-[calc(100vw-2.5rem)] rounded-2xl border-2 border-[#FF6A00] bg-white p-4 shadow-2xl">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 animate-pulse items-center justify-center rounded-xl bg-[#FF6A00] text-white">
          <BellRing className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-gray-900">
            {items.length > 1 ? `${items.length} bookings need a contractor` : "Assign a contractor"}
          </p>
          <p className="truncate text-xs text-gray-600">{latest.reference} · {latest.title} · {latest.city}</p>
          <p className="truncate text-xs text-gray-500">{latest.note || "No contractor accepted it in time"}</p>
        </div>
      </div>
      {blocked ? (
        <button
          type="button"
          onClick={() => enableSound().then(() => setBlocked(false)).catch(() => {})}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-amber-50 py-2 text-xs font-semibold text-amber-800"
        >
          <Volume2 className="h-4 w-4" /> Tap to turn the sound on
        </button>
      ) : null}
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={assign} className="flex-1 rounded-lg bg-[#FF6A00] py-2 text-sm font-semibold text-white hover:bg-[#e65f00]">
          Assign
        </button>
        <button type="button" onClick={() => setItems([])} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-600">
          Dismiss
        </button>
      </div>
    </div>
  );
}
