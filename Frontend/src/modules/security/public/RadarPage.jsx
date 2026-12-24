import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  Check,
  Copy,
  Loader2,
  LogOut,
  MapPin,
  Radar,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Share2,
  Smartphone,
  WifiOff,
} from "lucide-react";
import { publicApi, RADAR_TOKEN_KEY } from "../services/publicApi";
import { getGoogleMapsApiKey } from "@food/utils/googleMapsApiKey";
import { loadGoogleMaps } from "@core/services/googleMapsLoader";

/**
 * Live Radar (anti-theft). Opened two ways:
 *  - /radar — the owner, after the recovery login on their QR's scan page.
 *  - /radar/share/:token — a read-only link the owner made for the police.
 *
 * It polls the server rather than holding a socket: it is opened on a borrowed
 * phone, often on a weak signal, and a poll recovers by itself.
 */

const INK = "#1C1A17";
const SOFT = "#6B635A";
const LINE = "#ECE5DA";
const COPPER = "#C9814F";
const heading = { fontFamily: "'Manrope', 'Inter', sans-serif" };

const POLL_MS = 10_000;
const FAST_POLL_MS = 3_000;
const FAST_FOR_MS = 60_000; // after a ping, look more often for its answer

const SOURCE_LABEL = {
  gps: "GPS",
  network: "Wi-Fi / network",
  device: "Phone",
  family: "Last shared with family",
  sos: "Last SOS",
  unknown: "Phone",
};

const readStoredToken = () => {
  try {
    return sessionStorage.getItem(RADAR_TOKEN_KEY) || "";
  } catch {
    return "";
  }
};

function ago(date) {
  if (!date) return "never";
  const s = Math.max(0, Math.round((Date.now() - new Date(date).getTime()) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(date).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

function BatteryIcon({ level, charging }) {
  if (charging) return <BatteryCharging size={18} />;
  if (level == null) return <BatteryMedium size={18} />;
  if (level <= 20) return <BatteryLow size={18} className="text-red-600" />;
  if (level >= 80) return <BatteryFull size={18} />;
  return <BatteryMedium size={18} />;
}

/** Google map with the last fix and the movement trail. Falls back to a link when the map cannot load. */
function RadarMap({ fix, trail }) {
  const elRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const lineRef = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const key = await getGoogleMapsApiKey();
        if (!key) throw new Error("no key");
        await loadGoogleMaps(key);
        if (cancelled || !elRef.current || !window.google?.maps) return;
        mapRef.current = new window.google.maps.Map(elRef.current, {
          center: { lat: 22.7196, lng: 75.8577 },
          zoom: 5,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          gestureHandling: "greedy",
        });
        setFailed(false);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Redraw when the data changes; the map is created once.
  useEffect(() => {
    const google = window.google;
    const map = mapRef.current;
    if (!google?.maps || !map) return;
    if (trail?.length > 1) {
      const path = trail.map((p) => ({ lat: p.lat, lng: p.lng }));
      if (!lineRef.current) {
        lineRef.current = new google.maps.Polyline({ map, strokeColor: COPPER, strokeOpacity: 0.85, strokeWeight: 4 });
      }
      lineRef.current.setPath(path);
    }
    if (fix) {
      const pos = { lat: fix.lat, lng: fix.lng };
      if (!markerRef.current) {
        markerRef.current = new google.maps.Marker({ map, position: pos, title: "Last known location" });
        map.setZoom(16);
      } else {
        markerRef.current.setPosition(pos);
      }
      map.panTo(pos);
    }
  });

  const mapsUrl = fix ? `https://maps.google.com/?q=${fix.lat},${fix.lng}` : "";

  if (failed) {
    return (
      <div className="flex h-56 flex-col items-center justify-center rounded-2xl bg-white p-4 text-center" style={{ border: `1px solid ${LINE}` }}>
        <MapPin size={22} style={{ color: SOFT }} />
        {fix ? (
          <a href={mapsUrl} target="_blank" rel="noreferrer" className="mt-2 text-[14px] font-bold underline">
            Open the location in Google Maps
          </a>
        ) : (
          <p className="mt-2 text-[13px]" style={{ color: SOFT }}>No location yet.</p>
        )}
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-2xl bg-[#EEE7DC]" style={{ border: `1px solid ${LINE}` }}>
      <div ref={elRef} className="h-72 w-full" />
      {!fix ? (
        <div className="absolute inset-0 flex items-center justify-center bg-[#EEE7DC]/90 p-6 text-center text-[13.5px]" style={{ color: SOFT }}>
          No location from your phone yet. Tap “Ping location now”.
        </div>
      ) : null}
      {fix ? (
        <a href={mapsUrl} target="_blank" rel="noreferrer" className="absolute bottom-2 right-2 rounded-xl bg-white px-3 py-1.5 text-[12px] font-semibold shadow">
          Open in Maps
        </a>
      ) : null}
    </div>
  );
}

export default function RadarPage() {
  const { token: shareToken } = useParams();
  const readOnly = Boolean(shareToken);
  const location = useLocation();
  const navigate = useNavigate();
  const [token] = useState(() => location.state?.token || readStoredToken());
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [ended, setEnded] = useState(false);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const [share, setShare] = useState(null);
  const [copied, setCopied] = useState(false);
  const fastUntil = useRef(0);

  const load = useCallback(async () => {
    try {
      const next = readOnly ? await publicApi.radarShared(shareToken) : await publicApi.radar(token);
      setData(next);
      setOffline(false);
    } catch (e) {
      if (e.status === 401) setEnded(true);
      else setOffline(true);
    }
  }, [readOnly, shareToken, token]);

  useEffect(() => {
    document.title = readOnly ? "Shuzox Radar · Shared" : "Shuzox Live Radar";
    if (!readOnly && !token) {
      setEnded(true);
      return undefined;
    }
    let timer;
    const tick = async () => {
      await load();
      timer = setTimeout(tick, Date.now() < fastUntil.current ? FAST_POLL_MS : POLL_MS);
    };
    tick();
    return () => clearTimeout(timer);
  }, [load, readOnly, token]);

  const act = async (name, fn) => {
    setBusy(name);
    setError("");
    setNote("");
    try {
      await fn();
    } catch (e) {
      if (e.status === 401) setEnded(true);
      else setError(e.message);
    } finally {
      setBusy("");
    }
  };

  const ping = () =>
    act("ping", async () => {
      const res = await publicApi.radarPing(token);
      fastUntil.current = Date.now() + FAST_FOR_MS;
      setNote(res.sent ? "Ping sent. If the phone is on and online, its location appears here in a few seconds." : "The phone has no app connection right now. Its last known location is shown.");
      load();
    });

  const toggleLost = () =>
    act("lost", async () => {
      const res = await publicApi.radarLost(token, !data?.lostMode);
      setData((d) => ({ ...d, ...res }));
    });

  const makeShare = () =>
    act("share", async () => {
      const res = await publicApi.radarShare(token);
      const url = `${window.location.origin}/radar/share/${res.token}`;
      setShare({ url, expiresAt: res.expiresAt });
      if (navigator.share) navigator.share({ title: "Live location of my stolen phone", url }).catch(() => {});
    });

  const copyShare = async () => {
    try {
      await navigator.clipboard.writeText(share.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* the link is on screen to copy by hand */
    }
  };

  const signOut = () => {
    try {
      sessionStorage.removeItem(RADAR_TOKEN_KEY);
    } catch {
      /* nothing stored */
    }
    navigate("/", { replace: true });
  };

  const device = data?.devices?.[0] || null;
  const fix = data?.lastKnown || null;

  return (
    <div className="min-h-screen w-full bg-[#F3EFE8]" style={{ fontFamily: "'Inter', system-ui, sans-serif", color: INK }}>
      <div className="mx-auto flex min-h-screen w-full max-w-[520px] flex-col bg-[#FBF8F3]">
        <header className="flex items-center justify-between px-5 pb-2 pt-5">
          <span className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl text-white" style={{ backgroundColor: INK }}>
              <Radar size={19} />
            </span>
            <span className="leading-tight">
              <span className="block text-[14px] font-extrabold tracking-[0.12em]" style={{ color: COPPER }}>SHUZOX</span>
              <span className="block text-[10.5px] font-medium" style={{ color: SOFT }}>{readOnly ? "Shared radar · read only" : "Live Radar"}</span>
            </span>
          </span>
          {!readOnly && !ended ? (
            <button type="button" onClick={signOut} className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[12px] font-semibold" style={{ border: `1px solid ${LINE}` }}>
              <LogOut size={14} /> Sign out
            </button>
          ) : null}
        </header>

        <main className="flex flex-1 flex-col px-5 pb-8">
          {ended ? (
            <div className="mt-10 flex flex-col items-center text-center">
              <ShieldAlert size={40} style={{ color: SOFT }} />
              <h1 className="mt-4 text-[21px] font-extrabold" style={heading}>
                {readOnly ? "This link has expired" : "Your radar session has ended"}
              </h1>
              <p className="mt-2 max-w-[330px] text-[14px]" style={{ color: SOFT }}>
                {readOnly ? "Ask the owner for a new link." : "Scan your QR again and tap “Owner login” to sign in."}
              </p>
              <Link to="/" className="mt-6 text-[14px] font-semibold underline">Go home</Link>
            </div>
          ) : !data ? (
            <div className="mt-4 space-y-3">
              <div className="h-[84px] animate-pulse rounded-[20px] bg-[#EEE7DC]" />
              <div className="h-72 animate-pulse rounded-2xl bg-[#EEE7DC]" />
            </div>
          ) : (
            <>
              <h1 className="mt-2 text-[22px] font-extrabold" style={heading}>
                {data.owner?.name ? `${data.owner.name}'s phone` : "Your phone"}
              </h1>

              {offline ? (
                <p className="mt-2 flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900">
                  <WifiOff size={15} /> Can't reach the server. Showing the last update.
                </p>
              ) : null}

              {data.lostMode ? (
                <p className="mt-3 flex items-center gap-2 rounded-xl bg-red-600 px-3 py-2.5 text-[13px] font-semibold text-white">
                  <ShieldAlert size={16} /> Lost Mode is on{data.lostSince ? ` since ${ago(data.lostSince)}` : ""}
                </p>
              ) : null}

              {/* Status */}
              <div className="mt-3 grid grid-cols-3 gap-2 rounded-[20px] bg-white p-3" style={{ border: `1px solid ${LINE}` }}>
                <div>
                  <p className="text-[11px] uppercase tracking-wide" style={{ color: SOFT }}>Status</p>
                  <p className={`mt-0.5 flex items-center gap-1.5 text-[14px] font-bold ${device?.online ? "text-green-700" : ""}`}>
                    <span className={`h-2 w-2 rounded-full ${device?.online ? "bg-green-600" : "bg-gray-400"}`} />
                    {device ? (device.online ? "Online" : "Offline") : "No app"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wide" style={{ color: SOFT }}>Battery</p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-[14px] font-bold">
                    <BatteryIcon level={device?.battery} charging={device?.charging} />
                    {device?.battery != null ? `${Math.round(device.battery)}%` : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wide" style={{ color: SOFT }}>Last sync</p>
                  <p className="mt-0.5 text-[14px] font-bold">{ago(device?.lastSyncAt)}</p>
                </div>
              </div>

              <div className="mt-3">
                <RadarMap fix={fix} trail={data.trail} />
              </div>
              {fix ? (
                <p className="mt-2 flex items-start gap-1.5 text-[12px]" style={{ color: SOFT }}>
                  <MapPin size={13} className="mt-0.5 shrink-0" />
                  {SOURCE_LABEL[fix.source] || "Phone"} · {ago(fix.at)}
                  {fix.accuracyM ? ` · about ${Math.round(fix.accuracyM)} m` : ""}
                </p>
              ) : null}
              {device ? (
                <p className="mt-1 flex items-center gap-1.5 text-[12px]" style={{ color: SOFT }}>
                  <Smartphone size={13} /> {device.model}
                  {device.network ? ` · ${device.network}` : ""}
                </p>
              ) : null}

              {/* Actions */}
              {!readOnly ? (
                <div className="mt-5 space-y-2.5">
                  <button
                    type="button"
                    onClick={ping}
                    disabled={Boolean(busy)}
                    className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl text-[15.5px] font-bold text-white disabled:opacity-50"
                    style={{ backgroundColor: INK }}
                  >
                    {busy === "ping" ? <Loader2 size={18} className="animate-spin" /> : <RefreshCw size={18} />} Ping location now
                  </button>
                  <button
                    type="button"
                    onClick={toggleLost}
                    disabled={Boolean(busy)}
                    className={`flex h-13 w-full items-center justify-center gap-2 rounded-2xl text-[15.5px] font-bold disabled:opacity-50 ${data.lostMode ? "bg-white" : "bg-red-600 text-white"}`}
                    style={data.lostMode ? { border: `1.5px solid ${LINE}` } : undefined}
                  >
                    {busy === "lost" ? <Loader2 size={18} className="animate-spin" /> : data.lostMode ? <ShieldCheck size={18} /> : <ShieldAlert size={18} />}
                    {data.lostMode ? "Turn off Lost Mode" : "Activate Lost Mode"}
                  </button>
                  <button
                    type="button"
                    onClick={makeShare}
                    disabled={Boolean(busy)}
                    className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl text-[15.5px] font-bold text-white disabled:opacity-50"
                    style={{ backgroundColor: COPPER }}
                  >
                    {busy === "share" ? <Loader2 size={18} className="animate-spin" /> : <Share2 size={18} />} Share link with police
                  </button>

                  {note ? <p className="rounded-xl bg-green-50 px-3 py-2 text-[12.5px] text-green-900">{note}</p> : null}
                  {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-[12.5px] text-red-800">{error}</p> : null}

                  {share ? (
                    <div className="rounded-2xl bg-white p-3" style={{ border: `1px solid ${LINE}` }}>
                      <p className="text-[12px]" style={{ color: SOFT }}>
                        Read-only link, works until {new Date(share.expiresAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}.
                      </p>
                      <div className="mt-2 flex items-center gap-2">
                        <input readOnly value={share.url} className="h-10 min-w-0 flex-1 rounded-xl bg-[#FBF8F3] px-3 text-[12px]" style={{ border: `1px solid ${LINE}` }} onFocus={(e) => e.target.select()} />
                        <button type="button" onClick={copyShare} className="flex h-10 items-center gap-1 rounded-xl px-3 text-[12.5px] font-semibold text-white" style={{ backgroundColor: INK }}>
                          {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? "Copied" : "Copy"}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Where their QR was scanned */}
              {!readOnly && data.scans?.length ? (
                <>
                  <h2 className="mt-6 text-[16px] font-extrabold" style={heading}>Recent scans of your QR</h2>
                  <ul className="mt-2 divide-y rounded-2xl bg-white" style={{ border: `1px solid ${LINE}`, borderColor: LINE }}>
                    {data.scans.map((s, i) => (
                      <li key={i} className="flex items-start justify-between gap-3 px-4 py-2.5 text-[13px]">
                        <span>
                          <span className="block font-semibold">{ago(s.at)}</span>
                          <span className="block text-[12px]" style={{ color: SOFT }}>{s.device || "Unknown device"}</span>
                        </span>
                        {s.location ? (
                          <a href={`https://maps.google.com/?q=${s.location.lat},${s.location.lng}`} target="_blank" rel="noreferrer" className="shrink-0 text-[12px] font-semibold underline">
                            Map
                          </a>
                        ) : (
                          <span className="shrink-0 text-[12px]" style={{ color: SOFT }}>No location</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}

              <p className="mt-6 text-[11.5px] leading-relaxed" style={{ color: SOFT }}>
                If the phone is switched off or has no internet, updates pause and you see its last known location. They resume on their own
                when it reconnects.
              </p>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
