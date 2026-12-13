// QR Security people pages (web /security/*): Drivers.jsx, DriverLive.jsx, Family.jsx (family /
// school / office), FamilyLive.jsx, DriverMode.jsx (+ JoinWithCode, useDutyTracker), DriverPass.jsx,
// and the public scan page (/s/:code, ScanPage.jsx) for scanning someone else's QR in the app.
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Switch, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as Clipboard from "expo-clipboard";
import { SvgXml } from "react-native-svg";
import { BadgeCheck, Car, Check, Clock, IdCard, MapPin, Power, QrCode, Send, ShieldAlert, Users } from "lucide-react-native";
import { Text, toast } from "../../components/ui";
import {
  Card,
  Chips,
  EmptyState,
  Field,
  KeyValue,
  ListRow,
  Loader,
  Page,
  Pill,
  PrimaryButton,
  Section,
  SLATE,
  formatDate,
  useLoad,
} from "../../components/kit";
import LiveMap from "../../components/kit/LiveMap";
import { useLocationShare } from "../../hooks/useLocationShare";
import { formatCodeInput, formatDuration, formatKm, publicSecurityApi, securityApi, timeAgo } from "../../api/security";
import { GOLD_DEEP, INK, QrImage } from "./SecurityScreens";

// True when a last-known position is older than maxAgeMs (read outside render purity checks).
function isStale(at, maxAgeMs) {
  return Boolean(at) && Date.now() - new Date(at).getTime() > maxAgeMs;
}

const BG = "#FBF8F3";
const codeOk = (code) => String(code).replace(/[^0-9A-Z]/gi, "").length === 12;

// ---------- Drivers (owner side) ----------

export function DriversScreen() {
  const params = useLocalSearchParams();
  const [adding, setAdding] = useState(params.invite === "1");
  const [code, setCode] = useState("");
  const [found, setFound] = useState(null);
  const [vehicleIds, setVehicleIds] = useState([]);
  const [busy, setBusy] = useState(false);
  const { data, loading, refreshing, refresh, reload } = useLoad(async () => {
    const [d, vehicles] = await Promise.all([securityApi.listDrivers(), securityApi.listAssets("vehicle").catch(() => [])]);
    return { ...d, vehicles };
  }, []);
  const drivers = data?.drivers || [];
  const invites = data?.invites || [];

  const lookup = async () => {
    if (!codeOk(code)) {
      toast.error("The QR number has 12 letters and numbers, like 7K2M-9XPA-Q3TD.");
      return;
    }
    setBusy(true);
    try {
      setFound(await securityApi.lookupDriver(code));
    } catch (e) {
      toast.error(e?.message || "No one found with that code");
    } finally {
      setBusy(false);
    }
  };
  const sendRequest = async () => {
    setBusy(true);
    try {
      await securityApi.requestDriver(found.code, vehicleIds);
      toast.success(`Request sent to ${found.name}. They'll be your driver once they accept.`);
      setAdding(false);
      setFound(null);
      setCode("");
      reload();
    } catch (e) {
      toast.error(e?.message || "Could not send the request");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      title="Drivers"
      subtitle="See your driver live while on duty"
      backTo="/security"
      refreshing={refreshing}
      onRefresh={refresh}
      background={BG}
      footer={!adding ? <PrimaryButton variant="dark" title="Add a driver" onPress={() => setAdding(true)} /> : null}
    >
      {adding ? (
        <Card style={{ marginBottom: 14 }}>
          <Text style={styles.title}>Add a driver</Text>
          <Text style={styles.small}>Ask your driver to open SMSPRO → QR Security and read out the code under their personal QR.</Text>
          {!found ? (
            <>
              <Field
                label="Driver's QR number"
                placeholder="7K2M-9XPA-Q3TD"
                autoCapitalize="characters"
                value={code}
                onChangeText={(v) => setCode(formatCodeInput(v))}
              />
              <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                <PrimaryButton variant="outline" style={{ flex: 1 }} title="Cancel" onPress={() => setAdding(false)} />
                <PrimaryButton variant="dark" style={{ flex: 1.4 }} loading={busy} title="Find driver" onPress={lookup} />
              </View>
            </>
          ) : (
            <>
              <View style={[styles.row, { marginTop: 12 }]}>
                <View style={styles.avatar}>
                  <IdCard size={20} color="#5B3E96" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>{found.name}</Text>
                  {found.phoneLast4 ? <Text style={styles.small}>Phone ••••••{found.phoneLast4}</Text> : null}
                  <Text style={styles.small}>{found.displayCode}</Text>
                </View>
              </View>
              {found.linkStatus ? (
                <Text style={[styles.small, { color: "#B45309", marginTop: 8 }]}>
                  {found.linkStatus === "invited"
                    ? "You've already sent this person a request. Waiting for them to accept."
                    : "This person is already your driver."}
                </Text>
              ) : null}
              {data?.vehicles?.length ? (
                <>
                  <Text style={styles.label}>Which vehicles do they drive? (optional)</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                    {data.vehicles.map((v) => {
                      const on = vehicleIds.includes(v.id);
                      return (
                        <Pressable
                          key={v.id}
                          onPress={() => setVehicleIds((ids) => (on ? ids.filter((x) => x !== v.id) : [...ids, v.id]))}
                          style={[styles.chip, on && { backgroundColor: INK, borderColor: INK }]}
                        >
                          <Text style={{ fontSize: 13, fontWeight: "600", color: on ? "#fff" : INK }}>{v.label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : null}
              <View style={{ flexDirection: "row", gap: 8, marginTop: 14 }}>
                <PrimaryButton variant="outline" style={{ flex: 1 }} title="Back" onPress={() => setFound(null)} />
                <PrimaryButton
                  variant="dark"
                  style={{ flex: 1.4 }}
                  left={<Send size={15} color="#fff" />}
                  loading={busy}
                  disabled={Boolean(found.linkStatus)}
                  title="Send request"
                  onPress={sendRequest}
                />
              </View>
            </>
          )}
        </Card>
      ) : null}

      {loading ? (
        <Loader />
      ) : drivers.length || invites.length ? (
        <>
          {drivers.map((d) => (
            <ListRow
              key={d.id}
              image={d.photoUrl}
              icon={d.photoUrl ? undefined : IdCard}
              title={d.driverName}
              subtitle={d.vehicles?.length ? d.vehicles.map((v) => v.label).join(", ") : undefined}
              onPress={() => router.push(`/security/drivers/${d.id}`)}
              badges={
                <Pill tone={d.onDuty ? "green" : d.status === "invited" ? "amber" : d.status === "suspended" ? "red" : "slate"}>
                  {d.onDuty ? "On duty" : d.status === "invited" ? "Waiting to accept" : d.status === "suspended" ? "Suspended" : "Off duty"}
                </Pill>
              }
            />
          ))}
          {invites.length ? <Text style={[styles.small, { marginTop: 6, marginBottom: 6 }]}>Waiting for code</Text> : null}
          {invites.map((i) => (
            <Card key={i.id} style={{ marginBottom: 10, borderStyle: "dashed" }}>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>{i.driverName}</Text>
                  <Text style={{ fontSize: 18, letterSpacing: 3, fontWeight: "700", color: GOLD_DEEP, marginTop: 4 }}>{i.displayCode}</Text>
                  <Text style={styles.small}>Works once · expires {formatDate(i.expiresAt, true)}</Text>
                </View>
                {i.qrSvg ? <QrImage svg={i.qrSvg} size={84} /> : null}
              </View>
              <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                <PrimaryButton
                  variant="outline"
                  style={{ flex: 1, height: 38 }}
                  title="Copy code"
                  onPress={async () => {
                    await Clipboard.setStringAsync(i.displayCode);
                    toast.success("Code copied");
                  }}
                />
                <PrimaryButton
                  variant="outline"
                  style={{ flex: 1, height: 38 }}
                  title="Cancel"
                  onPress={async () => {
                    try {
                      await securityApi.cancelInvite(i.id);
                      toast.success("Code cancelled");
                      reload();
                    } catch (e) {
                      toast.error(e?.message || "Could not cancel");
                    }
                  }}
                />
              </View>
            </Card>
          ))}
        </>
      ) : !adding ? (
        <EmptyState
          icon={IdCard}
          title="No drivers yet"
          detail="Add your hired driver. You see their live location only while they're on duty."
        />
      ) : null}
    </Page>
  );
}

export function DriverLiveScreen() {
  const { linkId } = useLocalSearchParams();
  const [replay, setReplay] = useState(null);
  const [busy, setBusy] = useState(false);
  const { data, loading, reload, refreshing, refresh } = useLoad(async () => {
    const [live, sessions, vehicles] = await Promise.all([
      securityApi.driverLive(linkId),
      securityApi.driverSessions(linkId).catch(() => []),
      securityApi.listAssets("vehicle").catch(() => []),
    ]);
    return { ...live, sessions, vehicles };
  }, [linkId]);

  // Live while open (the web listens on the socket; polling keeps the app simple and battery-friendly).
  useEffect(() => {
    if (!data?.driver?.onDuty) return undefined;
    const t = setInterval(reload, 10000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.driver?.onDuty]);

  if (loading) return <Page title="Driver" backTo="/security/drivers"><Loader /></Page>;
  const driver = data?.driver;
  if (!driver) return <Page title="Driver" backTo="/security/drivers"><EmptyState title="Driver not found" /></Page>;
  const session = data.session;
  const pos = driver.lastLocation;
  const stale = isStale(pos?.at, 2 * 60 * 1000);
  const linkedIds = (driver.vehicles || []).map((v) => v.id);

  const update = async (body, msg) => {
    setBusy(true);
    try {
      await securityApi.updateDriver(linkId, body);
      toast.success(msg);
      reload();
    } catch (e) {
      toast.error(e?.message || "Could not update");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page title={driver.driverName} subtitle={driver.onDuty ? "On duty" : "Off duty"} backTo="/security/drivers" refreshing={refreshing} onRefresh={refresh} background={BG}>
      <LiveMap trail={replay ? replay.points : data.trail || []} position={replay ? null : pos} follow={!replay} />
      {replay ? (
        <Card style={{ marginTop: 10 }}>
          <Text style={styles.title}>Trip on {formatDate(replay.session.startedAt, true)}</Text>
          <Text style={styles.small}>
            {formatKm(replay.session.distanceM)} · {formatDuration(replay.session.startedAt, replay.session.endedAt)}
          </Text>
          <PrimaryButton variant="outline" style={{ marginTop: 8, height: 38 }} title="Back to live" onPress={() => setReplay(null)} />
        </Card>
      ) : (
        <Card style={{ marginTop: 10 }}>
          <KeyValue label={driver.onDuty ? "On duty for" : "Status"} value={driver.onDuty && session ? formatDuration(session.startedAt) : "Off duty"} />
          <KeyValue label="Distance" value={session ? formatKm(session.distanceM) : "—"} />
          <KeyValue label="Vehicle" value={session?.vehicle?.label || "—"} />
          {pos?.at ? <Text style={[styles.small, stale && { color: "#B45309" }]}>Updated {timeAgo(pos.at)}{stale ? " — the phone may be offline" : ""}</Text> : null}
        </Card>
      )}

      {data.sessions?.length ? (
        <Section title="Recent trips">
          {data.sessions.slice(0, 15).map((s) => (
            <ListRow
              key={s.id}
              icon={Car}
              title={formatDate(s.startedAt, true)}
              subtitle={`${formatKm(s.distanceM)} · ${formatDuration(s.startedAt, s.endedAt)}${s.vehicle?.label ? ` · ${s.vehicle.label}` : ""}`}
              onPress={async () => {
                try {
                  const route = await securityApi.sessionRoute(s.id);
                  setReplay({ session: s, points: route?.points || [] });
                } catch (e) {
                  toast.error(e?.message || "Could not load the route");
                }
              }}
            />
          ))}
        </Section>
      ) : null}

      {data.vehicles?.length ? (
        <Section title="Vehicles they drive">
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {data.vehicles.map((v) => {
              const on = linkedIds.includes(v.id);
              return (
                <Pressable
                  key={v.id}
                  disabled={busy}
                  onPress={() =>
                    update({ vehicleAssetIds: on ? linkedIds.filter((x) => x !== v.id) : [...linkedIds, v.id] }, "Vehicles updated")
                  }
                  style={[styles.chip, on && { backgroundColor: INK, borderColor: INK }]}
                >
                  <Text style={{ fontSize: 13, fontWeight: "600", color: on ? "#fff" : INK }}>{v.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </Section>
      ) : null}

      <Section title="Manage">
        {driver.status === "active" || driver.status === "suspended" ? (
          <PrimaryButton
            variant="outline"
            loading={busy}
            title={driver.status === "suspended" ? "Allow duty again" : "Suspend (stop duty)"}
            onPress={() =>
              update({ status: driver.status === "suspended" ? "active" : "suspended" }, driver.status === "suspended" ? "Driver can go on duty again" : "Driver suspended")
            }
          />
        ) : null}
        <PrimaryButton
          tone="#DC2626"
          style={{ marginTop: 8 }}
          loading={busy}
          title="Remove driver"
          onPress={async () => {
            setBusy(true);
            try {
              await securityApi.revokeDriver(linkId);
              toast.success("Driver removed");
              router.dismissTo("/security/drivers");
            } catch (e) {
              toast.error(e?.message || "Could not remove");
            } finally {
              setBusy(false);
            }
          }}
        />
      </Section>
    </Page>
  );
}

// ---------- Family / School / Office ----------

const RELATIONS = ["spouse", "son", "daughter", "father", "mother", "brother", "sister", "grandparent", "relative", "friend", "other"];
const ROLES = {
  family: RELATIONS.map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) })),
  school: [
    { value: "student", label: "Student" },
    { value: "teacher", label: "Teacher" },
  ],
  office: ["employee", "manager", "colleague", "boss", "other"].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) })),
};
export const GROUP_UI = {
  family: { title: "Family", subtitle: "See where your family is", noun: "family member", roleLabel: "Relation" },
  school: { title: "School", subtitle: "Students and teachers", noun: "person", roleLabel: "Role" },
  office: { title: "Office", subtitle: "Your team and colleagues", noun: "team member", roleLabel: "Role" },
};
const roleLabel = (value) => [...ROLES.family, ...ROLES.school, ...ROLES.office].find((r) => r.value === value)?.label || "Member";

export function FamilyScreen({ group = "family" }) {
  const params = useLocalSearchParams();
  const ui = GROUP_UI[group];
  const [adding, setAdding] = useState(params.add === "1");
  const [code, setCode] = useState("");
  const [found, setFound] = useState(null);
  const [name, setName] = useState("");
  const [relation, setRelation] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const { data, setData, loading, refreshing, refresh, reload } = useLoad(() => securityApi.listFamily(group), [group]);
  const members = data?.members || [];
  const requests = data?.requests || [];
  const trackedBy = data?.trackedBy || [];
  const sharing = trackedBy.some((t) => t.sharing);
  const share = useLocationShare(sharing, (points) => securityApi.sendFamilyLocation(points), { everyMs: 10000, everyM: 0 });

  const run = async (key, fn) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      toast.error(e?.message || "That did not work. Please try again.");
    } finally {
      setBusy("");
    }
  };

  const lookup = () =>
    run("lookup", async () => {
      if (!codeOk(code)) throw new Error("The QR number has 12 letters and numbers, like 7K2M-9XPA-Q3TD.");
      const result = await securityApi.lookupFamilyMember(code, group);
      setFound(result);
      setName(result.name === "QR Security user" ? "" : result.name);
    });

  const sendRequest = () =>
    run("send", async () => {
      if (name.trim().length < 2) throw new Error("Enter their name");
      if (!relation) throw new Error(`Choose their ${ui.roleLabel.toLowerCase()}`);
      await securityApi.requestFamilyMember({ code: found.code, group, name: name.trim(), relation, privateNote: note.trim() });
      toast.success(`Request sent to ${name.trim()}. They'll be added once they accept.`);
      setAdding(false);
      setFound(null);
      setCode("");
      setName("");
      setRelation("");
      setNote("");
      reload();
    });

  return (
    <Page
      title={ui.title}
      subtitle={ui.subtitle}
      backTo="/security"
      refreshing={refreshing}
      onRefresh={refresh}
      background={BG}
      footer={!adding ? <PrimaryButton variant="dark" title={`Add a ${ui.noun}`} onPress={() => setAdding(true)} /> : null}
    >
      {adding ? (
        <Card style={{ marginBottom: 14 }}>
          <Text style={styles.title}>Add a {ui.noun}</Text>
          <Text style={styles.small}>
            They need SMSPRO too. Ask for the 12-character code under their personal QR (QR Security home screen).
          </Text>
          {!found ? (
            <>
              <Field label="Their QR number" placeholder="7K2M-9XPA-Q3TD" autoCapitalize="characters" value={code} onChangeText={(v) => setCode(formatCodeInput(v))} />
              <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                <PrimaryButton variant="outline" style={{ flex: 1 }} title="Cancel" onPress={() => setAdding(false)} />
                <PrimaryButton variant="dark" style={{ flex: 1.4 }} loading={busy === "lookup"} title="Find" onPress={lookup} />
              </View>
            </>
          ) : (
            <>
              <Field label="Their name" placeholder="e.g. Aarav" value={name} onChangeText={setName} />
              <Text style={styles.label}>{ui.roleLabel}</Text>
              <Chips options={ROLES[group]} value={relation} onChange={setRelation} />
              <Field label="Private note (optional)" placeholder="Only you see this" value={note} onChangeText={setNote} />
              <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                <PrimaryButton variant="outline" style={{ flex: 1 }} title="Back" onPress={() => setFound(null)} />
                <PrimaryButton variant="dark" style={{ flex: 1.4 }} loading={busy === "send"} title="Send request" onPress={sendRequest} />
              </View>
            </>
          )}
        </Card>
      ) : null}

      {requests.length ? (
        <Section title="Waiting for your answer" style={{ marginTop: 0 }}>
          {requests.map((r) => (
            <Card key={r.id} style={{ marginBottom: 10, borderColor: "#C9A04A" }}>
              <Text style={styles.title}>
                {r.headName} wants to add you as {roleLabel(r.relation).toLowerCase()}
              </Text>
              {[
                "Your live location is shared with this person while the app is open.",
                "You can see who can view your location, right here, at any time.",
                "You can pause sharing or leave whenever you want.",
              ].map((t) => (
                <Text key={t} style={styles.small}>• {t}</Text>
              ))}
              <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                <PrimaryButton
                  variant="outline"
                  style={{ flex: 1 }}
                  disabled={Boolean(busy)}
                  title="Decline"
                  onPress={() =>
                    run(`leave-${r.id}`, async () => {
                      await securityApi.leaveFamily(r.id);
                      toast.success("Request declined");
                      reload();
                    })
                  }
                />
                <PrimaryButton
                  variant="dark"
                  style={{ flex: 1.4 }}
                  loading={busy === `accept-${r.id}`}
                  title="Accept"
                  onPress={() =>
                    run(`accept-${r.id}`, async () => {
                      await securityApi.acceptFamilyRequest(r.id, data.consentVersion);
                      toast.success(`You're now connected with ${r.headName}`);
                      reload();
                    })
                  }
                />
              </View>
            </Card>
          ))}
        </Section>
      ) : null}

      {loading ? (
        <Loader />
      ) : (
        <Section title={`People you can see (${members.length})`} style={{ marginTop: requests.length ? 18 : 0 }}>
          {members.length ? (
            members.map((m) => (
              <ListRow
                key={m.id}
                image={m.photoUrl}
                icon={m.photoUrl ? undefined : Users}
                title={m.name}
                subtitle={roleLabel(m.relation)}
                onPress={m.status === "active" ? () => router.push(`/security/${group}/${m.id}`) : undefined}
                badges={
                  m.status === "invited" ? (
                    <Pill tone="amber">Waiting to accept</Pill>
                  ) : !m.sharing ? (
                    <Pill>Sharing paused</Pill>
                  ) : m.lastLocation?.at ? (
                    <Pill tone="green">{`Seen ${timeAgo(m.lastLocation.at)}`}</Pill>
                  ) : (
                    <Pill>No location yet</Pill>
                  )
                }
                right={
                  m.status === "invited" ? (
                    <Pressable
                      hitSlop={8}
                      onPress={() =>
                        run(`rm-${m.id}`, async () => {
                          await securityApi.removeFamilyMember(m.id);
                          toast.success("Request cancelled");
                          reload();
                        })
                      }
                    >
                      <Text style={{ fontSize: 12, fontWeight: "700", color: "#BE123C" }}>Cancel</Text>
                    </Pressable>
                  ) : null
                }
              />
            ))
          ) : (
            <EmptyState icon={Users} title={`No ${ui.noun}s yet`} detail="Add someone with their QR number. They accept from their own app." />
          )}
        </Section>
      )}

      {trackedBy.length ? (
        <Section title="Who can see you">
          {trackedBy.map((t) => (
            <Card key={t.id} style={{ marginBottom: 8 }}>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>{t.headName}</Text>
                  <Text style={styles.small}>{t.sharing ? "Sharing live location" : "Sharing paused"}</Text>
                </View>
                <Switch
                  value={t.sharing}
                  onValueChange={async (on) => {
                    setData((d) => ({ ...d, trackedBy: d.trackedBy.map((x) => (x.id === t.id ? { ...x, sharing: on } : x)) }));
                    try {
                      await securityApi.setFamilySharing(t.id, on);
                    } catch (e) {
                      toast.error(e?.message || "Could not update");
                      reload();
                    }
                  }}
                />
              </View>
              <Pressable
                onPress={() =>
                  run(`leave-${t.id}`, async () => {
                    await securityApi.leaveFamily(t.id);
                    toast.success("Location sharing stopped");
                    reload();
                  })
                }
              >
                <Text style={{ marginTop: 8, fontSize: 12, fontWeight: "700", color: "#BE123C" }}>Leave</Text>
              </Pressable>
            </Card>
          ))}
          {sharing ? (
            <Text style={[styles.small, share.status === "error" && { color: "#DC2626" }]}>
              {share.status === "error"
                ? share.error
                : share.lastSentAt
                  ? `Sharing your location · last sent ${timeAgo(share.lastSentAt)}`
                  : "Sharing your location while the app is open…"}
            </Text>
          ) : null}
        </Section>
      ) : null}
    </Page>
  );
}

export function FamilyLiveScreen({ group = "family" }) {
  const { linkId } = useLocalSearchParams();
  const { data: member, loading, reload, refreshing, refresh } = useLoad(() => securityApi.familyMember(linkId), [linkId]);
  useEffect(() => {
    const t = setInterval(reload, 15000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkId]);
  if (loading) return <Page title={GROUP_UI[group].title} backTo={`/security/${group}`}><Loader /></Page>;
  if (!member) return <Page title={GROUP_UI[group].title} backTo={`/security/${group}`}><EmptyState title="Not found" /></Page>;
  const pos = member.lastLocation;
  const stale = isStale(pos?.at, 3 * 60 * 1000);
  return (
    <Page title={member.name} subtitle={roleLabel(member.relation)} backTo={`/security/${group}`} refreshing={refreshing} onRefresh={refresh} background={BG}>
      {!member.sharing ? (
        <Card style={{ backgroundColor: "#FFFBEB", borderColor: "#FDE68A" }}>
          <Text style={styles.body}>{member.name} has paused location sharing.</Text>
        </Card>
      ) : null}
      <View style={{ marginTop: member.sharing ? 0 : 12 }}>
        <LiveMap trail={member.trail || []} position={pos} />
      </View>
      <Card style={{ marginTop: 10 }}>
        <Text style={styles.title}>{member.name}</Text>
        <Text style={styles.small}>{pos?.at ? `Last seen ${timeAgo(pos.at)}` : "No location yet"}</Text>
        {stale && member.sharing && pos ? (
          <Text style={[styles.small, { color: "#B45309" }]}>
            Location updates only while {member.name} has the app open. This is their last known position.
          </Text>
        ) : null}
      </Card>
      {member.privateNote ? (
        <Section title="Your private note">
          <Card><Text style={styles.body}>{member.privateNote}</Text></Card>
        </Section>
      ) : null}
      <PrimaryButton
        tone="#DC2626"
        style={{ marginTop: 18 }}
        title="Remove"
        onPress={async () => {
          try {
            await securityApi.removeFamilyMember(linkId);
            toast.success("Removed");
            router.dismissTo(`/security/${group}`);
          } catch (e) {
            toast.error(e?.message || "Could not remove");
          }
        }}
      />
    </Page>
  );
}

// ---------- Driver mode (driver side) ----------

export function DriverModeScreen() {
  const [consent, setConsent] = useState({});
  const [vehicleFor, setVehicleFor] = useState({});
  const [busy, setBusy] = useState("");
  const [code, setCode] = useState("");
  const [preview, setPreview] = useState(null);
  const { data, loading, reload, refreshing, refresh } = useLoad(() => securityApi.myLinks(), []);
  const links = data?.links || [];
  const onDutyLink = links.find((l) => l.onDuty);
  const tracker = useLocationShare(Boolean(onDutyLink), (points) => securityApi.sendLocations(points), { everyMs: 5000, everyM: 20 });

  const run = async (key, fn) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      toast.error(e?.message || "That did not work. Please try again.");
    } finally {
      setBusy("");
    }
  };

  return (
    <Page title="Driver mode" subtitle="Duty, live location and your verified pass" backTo="/security" refreshing={refreshing} onRefresh={refresh} background={BG}>
      {onDutyLink ? (
        <Card style={{ borderColor: tracker.status === "error" ? "#FCA5A5" : "#86EFAC", backgroundColor: tracker.status === "error" ? "#FEF2F2" : "#F0FDF4" }}>
          <View style={styles.row}>
            <MapPin size={18} color={tracker.status === "error" ? "#DC2626" : "#16A34A"} />
            <Text style={[styles.title, { flex: 1 }]}>
              {tracker.status === "error" ? "Location is off" : tracker.status === "locating" ? "Finding your location…" : "Sharing your location"}
            </Text>
          </View>
          <Text style={styles.small}>
            {tracker.status === "error"
              ? tracker.error
              : `Keep SMSPRO open while on duty.${tracker.lastSentAt ? ` Last sent ${timeAgo(tracker.lastSentAt)}.` : ""}${tracker.buffered ? ` ${tracker.buffered} points waiting for signal.` : ""}`}
          </Text>
        </Card>
      ) : null}

      {loading ? (
        <Loader />
      ) : links.length ? (
        links.map((link) =>
          link.status === "invited" ? (
            <Card key={link.id} style={{ marginTop: 12, borderColor: "#C9A04A" }}>
              <Text style={styles.title}>{link.owner?.name} added you as their driver</Text>
              {link.vehicles?.length ? <Text style={styles.small}>🚗 {link.vehicles.map((v) => v.label).join(", ")}</Text> : null}
              <Text style={[styles.small, { marginTop: 8 }]}>
                While you are on duty, {link.owner?.name} sees your live location. Off duty, nothing is shared. You can leave at any time.
              </Text>
              <Pressable onPress={() => setConsent((c) => ({ ...c, [link.id]: !c[link.id] }))} style={[styles.row, { marginTop: 10 }]}>
                <View style={[styles.check, consent[link.id] && { backgroundColor: INK, borderColor: INK }]}>
                  {consent[link.id] ? <Check size={14} color="#fff" strokeWidth={3} /> : null}
                </View>
                <Text style={[styles.body, { flex: 1 }]}>I agree to share my location while on duty</Text>
              </Pressable>
              <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                <PrimaryButton
                  variant="outline"
                  style={{ flex: 1 }}
                  disabled={Boolean(busy)}
                  title="Decline"
                  onPress={() =>
                    run(link.id, async () => {
                      await securityApi.exitLink(link.id);
                      toast.success("Request declined");
                      reload();
                    })
                  }
                />
                <PrimaryButton
                  variant="dark"
                  style={{ flex: 1.4 }}
                  disabled={!consent[link.id]}
                  loading={busy === link.id}
                  title="Accept"
                  onPress={() =>
                    run(link.id, async () => {
                      await securityApi.acceptLink(link.id, data.consentVersion);
                      toast.success(`You're now ${link.owner?.name}'s driver`);
                      reload();
                    })
                  }
                />
              </View>
            </Card>
          ) : (
            <Card key={link.id} style={{ marginTop: 12 }}>
              <View style={styles.row}>
                <View style={[styles.avatar, { backgroundColor: link.onDuty ? "#DCFCE7" : "#F3EFE8" }]}>
                  <Power size={18} color={link.onDuty ? "#166534" : GOLD_DEEP} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>Driving for {link.owner?.name}</Text>
                  <Text style={styles.small}>{link.status === "suspended" ? "Suspended by your employer" : link.onDuty ? "On duty" : "Off duty"}</Text>
                </View>
              </View>
              {link.status === "active" && !link.onDuty && link.vehicles?.length > 1 ? (
                <>
                  <Text style={styles.label}>Which vehicle today?</Text>
                  <Chips
                    value={vehicleFor[link.id] || ""}
                    onChange={(v) => setVehicleFor((x) => ({ ...x, [link.id]: v }))}
                    options={link.vehicles.map((v) => ({ value: v.id, label: v.label }))}
                  />
                </>
              ) : null}
              <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                <PrimaryButton
                  variant="outline"
                  style={{ flex: 1 }}
                  left={<QrCode size={15} color={INK} />}
                  disabled={link.status !== "active"}
                  title="My pass"
                  onPress={() => router.push(`/security/driver/pass/${link.id}`)}
                />
                {link.onDuty ? (
                  <PrimaryButton
                    tone="#DC2626"
                    style={{ flex: 1 }}
                    loading={busy === "stop"}
                    title="Stop duty"
                    onPress={() =>
                      run("stop", async () => {
                        await securityApi.stopDuty();
                        toast.success("You're off duty. Location sharing stopped.");
                        reload();
                      })
                    }
                  />
                ) : (
                  <PrimaryButton
                    tone="#16A34A"
                    style={{ flex: 1 }}
                    disabled={link.status !== "active" || Boolean(onDutyLink)}
                    loading={busy === link.id}
                    title="Start duty"
                    onPress={() =>
                      run(link.id, async () => {
                        const vehicleId = vehicleFor[link.id] || (link.vehicles?.length === 1 ? link.vehicles[0].id : null);
                        await securityApi.startDuty(link.id, vehicleId);
                        toast.success("You're on duty. Keep the app open.");
                        reload();
                      })
                    }
                  />
                )}
              </View>
              {link.onDuty && link.lastLocation?.at ? <Text style={styles.small}>Your employer last received your location {timeAgo(link.lastLocation.at)}</Text> : null}
              {!link.onDuty ? (
                <Pressable
                  onPress={() =>
                    run(`exit-${link.id}`, async () => {
                      await securityApi.exitLink(link.id);
                      toast.success("You left");
                      reload();
                    })
                  }
                >
                  <Text style={{ marginTop: 10, fontSize: 12, fontWeight: "700", color: "#BE123C" }}>Stop being their driver</Text>
                </Pressable>
              ) : null}
            </Card>
          ),
        )
      ) : (
        <EmptyState icon={IdCard} title="You're not anyone's driver yet" detail="When an employer adds you, the request shows here. Or join with the code they gave you." />
      )}

      <Section title="Join with a code">
        <Card>
          {!preview ? (
            <>
              <Field placeholder="Code from your employer" autoCapitalize="characters" value={code} onChangeText={(v) => setCode(formatCodeInput(v))} style={{ marginTop: 0 }} />
              <PrimaryButton
                variant="dark"
                style={{ marginTop: 10 }}
                loading={busy === "preview"}
                title="Continue"
                onPress={() =>
                  run("preview", async () => {
                    setPreview(await securityApi.previewInvite(code));
                  })
                }
              />
            </>
          ) : (
            <>
              <Text style={styles.title}>{preview.employer} wants you as their driver{preview.driverName ? ` (as “${preview.driverName}”)` : ""}</Text>
              <Text style={styles.small}>While on duty your live location is shared with them. You can leave any time.</Text>
              <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                <PrimaryButton variant="outline" style={{ flex: 1 }} title="Back" onPress={() => setPreview(null)} />
                <PrimaryButton
                  variant="dark"
                  style={{ flex: 1.4 }}
                  loading={busy === "redeem"}
                  title="Accept & join"
                  onPress={() =>
                    run("redeem", async () => {
                      await securityApi.redeemInvite(preview.code, preview.consentVersion);
                      toast.success("Joined");
                      setPreview(null);
                      setCode("");
                      reload();
                    })
                  }
                />
              </View>
            </>
          )}
        </Card>
      </Section>
    </Page>
  );
}

export function DriverPassScreen() {
  const { linkId } = useLocalSearchParams();
  const [pass, setPass] = useState(null);
  const [error, setError] = useState("");
  const [skew, setSkew] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  const load = async () => {
    try {
      const data = await securityApi.getPass(linkId);
      setSkew(new Date(data.serverTime).getTime() - Date.now());
      setPass(data);
      setError("");
    } catch (e) {
      setError(e?.message || "Can't refresh your pass. Check your connection.");
    }
  };
  useEffect(() => {
    load();
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkId]);

  const serverNow = now + skew;
  const current = useMemo(
    () => pass?.tokens?.find((t) => serverNow >= new Date(t.validFrom).getTime() && serverNow < new Date(t.validTo).getTime()),
    [pass, serverNow],
  );
  const index = current ? pass.tokens.indexOf(current) : -1;
  useEffect(() => {
    if (pass && (index === -1 || index >= pass.tokens.length - 2)) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);
  const remaining = current ? Math.max(0, new Date(current.validTo).getTime() - serverNow) : 0;

  return (
    <Page title="Verified driver pass" backTo="/security/driver" background={INK}>
      <View style={{ alignItems: "center", paddingTop: 10 }}>
        <View style={styles.passPill}>
          <BadgeCheck size={14} color="#E8C27A" />
          <Text style={{ fontSize: 12, fontWeight: "600", color: "#E8C27A" }}>Verified driver pass</Text>
        </View>
        <Text style={{ marginTop: 12, fontSize: 24, fontWeight: "700", color: "#fff" }}>{pass?.driverName || " "}</Text>
        <Text style={{ marginTop: 4, fontSize: 12.5, color: "rgba(255,255,255,0.6)", textAlign: "center" }}>
          {"Show this to security or your employer's family. They scan it to verify you."}
        </Text>
        <View style={styles.passQr}>
          {current ? (
            <SvgXml xml={current.qrSvg} width="100%" height="100%" />
          ) : (
            <Text style={{ color: SLATE[500], textAlign: "center" }}>{error || "Loading your pass…"}</Text>
          )}
        </View>
        <Text style={{ fontSize: 26, fontWeight: "700", color: "#fff", marginTop: 14 }}>
          {new Date(serverNow).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
        </Text>
        <Text style={{ fontSize: 12.5, color: "rgba(255,255,255,0.6)" }}>New code in {Math.ceil(remaining / 1000)} s</Text>
        {error && current ? <Text style={{ fontSize: 12, color: "#FCA5A5", marginTop: 6 }}>Offline — showing saved codes</Text> : null}
        {pass?.onDuty ? <Text style={{ fontSize: 13, fontWeight: "700", color: "#86EFAC", marginTop: 6 }}>On duty</Text> : null}
        <Text style={{ fontSize: 11.5, color: "rgba(255,255,255,0.5)", marginTop: 18, textAlign: "center" }}>
          Screenshots stop working within a minute. Only the live screen verifies.
        </Text>
        <View style={{ flexDirection: "row", gap: 6, alignItems: "center", marginTop: 6 }}>
          <Clock size={12} color="rgba(255,255,255,0.5)" />
          <Text style={{ fontSize: 11.5, color: "rgba(255,255,255,0.5)" }}>Turn brightness up for scanning</Text>
        </View>
      </View>
    </Page>
  );
}

// ---------- Public scan (someone else's QR) ----------

export function ScanTagScreen() {
  const { code } = useLocalSearchParams();
  const [reasonKey, setReasonKey] = useState("");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(null);
  const { data: tag, loading } = useLoad(() => publicSecurityApi.getTag(code), [code]);
  const reason = tag?.reasons?.find((r) => r.key === reasonKey);

  if (loading) return <Page title="QR Security" backTo="/security"><Loader /></Page>;
  if (!tag) return <Page title="QR Security" backTo="/security"><EmptyState title="This QR could not be read" /></Page>;
  if (tag.state !== "active") {
    return (
      <Page title="QR Security" backTo="/security" background={BG}>
        <EmptyState icon={ShieldAlert} title="This QR is not active" detail="The owner has paused or removed it." />
      </Page>
    );
  }
  if (sent) {
    return (
      <Page title="Alert sent" backTo="/security" background={BG}>
        <Card style={{ alignItems: "center", padding: 22 }}>
          <BadgeCheck size={40} color="#16A34A" />
          <Text style={[styles.title, { marginTop: 8 }]}>The owner has been alerted</Text>
          <Text style={[styles.small, { textAlign: "center" }]}>Thank you for helping. Their number stays private.</Text>
        </Card>
      </Page>
    );
  }
  return (
    <Page
      title={tag.label}
      subtitle={`You scanned · ${tag.typeTitle}`}
      backTo="/security"
      background={BG}
      footer={
        <PrimaryButton
          tone={reason?.severity === "critical" ? "#B91C1C" : INK}
          disabled={!reason}
          loading={sending}
          title="Alert the owner"
          onPress={async () => {
            if (reason.noteRequired && note.trim().length < 3) {
              toast.error("Add a short note");
              return;
            }
            setSending(true);
            try {
              const result = await publicSecurityApi.sendAlert(code, {
                reasonKey,
                note: note.trim() || undefined,
                idemKey: `${code}-${reasonKey}-${Date.now()}`,
              });
              if (result?.sent) setSent(result);
              else toast.error("Could not send. Please try again.");
            } catch (e) {
              toast.error(e?.message || "Could not send. Please try again.");
            } finally {
              setSending(false);
            }
          }}
        />
      }
    >
      {tag.supportText ? <Text style={styles.body}>{tag.supportText}</Text> : null}
      <Section title="What's happening?">
        {(tag.reasons || []).map((r) => (
          <Card key={r.key} onPress={() => setReasonKey(r.key)} style={{ marginBottom: 8, borderColor: r.key === reasonKey ? INK : SLATE[200], borderWidth: r.key === reasonKey ? 2 : 1 }}>
            <Text style={styles.title}>{r.label}</Text>
            {r.severity === "critical" ? <Text style={[styles.small, { color: "#B91C1C" }]}>Urgent</Text> : null}
          </Card>
        ))}
      </Section>
      {reason ? (
        <Field
          label={reason.noteRequired ? "Add a short note" : "Add a short note (optional)"}
          placeholder="e.g. Blocking gate no. 2, I'm waiting near the car"
          value={note}
          onChangeText={(v) => setNote(v.slice(0, 280))}
          multiline
        />
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 15, fontWeight: "700", color: INK },
  small: { fontSize: 12, color: SLATE[500], marginTop: 3 },
  body: { fontSize: 13, color: SLATE[700], lineHeight: 19 },
  label: { fontSize: 12.5, fontWeight: "700", color: SLATE[700], marginTop: 14, marginBottom: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: "#EDE6F6", alignItems: "center", justifyContent: "center" },
  chip: { borderWidth: 1, borderColor: SLATE[200], backgroundColor: "#fff", borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: "#CFC5B7", alignItems: "center", justifyContent: "center", backgroundColor: "#fff" },
  passPill: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(232,194,122,0.15)", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  passQr: { width: 260, height: 260, backgroundColor: "#fff", borderRadius: 24, padding: 14, marginTop: 22, alignItems: "center", justifyContent: "center" },
});
