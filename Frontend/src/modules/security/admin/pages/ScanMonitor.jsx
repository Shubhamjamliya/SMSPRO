import React, { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, ExternalLink, List, Map as MapIcon, MapPin, MapPinOff, PhoneCall, ScanLine, Search, UserCheck } from "lucide-react";
import securityAdminApi, { adminErrorMessage } from "../adminApi";
import { AdminHeader, AdminPage, Badge, Pager, Stat, Table, btnOutline, fmtDateTime, inputCls } from "../adminUi";

const ScanMap = lazy(() => import("../components/ScanMap"));

const LIMIT = 30;
const TYPE_LABEL = { self: "Personal", vehicle: "Vehicle", person: "Family", item: "Item" };
const LOCATION_LABEL = { denied: "Location refused", unavailable: "No location (device)", pending: "Location not received" };

/**
 * Safety monitoring: every scan of every QR — who scanned (when signed in),
 * device, IP, time and the exact location when the scanner allowed it.
 */
export default function SecurityAdminScanMonitor() {
  const [query, setQuery] = useState(() => ({
    search: "",
    location: "",
    blank: "",
    signedIn: "",
    suspicious: new URLSearchParams(window.location.search).get("suspicious") === "true" ? "true" : "",
    called: "",
    from: "",
    to: "",
    page: 1,
  }));
  const [view, setView] = useState("list");
  const [mapDays, setMapDays] = useState("7");
  const [mapData, setMapData] = useState(null);
  const [draft, setDraft] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = Object.fromEntries(Object.entries({ ...query, limit: LIMIT }).filter(([, v]) => v !== ""));
      setData(await securityAdminApi.scans(params));
    } catch (e) {
      toast.error(adminErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (view !== "map") return;
    setMapData(null);
    securityAdminApi
      .scanMap({ days: mapDays, ...(query.suspicious ? { suspicious: "true" } : {}) })
      .then(setMapData)
      .catch((e) => toast.error(adminErrorMessage(e)));
  }, [view, mapDays, query.suspicious]);

  const setFilter = (key) => (e) => setQuery((q) => ({ ...q, [key]: e.target.value, page: 1 }));

  const columns = [
    {
      key: "at",
      label: "When",
      render: (s) => <span className="whitespace-nowrap text-xs text-gray-700">{fmtDateTime(s.at)}</span>,
    },
    {
      key: "qr",
      label: "QR scanned",
      render: (s) => (
        <div>
          <p className="font-mono text-[13px] font-semibold tracking-wider">{s.tag?.displayCode || "—"}</p>
          {s.asset ? (
            <p className="text-xs text-gray-500">
              {TYPE_LABEL[s.asset.type]} · {s.asset.label}
              {s.asset.plateNo ? ` · ${s.asset.plateNo}` : ""}
            </p>
          ) : (
            <p className="text-xs text-gray-500">{s.tagState === "unassigned" ? "Blank QR" : s.tagState === "reserved" ? "Pending personal QR" : "—"}</p>
          )}
        </div>
      ),
    },
    {
      key: "owner",
      label: "Owner",
      render: (s) => (s.owner ? <div><p>{s.owner.name || "—"}</p><p className="text-xs text-gray-500">{s.owner.phone}</p></div> : <span className="text-gray-400">—</span>),
    },
    {
      key: "scanner",
      label: "Scanned by",
      render: (s) => (
        <div className="max-w-[260px]">
          {s.scanner.user ? (
            <p className="inline-flex items-center gap-1 font-medium text-emerald-800">
              <UserCheck className="h-3.5 w-3.5" /> {s.scanner.user.name || "User"} · {s.scanner.user.phone || s.scanner.user.email}
            </p>
          ) : (
            <p className="text-gray-600">Not signed in</p>
          )}
          <p className="text-xs text-gray-500">
            {s.scanner.device} · IP {s.scanner.ip || "—"}
          </p>
          {s.calls?.length ? (
            <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-indigo-800">
              <PhoneCall className="h-3 w-3" /> Asked for a call: {s.calls.map((c) => `+91 ${c.phone}`).join(", ")}
            </p>
          ) : null}
          {s.scanner.userAgent ? (
            <p className="truncate text-[11px] text-gray-400" title={s.scanner.userAgent}>
              {s.scanner.userAgent}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "location",
      label: "Location",
      render: (s) =>
        s.location ? (
          <div className="max-w-[260px]">
            <a href={s.location.mapUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline">
              <MapPin className="h-3.5 w-3.5" /> Open map <ExternalLink className="h-3 w-3" />
            </a>
            {s.location.address ? <p className="text-xs text-gray-600">{s.location.address}</p> : null}
            <p className="text-[11px] text-gray-400">
              {s.location.lat.toFixed(5)}, {s.location.lng.toFixed(5)}
              {s.location.accuracy ? ` · ±${Math.round(s.location.accuracy)} m` : ""}
            </p>
          </div>
        ) : (
          <span className="inline-flex items-center gap-1 text-xs text-gray-500">
            <MapPinOff className="h-3.5 w-3.5" /> {LOCATION_LABEL[s.locationStatus] || "—"}
          </span>
        ),
    },
    {
      key: "outcome",
      label: "",
      render: (s) => (
        <div className="flex flex-col items-start gap-1">
          {s.suspicious ? (
            <span title={s.suspiciousReason}>
              <Badge tone="red">⚠ Suspicious</Badge>
            </span>
          ) : null}
          {s.suspicious && s.suspiciousReason ? <p className="max-w-[160px] text-[11px] text-red-700">{s.suspiciousReason}</p> : null}
          {s.ownerNotified ? <Badge tone="green">Owner notified</Badge> : null}
          {s.resultedInAlert ? <Badge tone="amber">Message sent</Badge> : null}
        </div>
      ),
    },
  ];

  return (
    <AdminPage>
      <AdminHeader title="Scan monitoring" subtitle="Every QR scan, with who, where and from which device — for safety and security" onRefresh={load} refreshing={loading} />

      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="Scans today" value={data?.summary?.today ?? "—"} icon={ScanLine} />
        <Stat label="With location (7 days)" value={data?.summary?.withLocationLast7d ?? "—"} icon={MapPin} tone="green" />
        <Stat label="Suspicious (7 days)" value={data?.summary?.suspiciousLast7d ?? "—"} icon={AlertTriangle} tone="red" />
        <Stat label="Matching filters" value={data?.total ?? "—"} icon={Search} tone="gold" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-gray-300 bg-white p-0.5">
          {[
            { v: "list", label: "List", Icon: List },
            { v: "map", label: "Map", Icon: MapIcon },
          ].map(({ v, label, Icon }) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-md px-3.5 text-sm font-semibold ${view === v ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-50"}`}
            >
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>
        <label className="inline-flex items-center gap-2 text-sm font-medium text-gray-700">
          <input type="checkbox" className="h-4 w-4" checked={query.suspicious === "true"} onChange={(e) => setQuery((q) => ({ ...q, suspicious: e.target.checked ? "true" : "", page: 1 }))} />
          Suspicious only
        </label>
        {view === "map" ? (
          <select className={inputCls} value={mapDays} onChange={(e) => setMapDays(e.target.value)} aria-label="Period">
            <option value="1">Last 24 hours</option>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
          </select>
        ) : null}
      </div>

      {view === "map" ? (
        <>
          <Suspense fallback={<div className="h-[560px] animate-pulse rounded-2xl bg-gray-100" />}>
            {mapData ? <ScanMap points={mapData.points} /> : <div className="h-[560px] animate-pulse rounded-2xl bg-gray-100" />}
          </Suspense>
          <p className="text-xs text-gray-500">
            {mapData ? `${mapData.points.length} scans with a location` : "Loading…"} · red dots are suspicious. Only scans where the person allowed location appear here.
          </p>
        </>
      ) : null}

      {view === "list" ? (
      <>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery((q) => ({ ...q, search: draft.trim(), page: 1 }));
        }}
      >
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input className={`${inputCls} w-full pl-9`} placeholder="QR code, name, asset no. or vehicle number" value={draft} onChange={(e) => setDraft(e.target.value)} />
        </div>
        <select className={inputCls} value={query.location} onChange={setFilter("location")}>
          <option value="">Any location</option>
          <option value="shared">Location shared</option>
          <option value="denied">Location refused</option>
          <option value="unavailable">No location</option>
        </select>
        <select className={inputCls} value={query.signedIn} onChange={setFilter("signedIn")}>
          <option value="">Any scanner</option>
          <option value="true">Signed-in scanners</option>
        </select>
        <select className={inputCls} value={query.called} onChange={setFilter("called")}>
          <option value="">Any call</option>
          <option value="true">Asked for a masked call</option>
        </select>
        <select className={inputCls} value={query.blank} onChange={setFilter("blank")}>
          <option value="">All QRs</option>
          <option value="true">Blank / unlinked QRs</option>
        </select>
        <input type="date" className={inputCls} value={query.from} onChange={setFilter("from")} aria-label="From date" />
        <input type="date" className={inputCls} value={query.to} onChange={setFilter("to")} aria-label="To date" />
        <button type="submit" className={btnOutline}>
          Search
        </button>
      </form>

      <Table columns={columns} rows={data?.scans || []} loading={loading && !data} empty="No scans match." />
      <Pager page={query.page} total={data?.total} limit={LIMIT} onPage={(page) => setQuery((q) => ({ ...q, page }))} />
      </>
      ) : null}
    </AdminPage>
  );
}
