import React, { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  AlertTriangle,
  Bell,
  HeartPulse,
  CirclePause,
  Download,
  ExternalLink,
  MessageCircle,
  Pencil,
  Play,
  RefreshCw,
  ScanLine,
  Smartphone,
  Trash2,
  IdCard,
  MessageSquare,
  Siren,
} from "lucide-react";
import { securityApi, errorMessage } from "../services/api";
import { useSecurity } from "../context/SecurityContext";
import StickerDownloads from "../components/StickerDownloads";
import PhotoPicker from "../components/PhotoPicker";
import { AlertRow } from "../components/AlertRow";
import { assetSubtitle } from "./Assets";
import {
  Button,
  Card,
  ConfirmSheet,
  ErrorState,
  Field,
  inputClass,
  QrImage,
  QrUnderReview,
  Section,
  SecurityShell,
  Sheet,
  Skeleton,
  StatusPill,
  T,
  TextInput,
  Toggle,
  TopBar,
  TYPE_META,
  TypeIcon,
  tagUnderReview,
  timeAgo,
} from "../components/ui";

// The map only loads when the edit sheet opens.
const SiteLocationPicker = lazy(() => import("@/modules/construction/shared/SiteLocationPicker"));

const PREFS = [
  { key: "push", label: "App notification", sub: "Instant, free", icon: Bell },
  { key: "whatsapp", label: "WhatsApp", sub: "For important & urgent alerts", icon: MessageCircle },
  { key: "sms", label: "SMS", sub: "For urgent alerts only", icon: MessageSquare },
];

export default function AssetDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { refresh: refreshOverview } = useSecurity();
  const [asset, setAsset] = useState(null);
  const [error, setError] = useState("");
  const [sheet, setSheet] = useState(""); // download | edit | rotate | archive
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState({ label: "", photoUrl: "", plateNo: "", contact: {}, medical: {}, trustedPhone: "", location: null });
  const [lostForm, setLostForm] = useState({ message: "", reward: "" });

  const load = useCallback(async () => {
    try {
      setError("");
      setAsset(await securityApi.getAsset(id));
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const paused = asset?.tag?.status === "paused";
  const inReview = tagUnderReview(asset?.tag);

  const togglePause = async () => {
    setBusy(true);
    try {
      const tag = await securityApi.setTagStatus(id, paused ? "active" : "paused");
      setAsset((a) => ({ ...a, tag: { ...a.tag, ...tag } }));
      toast.success(paused ? "QR is active again" : "QR paused — scans will show it's not in use");
      refreshOverview();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const rotate = async () => {
    setBusy(true);
    try {
      const tag = await securityApi.rotateTag(id);
      setAsset((a) => ({ ...a, tag: { ...a.tag, ...tag } }));
      if (!tagUnderReview(tag)) setSheet("download");
      toast.success("New QR issued. The old sticker no longer works — print the new one.");
      refreshOverview();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const archive = async () => {
    setBusy(true);
    try {
      await securityApi.archiveAsset(id);
      toast.success(`${asset.label} removed and its QR switched off`);
      refreshOverview();
      navigate("/security/tags", { replace: true });
    } catch (e) {
      toast.error(errorMessage(e));
      setBusy(false);
    }
  };

  const savePref = async (key, value) => {
    const prev = asset.alertPrefs;
    setAsset((a) => ({ ...a, alertPrefs: { ...a.alertPrefs, [key]: value } }));
    try {
      await securityApi.updateAsset(id, { alertPrefs: { [key]: value } });
    } catch (e) {
      setAsset((a) => ({ ...a, alertPrefs: prev }));
      toast.error(errorMessage(e));
    }
  };

  const saveEdit = async () => {
    if (!edit.label.trim()) return toast.error("The name can't be empty");
    const c = edit.contact;
    if (c.phone && !/^[6-9]\d{9}$/.test(c.phone)) return toast.error("Enter a valid 10-digit mobile number");
    const self = asset.type === "self";
    if (self && edit.trustedPhone && !/^[6-9]\d{9}$/.test(edit.trustedPhone)) return toast.error("Enter your trusted person's 10-digit mobile number");
    if (self && edit.trustedPhone && edit.trustedPhone === c.phone) return toast.error("Enter a different number from yours for the trusted person");
    setBusy(true);
    try {
      const body = { label: edit.label.trim(), photoUrl: edit.photoUrl, contact: {} };
      ["name", "phone", "address", "fatherName", "motherName"].forEach((k) => {
        if (c[k] !== undefined) body.contact[k] = String(c[k]).trim();
      });
      if (["person", "self"].includes(asset.type)) body.medical = edit.medical;
      if (self && edit.trustedPhone) body.trustedPhone = edit.trustedPhone;
      if (asset.type !== "vehicle" && edit.location) body.location = edit.location;
      if (asset.type === "vehicle" && edit.plateNo.trim()) body.vehicle = { plateNo: edit.plateNo.replace(/[\s-]/g, "").toUpperCase() };
      const updated = await securityApi.updateAsset(id, body);
      setAsset((a) => ({ ...a, ...updated, tag: a.tag }));
      setSheet("");
      toast.success("Saved");
      refreshOverview();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (error) {
    return (
      <SecurityShell>
        <TopBar title="Tag" backTo="/security/tags" />
        <div className="p-4">
          <ErrorState message={error} onRetry={load} />
        </div>
      </SecurityShell>
    );
  }

  if (!asset) {
    return (
      <SecurityShell>
        <TopBar title="Loading…" backTo="/security/tags" />
        <div className="space-y-3 p-4">
          <Skeleton className="mx-auto h-[300px] w-full rounded-[26px]" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      </SecurityShell>
    );
  }

  const isSelf = asset.type === "self";
  // A printed QR stays linked: details can be edited, but it can't be replaced or removed.
  const fromBatch = Boolean(asset.tag?.fromBatch);
  const openEdit = () => {
    const c = asset.contact || {};
    setEdit({
      label: asset.label,
      photoUrl: asset.photoUrl || "",
      plateNo: asset.vehicle?.plateNo || "",
      contact: { name: c.name || "", phone: c.phone || "", address: c.address || "", fatherName: c.fatherName || "", motherName: c.motherName || "" },
      medical: { bloodGroup: "", allergies: "", conditions: "", medications: "", ...(asset.medical || {}) },
      trustedPhone: asset.trustedPhone || "",
      location: asset.location || null,
    });
    setSheet("edit");
  };
  const setMedical = (key) => (e) => setEdit((x) => ({ ...x, medical: { ...x.medical, [key]: e.target.value } }));
  const lostOn = Boolean(asset.lost?.on);
  const saveLost = async (on) => {
    setBusy(true);
    try {
      const updated = await securityApi.setLost(id, on ? { on: true, message: lostForm.message.trim(), reward: lostForm.reward.trim() } : { on: false });
      setAsset((a) => ({ ...a, ...updated, tag: a.tag }));
      setSheet("");
      toast.success(on ? "Marked as lost — anyone who scans sees your message" : "Lost mode is off");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const medicalRows = [
    ["Blood group", asset.medical?.bloodGroup],
    ["Allergies", asset.medical?.allergies],
    ["Conditions", asset.medical?.conditions],
    ["Medicines", asset.medical?.medications],
  ].filter(([, v]) => v);
  const setContact = (key) => (e) =>
    setEdit((x) => ({ ...x, contact: { ...x.contact, [key]: key === "phone" ? e.target.value.replace(/\D/g, "").slice(0, 10) : e.target.value } }));
  const shown = [
    ["Owner", asset.type !== "person" ? asset.contact?.name : ""],
    ["Father", asset.contact?.fatherName],
    ["Mother", asset.contact?.motherName],
    ["Mobile", asset.contact?.phone],
    ["Address", asset.type !== "vehicle" ? asset.contact?.address : ""],
  ].filter(([, v]) => v);

  return (
    <SecurityShell>
      <TopBar
        title={asset.label}
        subtitle={`${TYPE_META[asset.type]?.label || ""} · ${asset.assetNo}`}
        backTo={isSelf ? "/security" : "/security/tags"}
        right={
          <button
            type="button"
            aria-label="Edit"
            onClick={openEdit}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white"
            style={{ border: `1px solid ${T.line}` }}
          >
            <Pencil size={16} />
          </button>
        }
      />

      {/* QR card */}
      <div className="px-4 pt-4">
        {inReview ? (
          <Card className="flex flex-col items-center p-5">
            <QrUnderReview tag={asset.tag} size={240} />
          </Card>
        ) : (
        <Card className="flex flex-col items-center p-5">
          <div className="relative">
            <QrImage svg={asset.tag?.qrSvg} size={220} dim={paused} />
            {paused ? (
              <span className="absolute inset-0 flex items-center justify-center">
                <span className="rounded-full px-3 py-1.5 text-[12px] font-bold text-white shadow" style={{ backgroundColor: T.ink }}>
                  Paused
                </span>
              </span>
            ) : null}
          </div>
          <p className="mt-3 font-mono text-[15px] font-semibold tracking-[0.2em]">{asset.tag?.displayCode}</p>
          <div className="mt-2">
            {paused ? <StatusPill tone="warn">Paused — scanners see "not in use"</StatusPill> : <StatusPill tone="good">Active — anyone can alert you</StatusPill>}
          </div>

          <div className="mt-4 grid w-full grid-cols-3 gap-2 text-center">
            {[
              { k: "Scans", v: asset.tag?.scanCount || 0 },
              { k: "Last 7 days", v: asset.stats?.scansLast7d || 0 },
              { k: "Alerts", v: asset.tag?.alertCount || 0 },
            ].map((s) => (
              <div key={s.k} className="rounded-2xl py-2.5" style={{ backgroundColor: "#F7F3EC" }}>
                <p className="text-[18px] font-extrabold" style={{ fontFamily: T.heading }}>{s.v}</p>
                <p className="text-[11px]" style={{ color: T.inkSoft }}>{s.k}</p>
              </div>
            ))}
          </div>
          {asset.tag?.lastScannedAt ? (
            <p className="mt-2 flex items-center gap-1 text-[11.5px]" style={{ color: T.inkSoft }}>
              <ScanLine size={12} /> Last scanned {timeAgo(asset.tag.lastScannedAt)}
            </p>
          ) : null}

          <div className="mt-4 grid w-full grid-cols-2 gap-2">
            <Button icon={Download} onClick={() => setSheet("download")}>
              Sticker
            </Button>
            <Button variant="outline" icon={paused ? Play : CirclePause} loading={busy && !sheet} onClick={togglePause}>
              {paused ? "Resume" : "Pause"}
            </Button>
          </div>
          <a
            href={asset.tag?.url}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-semibold"
            style={{ color: T.goldDeep }}
          >
            <ExternalLink size={13} /> See what people see when they scan
          </a>
        </Card>
        )}
      </div>

      {/* Details */}
      <Section title="Details" className="mt-5">
        <Card className="flex items-center gap-3 p-4">
          <TypeIcon asset={asset} size={52} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-bold">{asset.label}</p>
            <p className="truncate text-[12.5px]" style={{ color: T.inkSoft }}>{assetSubtitle(asset)}</p>
            {asset.person?.notes ? <p className="mt-1 text-[12.5px]">📝 {asset.person.notes}</p> : null}
          </div>
        </Card>
        <Card className="mt-2 p-4">
          <div className="flex items-center justify-between">
            <p className="text-[13px] font-bold">Shown when someone scans</p>
            <button type="button" onClick={openEdit} className="text-[12.5px] font-semibold" style={{ color: T.goldDeep }}>
              Edit
            </button>
          </div>
          {shown.length ? (
            <dl className="mt-2 space-y-1.5">
              {shown.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 text-[13px]">
                  <dt style={{ color: T.inkSoft }}>{k}</dt>
                  <dd className="text-right font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-1 text-[12.5px]" style={{ color: T.inkSoft }}>
              No contact details yet. Add a mobile number so people who scan can call you.
            </p>
          )}
        </Card>
      </Section>

      {/* Lost mode */}
      {asset.type !== "self" ? (
        <Section title="Lost mode" className="mt-5">
          <Card className="p-4" style={lostOn ? { borderColor: "#FCA5A5", backgroundColor: "#FEF2F2" } : undefined}>
            <div className="flex items-start gap-3">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${lostOn ? "bg-red-600 text-white" : "bg-red-50 text-red-700"}`}>
                <AlertTriangle size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[14.5px] font-bold">{lostOn ? "Marked as lost" : "Lost it?"}</p>
                <p className="text-[12.5px] leading-snug" style={{ color: T.inkSoft }}>
                  {lostOn
                    ? asset.lost.message || "Anyone who scans sees a big LOST notice and can call you."
                    : "Turn on lost mode. Whoever scans it sees a big LOST notice, your message and any reward."}
                </p>
                {lostOn && asset.lost.reward ? <p className="mt-1 text-[12.5px] font-semibold text-red-700">Reward: {asset.lost.reward}</p> : null}
              </div>
            </div>
            <div className="mt-3">
              {lostOn ? (
                <Button variant="outline" className="w-full" loading={busy && sheet === ""} onClick={() => saveLost(false)}>
                  Found it — turn off lost mode
                </Button>
              ) : (
                <Button
                  className="w-full"
                  onClick={() => {
                    setLostForm({ message: "", reward: "" });
                    setSheet("lost");
                  }}
                >
                  Mark as lost
                </Button>
              )}
            </div>
          </Card>
        </Section>
      ) : null}

      {/* Medical info: shown only after someone presses the emergency button */}
      {["person", "self"].includes(asset.type) ? (
        <Section title="Emergency medical info" className="mt-5">
          <Card className="p-4">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-[13px] font-bold">
                <HeartPulse size={15} className="text-red-600" /> Shown only in an emergency
              </p>
              <button type="button" onClick={openEdit} className="text-[12.5px] font-semibold" style={{ color: T.goldDeep }}>
                Edit
              </button>
            </div>
            {medicalRows.length ? (
              <dl className="mt-2 space-y-1.5">
                {medicalRows.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 text-[13px]">
                    <dt style={{ color: T.inkSoft }}>{k}</dt>
                    <dd className="text-right font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-1 text-[12.5px]" style={{ color: T.inkSoft }}>
                Add blood group, allergies or medicines. A person who finds {isSelf ? "you" : asset.label} sees them only after pressing the emergency button.
              </p>
            )}
          </Card>
        </Section>
      ) : null}

      {/* Alert preferences */}
      <Section title="How you get alerts" className="mt-5">
        <Card className="divide-y" style={{ borderColor: T.line }}>
          {PREFS.map((p) => (
            <div key={p.key} className="flex items-center gap-3 p-3.5" style={{ borderColor: T.line }}>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: "#F3EFE8", color: T.goldDeep }}>
                <p.icon size={17} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-semibold">{p.label}</span>
                <span className="block text-[12px]" style={{ color: T.inkSoft }}>{p.sub}</span>
              </span>
              <Toggle label={p.label} checked={asset.alertPrefs?.[p.key] !== false} onChange={(v) => savePref(p.key, v)} />
            </div>
          ))}
          {asset.type === "vehicle" ? (
            <div className="flex items-center gap-3 p-3.5" style={{ borderColor: T.line }}>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: "#EDE6F6", color: "#5B3E96" }}>
                <IdCard size={17} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-semibold">Also alert my driver</span>
                <span className="block text-[12px]" style={{ color: T.inkSoft }}>If a driver is on duty with this vehicle</span>
              </span>
              <Toggle label="Also alert my driver" checked={asset.alertPrefs?.notifyOnDutyDriver !== false} onChange={(v) => savePref("notifyOnDutyDriver", v)} />
            </div>
          ) : null}
        </Card>
        <p className="mt-2 flex items-center gap-1.5 text-[11.5px]" style={{ color: T.inkSoft }}>
          <Smartphone size={12} /> Allow notifications for this app so alerts reach you instantly.
        </p>
      </Section>

      {/* History */}
      <Section title="Alert history" className="mt-5">
        {asset.recentAlerts?.length ? (
          <div className="space-y-2">
            {asset.recentAlerts.map((a) => (
              <AlertRow key={a.id} alert={{ ...a, assetLabel: asset.label, assetType: asset.type }} onClick={() => navigate(`/security/alerts?focus=${a.id}`)} />
            ))}
          </div>
        ) : (
          <p className="rounded-[18px] bg-white p-4 text-center text-[13px]" style={{ border: `1px dashed ${T.line}`, color: T.inkSoft }}>
            No alerts yet. When someone scans this QR and sends an alert, it shows up here.
          </p>
        )}
      </Section>

      {/* Danger zone — not for printed QRs, which stay linked for good */}
      {fromBatch ? null : (
      <Section title="Lost or copied sticker?" className="mt-5">
        <Card className="divide-y" style={{ borderColor: T.line }}>
          <button type="button" onClick={() => setSheet("rotate")} className="flex w-full items-center gap-3 p-3.5 text-left">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <RefreshCw size={17} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold">Replace QR</span>
              <span className="block text-[12px]" style={{ color: T.inkSoft }}>The old sticker stops working immediately</span>
            </span>
          </button>
          {!isSelf ? (
            <button type="button" onClick={() => setSheet("archive")} className="flex w-full items-center gap-3 p-3.5 text-left" style={{ borderColor: T.line }}>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-red-700">
                <Trash2 size={17} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-semibold text-red-700">Remove</span>
                <span className="block text-[12px]" style={{ color: T.inkSoft }}>Sold the car, item gone? Switch its QR off for good</span>
              </span>
            </button>
          ) : null}
        </Card>
      </Section>
      )}

      {/* Sheets */}
      <Sheet open={sheet === "download"} onClose={() => setSheet("")} title="Download & print">
        <p className="mb-3 text-[13px]" style={{ color: T.inkSoft }}>
          Print at 100% scale. Waterproof sticker paper or lamination makes it last much longer.
        </p>
        <StickerDownloads asset={asset} onDownloaded={() => setSheet("")} />
      </Sheet>

      <Sheet
        open={sheet === "edit"}
        onClose={() => setSheet("")}
        title="Edit"
        footer={
          <Button className="w-full" loading={busy} onClick={saveEdit}>
            Save
          </Button>
        }
      >
        <div className="space-y-4">
          <Field label="Name shown when scanned">
            <TextInput value={edit.label} maxLength={40} onChange={(e) => setEdit((x) => ({ ...x, label: e.target.value }))} />
          </Field>
          {asset.type === "vehicle" ? (
            <Field label="Vehicle number">
              <TextInput
                value={edit.plateNo}
                maxLength={16}
                className="font-mono tracking-wider"
                onChange={(e) => setEdit((x) => ({ ...x, plateNo: e.target.value.toUpperCase() }))}
              />
            </Field>
          ) : null}
          {asset.type === "person" ? (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Father's name">
                <TextInput value={edit.contact.fatherName || ""} maxLength={60} onChange={setContact("fatherName")} />
              </Field>
              <Field label="Mother's name">
                <TextInput value={edit.contact.motherName || ""} maxLength={60} onChange={setContact("motherName")} />
              </Field>
            </div>
          ) : (
            <Field label={isSelf ? "Your name" : "Owner's name"}>
              <TextInput value={edit.contact.name || ""} maxLength={60} onChange={setContact("name")} />
            </Field>
          )}
          <Field label="Mobile number for the Call button">
            <TextInput value={edit.contact.phone || ""} inputMode="numeric" maxLength={10} onChange={setContact("phone")} />
          </Field>
          {asset.type !== "vehicle" ? (
            <Field label="Address" as="div">
              <p className="mb-2 text-[12px] leading-snug" style={{ color: T.inkSoft }}>
                Search or drag the pin to the exact place, then add the house no. below.
              </p>
              <Suspense fallback={<div className="h-64 w-full animate-pulse rounded-2xl bg-gray-100" />}>
                <SiteLocationPicker
                  value={{ address: edit.contact.address || "", lat: edit.location?.lat ?? null, lng: edit.location?.lng ?? null }}
                  onPick={({ address, lat, lng }) =>
                    setEdit((x) => ({ ...x, location: { lat, lng }, contact: { ...x.contact, address: address || x.contact.address } }))
                  }
                />
              </Suspense>
              <TextInput className="mt-2" value={edit.contact.address || ""} maxLength={300} placeholder="House no., street, area, city" onChange={setContact("address")} />
            </Field>
          ) : null}
          {isSelf ? (
            <Field label="Emergency number (trusted person)">
              <p className="mb-1.5 flex items-start gap-1.5 text-[12px] leading-snug" style={{ color: T.inkSoft }}>
                <Siren size={13} className="mt-0.5 shrink-0 text-red-600" /> Your SOS alert goes to this number by SMS, with your live location. Use a parent, spouse or friend.
              </p>
              <TextInput
                value={edit.trustedPhone}
                inputMode="numeric"
                maxLength={10}
                placeholder="10-digit mobile number"
                onChange={(e) => setEdit((x) => ({ ...x, trustedPhone: e.target.value.replace(/\D/g, "").slice(0, 10) }))}
              />
            </Field>
          ) : null}
          {["person", "self"].includes(asset.type) ? (
            <div className="space-y-3 rounded-[18px] p-3.5" style={{ backgroundColor: "#FEF2F2" }}>
              <p className="flex items-center gap-1.5 text-[13px] font-bold text-red-800">
                <HeartPulse size={14} /> Emergency medical info (optional)
              </p>
              <Field label="Blood group" as="div">
                <select className={`${inputClass} w-full`} value={edit.medical.bloodGroup || ""} onChange={setMedical("bloodGroup")}>
                  <option value="">Not set</option>
                  {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Allergies">
                <TextInput value={edit.medical.allergies || ""} maxLength={200} placeholder="e.g. Peanuts, penicillin" onChange={setMedical("allergies")} />
              </Field>
              <Field label="Medical conditions">
                <TextInput value={edit.medical.conditions || ""} maxLength={200} placeholder="e.g. Asthma, epilepsy" onChange={setMedical("conditions")} />
              </Field>
              <Field label="Medicines">
                <TextInput value={edit.medical.medications || ""} maxLength={200} placeholder="e.g. Inhaler in bag" onChange={setMedical("medications")} />
              </Field>
            </div>
          ) : null}
          <Field label="Photo" optional as="div">
            <PhotoPicker value={edit.photoUrl} onChange={(url) => setEdit((x) => ({ ...x, photoUrl: url }))} />
          </Field>
        </div>
      </Sheet>

      <Sheet
        open={sheet === "lost"}
        onClose={() => setSheet("")}
        title={`Mark ${asset.label} as lost`}
        footer={
          <Button className="w-full" loading={busy} onClick={() => saveLost(true)}>
            Turn on lost mode
          </Button>
        }
      >
        <div className="space-y-4">
          <p className="text-[13px]" style={{ color: T.inkSoft }}>
            Anyone who scans the QR sees a big LOST notice with this message, and can call you. You get a priority alert with their location.
          </p>
          <Field label="Message for the finder" optional>
            <TextInput
              value={lostForm.message}
              maxLength={200}
              placeholder="e.g. Please call me, I lost it near the metro station"
              onChange={(e) => setLostForm((x) => ({ ...x, message: e.target.value }))}
            />
          </Field>
          <Field label="Reward" optional>
            <TextInput value={lostForm.reward} maxLength={80} placeholder="e.g. ₹500" onChange={(e) => setLostForm((x) => ({ ...x, reward: e.target.value }))} />
          </Field>
        </div>
      </Sheet>

      <ConfirmSheet
        open={sheet === "rotate"}
        onClose={() => setSheet("")}
        title="Replace this QR?"
        text="A new code is issued straight away. Anyone scanning the old sticker will see that it's no longer active. You'll need to print and attach the new one."
        confirmLabel="Replace QR"
        loading={busy}
        onConfirm={rotate}
      />
      <ConfirmSheet
        open={sheet === "archive"}
        onClose={() => setSheet("")}
        title={`Remove ${asset.label}?`}
        text="Its QR stops working for good and it's removed from your list. Past alerts stay in your history."
        confirmLabel="Remove"
        tone="danger"
        loading={busy}
        onConfirm={archive}
      />
    </SecurityShell>
  );
}
