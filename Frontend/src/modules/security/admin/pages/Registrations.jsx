import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, Globe, MapPin, Phone, QrCode, Search, Smartphone, UserRound, X } from "lucide-react";
import securityAdminApi, { adminErrorMessage } from "../adminApi";
import { AdminHeader, AdminPage, Badge, Pager, btnOutline, fmtDateTime, inputCls } from "../adminUi";

const LIMIT = 20;
const STATUS_TONE = { pending: "amber", approved: "green", rejected: "red" };
const TABS = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "", label: "All" },
];

function Row({ label, children }) {
  return (
    <div className="grid grid-cols-[120px_1fr] gap-3 py-1.5 text-sm">
      <dt className="text-gray-500">{label}</dt>
      <dd className="min-w-0 break-words text-gray-900">{children}</dd>
    </div>
  );
}

/** Personal QR requests: every one needs an admin's decision before the QR works. */
export default function SecurityAdminRegistrations() {
  const [query, setQuery] = useState({ status: "pending", search: "", page: 1 });
  const [draft, setDraft] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await securityAdminApi.registrations({ ...query, limit: LIMIT }));
    } catch (e) {
      toast.error(adminErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    load();
  }, [load]);

  const review = async (r, decision) => {
    let note;
    if (decision === "reject") {
      note = window.prompt(`Reject ${r.regNo} (${r.name})? Reason shown to the person (optional):`, "");
      if (note === null) return;
    } else if (!window.confirm(`Approve a personal QR for ${r.name} (+91 ${r.phone})?`)) {
      return;
    }
    setBusy(r.id);
    try {
      await securityAdminApi.reviewRegistration(r.id, decision, note?.trim() || undefined);
      toast.success(decision === "approve" ? "Approved — the personal QR is live" : "Rejected — the QR is free again");
      load();
    } catch (e) {
      toast.error(adminErrorMessage(e));
    } finally {
      setBusy("");
    }
  };

  const rows = data?.registrations || [];

  return (
    <AdminPage>
      <AdminHeader
        title="Personal QR requests"
        subtitle={`Check each person's details before approving.${data?.pending ? ` ${data.pending} waiting.` : ""}`}
        onRefresh={load}
        refreshing={loading}
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-gray-300 bg-white p-0.5">
          {TABS.map((t) => (
            <button
              key={t.value || "all"}
              type="button"
              onClick={() => setQuery((q) => ({ ...q, status: t.value, page: 1 }))}
              className={`h-9 rounded-md px-3.5 text-sm font-semibold ${query.status === t.value ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-50"}`}
            >
              {t.label}
              {t.value === "pending" && data?.pending ? <span className="ml-1.5 rounded-full bg-amber-400 px-1.5 text-[11px] text-gray-900">{data.pending}</span> : null}
            </button>
          ))}
        </div>
        <form
          className="flex min-w-[260px] flex-1 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery((q) => ({ ...q, search: draft.trim(), page: 1 }));
          }}
        >
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input className={`${inputCls} w-full pl-9`} placeholder="Name, mobile, address or REG-…" value={draft} onChange={(e) => setDraft(e.target.value)} />
          </div>
          <button type="submit" className={btnOutline}>
            Search
          </button>
        </form>
      </div>

      {loading && !data ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-72 animate-pulse rounded-2xl bg-gray-100" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-500">No requests here.</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {rows.map((r) => (
            <section key={r.id} className="rounded-2xl border border-gray-200 bg-white">
              <header className="flex items-start justify-between gap-3 border-b border-gray-100 px-5 py-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-amber-50 text-amber-700">
                    <UserRound className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-base font-bold text-gray-900">{r.name}</p>
                    <p className="font-mono text-xs text-gray-500">
                      {r.regNo} · {fmtDateTime(r.createdAt)}
                    </p>
                  </div>
                </div>
                <Badge tone={STATUS_TONE[r.status]}>{r.status}</Badge>
              </header>

              <dl className="px-5 py-3">
                <Row label="Mobile">
                  <a href={`tel:+91${r.phone}`} className="inline-flex items-center gap-1.5 font-semibold text-gray-900 hover:underline">
                    <Phone className="h-3.5 w-3.5" /> +91 {r.phone}
                  </a>
                  <span className="ml-2 text-xs text-gray-500">{r.source === "scan" && !r.account ? "OTP verified" : "Account number"}</span>
                </Row>
                <Row label="Address">
                  <span className="inline-flex items-start gap-1.5">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" /> {r.address}
                  </span>
                  {r.location ? (
                    <a
                      href={`https://maps.google.com/?q=${r.location.lat},${r.location.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="ml-2 text-xs font-semibold text-blue-600 hover:underline"
                    >
                      View on map
                    </a>
                  ) : null}
                </Row>
                {r.trustedPhone ? (
                  <Row label="Trusted person">
                    <a href={`tel:+91${r.trustedPhone}`} className="inline-flex items-center gap-1.5 font-semibold text-gray-900 hover:underline">
                      <Phone className="h-3.5 w-3.5" /> +91 {r.trustedPhone}
                    </a>
                    <span className="ml-2 text-xs text-gray-500">Gets their SOS</span>
                  </Row>
                ) : null}
                {r.email ? (
                  <Row label="Recovery email">
                    <span className="font-semibold text-gray-900">{r.email}</span>
                    <span className="ml-2 text-xs text-gray-500">Live Radar login (no OTP)</span>
                  </Row>
                ) : null}
                <Row label="How">
                  {r.source === "scan" ? (
                    <span className="inline-flex items-center gap-1.5">
                      <QrCode className="h-3.5 w-3.5 text-gray-400" /> Scanned a printed QR
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5">
                      <Smartphone className="h-3.5 w-3.5 text-gray-400" /> Requested in the app (new QR on approval)
                    </span>
                  )}
                </Row>
                {r.qr ? (
                  <Row label="QR">
                    <span className="font-mono font-semibold tracking-wider">{r.qr.displayCode}</span>
                    <span className="ml-2 text-xs text-gray-500">({r.qr.status})</span>
                  </Row>
                ) : null}
                <Row label="Account">
                  {r.account ? (
                    <span>
                      {r.account.name || "No name"} · {r.account.phone || r.account.email}
                      <span className="block text-xs text-gray-500">Member since {fmtDateTime(r.account.since)}</span>
                    </span>
                  ) : (
                    <span className="text-gray-500">Not signed up yet — the QR links when they sign in with this number</span>
                  )}
                </Row>
                {r.ip || r.userAgent ? (
                  <Row label="Submitted from">
                    <span className="inline-flex items-start gap-1.5 text-xs text-gray-600">
                      <Globe className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" />
                      <span>
                        {r.ip || "—"}
                        {r.userAgent ? <span className="block break-all text-gray-400">{r.userAgent}</span> : null}
                      </span>
                    </span>
                  </Row>
                ) : null}
                {r.status !== "pending" ? (
                  <Row label="Decided">
                    {fmtDateTime(r.reviewedAt)}
                    {r.reviewNote ? <span className="block text-xs text-gray-500">“{r.reviewNote}”</span> : null}
                    {r.status === "approved" ? (
                      <span className="block text-xs text-gray-500">{r.linked ? "Linked to their account" : "Waiting for them to sign in"}</span>
                    ) : null}
                  </Row>
                ) : null}
              </dl>

              {r.status === "pending" ? (
                <footer className="flex gap-2 border-t border-gray-100 px-5 py-3">
                  <button type="button" className={`${btnOutline} flex-1 text-rose-700`} disabled={busy === r.id} onClick={() => review(r, "reject")}>
                    <X className="h-4 w-4" /> Reject
                  </button>
                  <button
                    type="button"
                    className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    disabled={busy === r.id}
                    onClick={() => review(r, "approve")}
                  >
                    <Check className="h-4 w-4" /> Approve
                  </button>
                </footer>
              ) : null}
            </section>
          ))}
        </div>
      )}

      <Pager page={query.page} total={data?.total} limit={LIMIT} onPage={(page) => setQuery((q) => ({ ...q, page }))} />
    </AdminPage>
  );
}
