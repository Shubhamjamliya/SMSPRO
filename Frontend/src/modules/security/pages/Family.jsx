import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { BookOpen, Briefcase, Check, ChevronRight, Eye, GraduationCap, Hash, MapPin, Power, QrCode, ScanLine, Send, UserPlus, Users } from "lucide-react";
import { securityApi, errorMessage } from "../services/api";
import { useSecurity } from "../context/SecurityContext";
import { useFamilySharing } from "../hooks/useFamilySharing";
import BottomNav from "../components/BottomNav";
import QrScanner, { codeFromQrText } from "../components/QrScanner";
import { DriverAvatar } from "../components/DriverBits";
import {
  Button,
  Card,
  ChoiceChips,
  ConfirmSheet,
  Empty,
  ErrorState,
  Field,
  ListSkeleton,
  SecurityShell,
  Sheet,
  StatusPill,
  T,
  TextInput,
  Toggle,
  TopBar,
  timeAgo,
} from "../components/ui";

export const RELATIONS = [
  { value: "spouse", label: "Spouse" },
  { value: "son", label: "Son" },
  { value: "daughter", label: "Daughter" },
  { value: "father", label: "Father" },
  { value: "mother", label: "Mother" },
  { value: "brother", label: "Brother" },
  { value: "sister", label: "Sister" },
  { value: "grandparent", label: "Grandparent" },
  { value: "relative", label: "Relative" },
  { value: "friend", label: "Friend" },
  { value: "other", label: "Other" },
];

const SCHOOL_ROLES = [
  { value: "student", label: "Student", icon: GraduationCap, text: "A student of your school" },
  { value: "teacher", label: "Teacher", icon: BookOpen, text: "A teacher of your school" },
];

const OFFICE_ROLES = [
  { value: "employee", label: "Employee" },
  { value: "manager", label: "Manager" },
  { value: "colleague", label: "Colleague" },
  { value: "boss", label: "Boss" },
  { value: "other", label: "Other" },
];

/** What changes between the three groups; the flow itself is identical. */
export const GROUP_UI = {
  family: { title: "Family", subtitle: "See where your family is", noun: "family member", roles: RELATIONS, roleLabel: "Relation", icon: Users, qrOwner: "family member's" },
  school: { title: "School", subtitle: "Students and teachers", noun: "person", roles: SCHOOL_ROLES, roleLabel: "Role", icon: GraduationCap, qrOwner: "student's or teacher's" },
  office: { title: "Office", subtitle: "Your team and colleagues", noun: "team member", roles: OFFICE_ROLES, roleLabel: "Role", icon: Briefcase, qrOwner: "colleague's" },
};

const ALL_ROLES = [...RELATIONS, ...SCHOOL_ROLES, ...OFFICE_ROLES];
export const relationLabel = (value) => ALL_ROLES.find((r) => r.value === value)?.label || "Member";

const CONSENT_POINTS = [
  { icon: MapPin, text: "Your live location is shared with this person while the app is open." },
  { icon: Eye, text: "You can see who can view your location, right here, at any time." },
  { icon: Power, text: "You can pause sharing or leave whenever you want." },
];

/** "7k2m9xpaq3td" -> "7K2M-9XPA-Q3TD" while typing. */
const formatCodeInput = (raw) =>
  String(raw || "")
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .slice(0, 12)
    .replace(/(.{4})(?=.)/g, "$1-");

export default function Family({ group = "family" }) {
  const ui = GROUP_UI[group];
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { familyTick } = useSecurity();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  // add flow
  const [code, setCode] = useState("");
  const [scanning, setScanning] = useState(false);
  const [checking, setChecking] = useState(false);
  const [found, setFound] = useState(null);
  const [name, setName] = useState("");
  const [relation, setRelation] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  // answering a request / leaving
  const [accepting, setAccepting] = useState(null);
  const [agreed, setAgreed] = useState(false);
  const [leaving, setLeaving] = useState(null);
  const [busy, setBusy] = useState(false);

  const addOpen = params.get("add") === "1";

  const load = useCallback(async () => {
    try {
      setError("");
      setData(await securityApi.listFamily(group));
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [group]);

  useEffect(() => {
    load();
  }, [load, familyTick]);

  const members = data?.members || [];
  const requests = data?.requests || [];
  const trackedBy = data?.trackedBy || [];

  // Report my location while someone I accepted can see it.
  useFamilySharing(trackedBy.some((t) => t.sharing));

  const resetAdd = () => {
    setCode("");
    setScanning(false);
    setFound(null);
    setName("");
    setNote("");
  };

  const closeAdd = () => {
    setParams({}, { replace: true });
    resetAdd();
    setRelation("");
  };

  // School asks Student / Teacher first, then the same scan flow as family.
  const pickingRole = group === "school" && !relation && !found;

  const lookup = useCallback(async (value) => {
    const raw = codeFromQrText(value);
    if (!raw) {
      toast.error("The QR number has 12 letters and numbers, like 7K2M-9XPA-Q3TD.");
      return;
    }
    setChecking(true);
    try {
      const result = await securityApi.lookupFamilyMember(raw, group);
      setFound(result);
      setName(result.name === "QR Security user" ? "" : result.name);
      setCode(formatCodeInput(raw));
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setChecking(false);
    }
  }, [group]);

  const onScanned = useCallback(
    (scanned) => {
      setScanning(false);
      lookup(scanned);
    },
    [lookup],
  );

  const sendRequest = async () => {
    if (name.trim().length < 2) return toast.error("Enter their name");
    if (!relation) return toast.error(`Choose their ${ui.roleLabel.toLowerCase()}`);
    setSaving(true);
    try {
      await securityApi.requestFamilyMember({ code: found.code, group, name: name.trim(), relation, privateNote: note.trim() });
      toast.success(`Request sent to ${name.trim()}. They'll be added once they accept.`);
      closeAdd();
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const accept = async () => {
    setBusy(true);
    try {
      await securityApi.acceptFamilyRequest(accepting.id, data.consentVersion);
      toast.success(`You're now connected with ${accepting.headName}`);
      setAccepting(null);
      setAgreed(false);
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const leave = async () => {
    setBusy(true);
    try {
      await securityApi.leaveFamily(leaving.id);
      toast.success(leaving.status === "invited" ? "Request declined" : "Location sharing stopped");
      setLeaving(null);
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const toggleSharing = async (link, on) => {
    setData((d) => ({ ...d, trackedBy: d.trackedBy.map((t) => (t.id === link.id ? { ...t, sharing: on } : t)) }));
    try {
      await securityApi.setFamilySharing(link.id, on);
    } catch (e) {
      toast.error(errorMessage(e));
      load();
    }
  };

  return (
    <SecurityShell nav={<BottomNav />}>
      <TopBar
        title={ui.title}
        subtitle={ui.subtitle}
        backTo="/security"
        right={
          <button type="button" onClick={() => setParams({ add: "1" })} className="flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold text-white" style={{ backgroundColor: T.ink }}>
            <UserPlus size={16} /> Add
          </button>
        }
      />

      <div className="space-y-2.5 px-4 pt-4">
        {error ? (
          <ErrorState message={error} onRetry={load} />
        ) : !data ? (
          <ListSkeleton rows={2} />
        ) : (
          <>
            {group === "family" ? (
              <Card onClick={() => navigate("/security/tags/new?type=person")} className="flex items-center gap-3 p-4" style={{ backgroundColor: "#FBEADF", borderColor: "#F3D3BC" }}>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white" style={{ color: "#9A4A16" }}>
                  <QrCode size={22} />
                </span>
                <span className="min-w-0 flex-1 text-left">
                  <span className="block text-[14.5px] font-bold" style={{ color: "#6B3410" }}>Child without a phone?</span>
                  <span className="block text-[12.5px] leading-snug" style={{ color: "#6B3410", opacity: 0.85 }}>
                    Link a Shuzox QR to their bag or ID card. Whoever finds them sees the parents' names and can call you.
                  </span>
                </span>
                <ChevronRight size={18} style={{ color: "#9A4A16" }} />
              </Card>
            ) : null}
            {requests.map((r) => (
              <Card key={r.id} className="p-4" style={{ borderColor: T.gold }}>
                <p className="text-[12px] font-bold uppercase tracking-wider" style={{ color: T.goldDeep }}>{ui.title} request</p>
                <p className="mt-1 text-[15px] font-bold">{r.headName} wants to add you as {relationLabel(r.relation).toLowerCase()}</p>
                <p className="mt-1 text-[12.5px]" style={{ color: T.inkSoft }}>If you accept, they can see your live location.</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button variant="outline" onClick={() => setLeaving(r)}>Decline</Button>
                  <Button icon={Check} onClick={() => setAccepting(r)}>Accept</Button>
                </div>
              </Card>
            ))}

            {members.length === 0 && requests.length === 0 && trackedBy.length === 0 ? (
              <Empty
                icon={ui.icon}
                title={`No ${group} members yet`}
                text={`Scan the ${ui.qrOwner} personal QR or enter its number. Once they accept, you can see their location.`}
                action={<Button icon={UserPlus} onClick={() => setParams({ add: "1" })}>Add {ui.noun}</Button>}
              />
            ) : null}

            {members.map((m) => (
              <Card key={m.id} onClick={m.status === "active" ? () => navigate(`/security/${group}/${m.id}`) : undefined} className="flex items-center gap-3 p-3.5">
                <DriverAvatar driver={{ driverName: m.name, photoUrl: m.photoUrl }} size={50} />
                <div className="min-w-0 flex-1 text-left">
                  <p className="truncate text-[15px] font-bold">{m.name}</p>
                  <p className="text-[12.5px]" style={{ color: T.inkSoft }}>{relationLabel(m.relation)}</p>
                  <div className="mt-1">
                    {m.status === "invited" ? (
                      <StatusPill tone="warn">Request sent</StatusPill>
                    ) : !m.sharing ? (
                      <StatusPill tone="neutral">Sharing paused</StatusPill>
                    ) : m.lastLocation?.at ? (
                      <StatusPill tone="live">Seen {timeAgo(m.lastLocation.at)}</StatusPill>
                    ) : (
                      <StatusPill tone="neutral">Waiting for location</StatusPill>
                    )}
                  </div>
                </div>
                {m.status === "active" ? (
                  <ChevronRight size={18} style={{ color: T.inkSoft }} />
                ) : (
                  <button type="button" onClick={() => setLeaving({ ...m, head: true })} className="text-[12.5px] font-semibold text-red-700">Cancel</button>
                )}
              </Card>
            ))}

            {trackedBy.length ? (
              <>
                <p className="pt-3 text-[12px] font-bold uppercase tracking-wider" style={{ color: T.inkSoft }}>Who can see my location</p>
                {trackedBy.map((t) => (
                  <Card key={t.id} className="p-3.5">
                    <div className="flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-bold">{t.headName}</p>
                        <p className="text-[12.5px]" style={{ color: T.inkSoft }}>
                          {t.sharing ? "Sharing live location" : "Sharing paused"}
                        </p>
                      </div>
                      <Toggle checked={t.sharing} onChange={(on) => toggleSharing(t, on)} label={`Share location with ${t.headName}`} />
                    </div>
                    <button type="button" onClick={() => setLeaving(t)} className="mt-2 text-[12.5px] font-semibold text-red-700">
                      Stop sharing & leave
                    </button>
                  </Card>
                ))}
                <p className="text-[11.5px] leading-relaxed" style={{ color: T.inkSoft }}>
                  Your location is sent only while this app is open on your phone.
                </p>
              </>
            ) : null}
          </>
        )}
      </div>

      {/* Add: scan QR or type QR number -> name, relation, private note -> send request */}
      <Sheet
        open={addOpen}
        onClose={closeAdd}
        title={found ? `Add ${ui.noun}` : pickingRole ? "Who are you adding?" : `Scan ${ui.qrOwner} QR`}
        footer={
          pickingRole ? null : found ? (
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={resetAdd}>Back</Button>
              <Button className="flex-1" icon={Send} loading={saving} disabled={Boolean(found.linkStatus)} onClick={sendRequest}>
                Send request
              </Button>
            </div>
          ) : scanning ? (
            <Button variant="outline" className="w-full" onClick={() => setScanning(false)}>Enter QR number instead</Button>
          ) : (
            <Button className="w-full" icon={Hash} loading={checking} onClick={() => lookup(code)}>Find</Button>
          )
        }
      >
        {found ? (
          <div className="space-y-4">
            <Card className="flex items-center gap-3 p-4">
              <DriverAvatar driver={{ driverName: found.name, photoUrl: found.photoUrl }} size={54} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[16px] font-bold" style={{ fontFamily: T.heading }}>{found.name}</p>
                {found.phoneLast4 ? <p className="text-[13px]" style={{ color: T.inkSoft }}>Phone ••••••{found.phoneLast4}</p> : null}
                <p className="mt-0.5 flex items-center gap-1 font-mono text-[12.5px] font-semibold tracking-wider" style={{ color: T.goldDeep }}>
                  <QrCode size={13} /> {found.displayCode}
                </p>
              </div>
            </Card>
            {found.linkStatus ? (
              <p className="rounded-2xl p-3 text-[12.5px] leading-snug" style={{ backgroundColor: "#FEF3C7", color: "#92400E" }}>
                {found.linkStatus === "invited" ? "You've already sent this person a request. Waiting for them to accept." : "This person is already added."}
              </p>
            ) : (
              <>
                <Field label="Name" hint="How you want to see them in your list">
                  <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Aarav" maxLength={60} />
                </Field>
                {group === "school" ? (
                  <p className="text-[13px] font-semibold">Adding as {relationLabel(relation)}</p>
                ) : (
                  <Field label={ui.roleLabel} as="div">
                    <ChoiceChips value={relation} onChange={setRelation} options={ui.roles} />
                  </Field>
                )}
                <Field label="Private note" optional hint="Only you can see this" as="div">
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={300}
                    rows={3}
                    placeholder="e.g. Goes to school by bus"
                    className="w-full resize-none rounded-2xl bg-white p-3 text-[15px] outline-none placeholder:text-[#A69C91] focus:ring-2 focus:ring-[#C9A04A]/40"
                    style={{ border: `1px solid ${T.line}` }}
                  />
                </Field>
                <p className="rounded-2xl p-3 text-[12.5px] leading-snug" style={{ backgroundColor: "#F3EFE8", color: T.inkSoft }}>
                  They'll get a request in their app. You can see their location only after they accept.
                </p>
              </>
            )}
          </div>
        ) : pickingRole ? (
          <div className="space-y-3">
            {SCHOOL_ROLES.map((r) => (
              <Card key={r.value} onClick={() => setRelation(r.value)} className="flex items-center gap-3 p-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl" style={{ backgroundColor: "#E6EEF7", color: "#1F4E85" }}>
                  <r.icon size={22} />
                </span>
                <span className="min-w-0 flex-1 text-left">
                  <span className="block text-[15px] font-bold">{r.label}</span>
                  <span className="block text-[12.5px]" style={{ color: T.inkSoft }}>{r.text}</span>
                </span>
                <ChevronRight size={18} style={{ color: T.inkSoft }} />
              </Card>
            ))}
          </div>
        ) : scanning ? (
          <QrScanner onCode={onScanned} />
        ) : (
          <div className="space-y-4">
            <Button className="w-full" icon={ScanLine} onClick={() => setScanning(true)}>Scan QR</Button>
            <div className="flex items-center gap-3 text-[12px]" style={{ color: T.inkSoft }}>
              <span className="h-px flex-1" style={{ backgroundColor: T.line }} /> or enter the QR number <span className="h-px flex-1" style={{ backgroundColor: T.line }} />
            </div>
            <Field label="QR number" hint="The 12 letters and numbers printed under their personal QR">
              <TextInput
                value={code}
                onChange={(e) => setCode(formatCodeInput(e.target.value))}
                onKeyDown={(e) => e.key === "Enter" && lookup(code)}
                placeholder="7K2M-9XPA-Q3TD"
                className="font-mono tracking-[0.15em]"
                autoComplete="off"
                autoCapitalize="characters"
              />
            </Field>
          </div>
        )}
      </Sheet>

      {/* Member accepts a request, with location consent */}
      <Sheet
        open={Boolean(accepting)}
        onClose={() => {
          setAccepting(null);
          setAgreed(false);
        }}
        title={`Join ${group}`}
        footer={<Button className="w-full" icon={Check} disabled={!agreed} loading={busy} onClick={accept}>Accept & share location</Button>}
      >
        {accepting ? (
          <div>
            <p className="text-[15px] font-bold">{accepting.headName} added you as {relationLabel(accepting.relation).toLowerCase()}</p>
            <div className="mt-4 space-y-2.5 rounded-2xl p-3.5" style={{ backgroundColor: "#F7F3EC" }}>
              <p className="text-[12.5px] font-bold">Before you accept</p>
              {CONSENT_POINTS.map((c) => (
                <p key={c.text} className="flex items-start gap-2 text-[12.5px] leading-snug">
                  <c.icon size={14} className="mt-0.5 shrink-0" style={{ color: T.goldDeep }} /> {c.text}
                </p>
              ))}
            </div>
            <button type="button" onClick={() => setAgreed((a) => !a)} className="mt-4 flex w-full items-start gap-3 text-left">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md" style={{ backgroundColor: agreed ? T.ink : "#fff", border: `1.5px solid ${agreed ? T.ink : "#CFC5B7"}` }}>
                {agreed ? <Check size={14} color="#fff" strokeWidth={3} /> : null}
              </span>
              <span className="text-[13px] leading-snug">I agree to share my location with {accepting.headName}.</span>
            </button>
          </div>
        ) : null}
      </Sheet>

      <ConfirmSheet
        open={Boolean(leaving)}
        onClose={() => setLeaving(null)}
        title={leaving?.head ? "Cancel this request?" : leaving?.status === "invited" ? "Decline request?" : "Stop sharing?"}
        text={leaving?.head ? "They won't be able to accept it any more." : leaving?.status === "invited" ? "They won't see your location." : "They will no longer see your location."}
        confirmLabel={leaving?.head ? "Cancel request" : leaving?.status === "invited" ? "Decline" : "Stop sharing"}
        tone="danger"
        loading={busy}
        onConfirm={leaving?.head ? removeMember : leave}
      />
    </SecurityShell>
  );

  async function removeMember() {
    setBusy(true);
    try {
      await securityApi.removeFamilyMember(leaving.id);
      toast.success("Request cancelled");
      setLeaving(null);
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
}
