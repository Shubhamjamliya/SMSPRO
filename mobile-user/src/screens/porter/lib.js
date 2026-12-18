// Porter helpers: money, dates, place lines, fares and the invoice (web porter/user/utils).
export const B = "#2F6BFF"; // the booking steps' blue; home, shipments and tracking use the app theme
export const INK = "#0F172A";
export const GREY = "#6B7280";
export const PALE = "#94A3B8";
export const ORANGE = "#FF6A00";
export const GREEN = "#2e7d32";

export const PAYMENT_METHODS = [
  { id: "cash", label: "Cash", subtitle: "Pay partner on delivery", recommended: true },
  { id: "wallet", label: "Wallet", subtitle: "Pay from wallet balance" },
  { id: "upi", label: "UPI", subtitle: "Google Pay, PhonePe, Paytm" },
];

const round2 = (n) => Math.round(Number(n || 0) * 100) / 100;
export const inr = (n) => `₹${round2(n).toLocaleString("en-IN")}`;
export const rupee = (n) => (Number.isFinite(Number(n)) ? `₹${Math.round(Number(n)).toLocaleString("en-IN")}` : "₹—");

/** "16 Dec, 2:45 pm" */
export function when(value) {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return "";
  const day = d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  return `${day}, ${d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true })}`;
}

export const titleOf = (address = "") => String(address).split(",")[0].trim() || "Selected location";
export const hasPoint = (p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng);
export const personLine = (p) => [p?.personName, p?.personPhone].filter(Boolean).join(" · ") || p?.title || "";
export const addressLine = (p) => [p?.addressDetails, p?.address].filter(Boolean).join(", ") || "—";
export const titleCase = (text) => String(text || "").replace(/\b\w/g, (c) => c.toUpperCase());

export const tripTotal = (trip) => round2(trip?.fare?.total ?? trip?.fareEstimateTotal);
export const isPrepaid = (trip) => ["wallet", "upi", "razorpay"].includes(String(trip?.payment?.method || "").toLowerCase());
export const isPaid = (trip) => ["paid", "completed", "captured"].includes(String(trip?.payment?.status || "").toLowerCase());
export const isSettled = (trip) => isPaid(trip) && !(Number(trip?.payment?.extraDue) > 0.009);
/** Created for wallet or online payment but never paid: no partner is searched until it is. */
export const needsPayment = (trip) => trip?.status === "quoted" && isPrepaid(trip) && !isPaid(trip);

export function fareRows(trip) {
  const f = trip?.fare || {};
  const base = round2(f.base) + round2(f.distance) + round2(f.weight) + round2(f.waiting);
  const surge = Number(f.surgeMultiplier || 1);
  const rows = [
    ["Base fare", f.base],
    ["Distance charge", f.distance],
    ["Weight charge", f.weight],
    [f.billableLoadingMin > 0 ? `Loading overtime (${f.billableLoadingMin} min)` : "Loading overtime", f.waiting],
    [`Surge charge (${surge}x)`, surge > 1 ? round2(f.subtotal) - base : 0],
    ["Platform fee", f.platformFee],
  ]
    .map(([label, value]) => ({ label, value: round2(value) }))
    .filter((r) => r.value > 0);
  return rows.length ? rows : [{ label: "Trip fare", value: tripTotal(trip) }];
}

/** Loading clock while the parcel goes onto the vehicle; overtime is billed per started minute. */
export function loadingClock(trip, now) {
  const free = Math.max(0, Number(trip?.freeLoadingMinutes ?? 60));
  const rate = Math.max(0, Number(trip?.extraLoadingPerMinCharge ?? 3));
  const start = new Date(trip?.loadingStartedAt || now).getTime();
  const end = trip?.loadedAt ? new Date(trip.loadedAt).getTime() : now;
  const seconds = Math.max(0, Math.floor((end - start) / 1000));
  const billable = Math.max(0, Math.ceil(seconds / 60) - free);
  return { free, rate, seconds, freeSeconds: free * 60, billable, charge: billable * rate };
}
export const mmss = (sec) => `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;

export function payLabel(trip, company) {
  const id = String(trip?.payment?.method || "cash").toLowerCase();
  if (id === "wallet") return `${company} Wallet`;
  if (id === "upi" || id === "razorpay") return "Online (UPI)";
  if (id === "qr" || id === "razorpay_qr") return "QR payment";
  return "Cash";
}

const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function invoiceParts(trip, company) {
  const done = new Date(trip.completedAt || trip.createdAt);
  return {
    title: `${company} — Porter`,
    facts: [
      ["Tracking ID", trip.tripNumber],
      ["Delivered", `${done.toLocaleDateString("en-IN")} ${when(done).split(", ")[1] || ""}`],
      ["Vehicle", trip.vehicle?.name],
      ["Partner", trip.driver?.name],
    ].filter(([, v]) => v),
    route: [
      ["Pickup", trip.pickup?.address || "—"],
      ["Drop", trip.drop?.address || "—"],
    ],
    rows: [...fareRows(trip).map((r) => [r.label, rupee(r.value)]), ["Total paid", rupee(tripTotal(trip))]],
    paid: `Paid via: ${payLabel(trip, company)}`,
  };
}

export function invoiceText(trip, company) {
  const { title, facts, route, rows, paid } = invoiceParts(trip, company);
  const lines = (list) => list.map(([k, v]) => `${k}: ${v}`);
  return [`${title} delivery invoice`, ...lines(facts), "", "Route", ...lines(route), "", "Payment", ...lines(rows), paid].join("\n");
}

export function invoiceHtml(trip, company) {
  const { title, facts, route, rows, paid } = invoiceParts(trip, company);
  const p = (list) => list.map(([k, v]) => `<p>${esc(k)}: ${esc(v)}</p>`).join("");
  return `<!DOCTYPE html><html><head><meta charset="utf-8" /><style>@page{size:A4;margin:18mm 20mm}body{font:10pt Helvetica,Arial,sans-serif;color:#000}h1{font-size:16pt}h2{font-size:12pt;margin:18px 0 6px}p{margin:0 0 6px;line-height:1.45}p.t{font-size:11pt;font-weight:bold}</style></head><body><h1>${esc(title)} Invoice</h1>${p(facts)}<h2>Route</h2>${p(route)}<h2>Payment summary</h2>${p(rows.slice(0, -1))}<p class="t">${esc(rows.at(-1).join(": "))}</p><p>${esc(paid)}</p></body></html>`;
}
