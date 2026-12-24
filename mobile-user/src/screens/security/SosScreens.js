// QR Security SOS (app only, no web page): press a volume button 5 times quickly, or press
// "Send SOS now", and every active family link (both directions) gets an alert with live
// location until "I'm safe". The volume-button part is the native SosGuard service
// (modules/sos-guard); without it (Expo Go) only the in-app button works.
import { useEffect, useState } from "react";
import { Alert, AppState, Linking, Pressable, StyleSheet, Switch, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import { BatteryCharging, Bell, MapPin, Phone, Siren, Users } from "lucide-react-native";
import * as SosGuard from "../../../modules/sos-guard";
import { Text, toast } from "../../components/ui";
import { Card, EmptyState, Loader, Page, PrimaryButton, Section, SLATE, useLoad } from "../../components/kit";
import TileMap from "../../components/security/TileMap";
import useLocationShare from "../../hooks/useLocationShare";
import { securityApi, timeAgo } from "../../api/security";
import { subscribeToUserEvents } from "../../lib/socket";
import { API_BASE_URL } from "../../config";

const INK = "#1C1A17"; // QR Security ink (components/security/ui T.ink)
const BG = "#FBF8F3";
const RED = "#DC2626";

// Native state is read by polling: the service runs outside React.
function useGuardState(everyMs = 1500) {
  const [state, setState] = useState(() => SosGuard.getState());
  useEffect(() => {
    if (!SosGuard.available) return undefined;
    const t = setInterval(() => setState(SosGuard.getState()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return [state, () => setState(SosGuard.getState())];
}

function usePermissions() {
  const [perms, setPerms] = useState({ location: false, background: false, notifications: false });
  const check = async () => {
    try {
      const [fg, bg, notif] = await Promise.all([
        Location.getForegroundPermissionsAsync(),
        Location.getBackgroundPermissionsAsync(),
        Notifications.getPermissionsAsync(),
      ]);
      setPerms({ location: fg.status === "granted", background: bg.status === "granted", notifications: notif.status === "granted" });
    } catch {
      // keep the last known values
    }
  };
  useEffect(() => {
    check();
    // Coming back from the settings screen.
    const sub = AppState.addEventListener("change", (s) => s === "active" && check());
    return () => sub.remove();
  }, []);
  return [perms, check];
}

async function quickFix() {
  try {
    const pos = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      new Promise((resolve) => setTimeout(() => resolve(null), 8000)),
    ]);
    const p = pos || (await Location.getLastKnownPositionAsync());
    return p ? { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy } : {};
  } catch {
    return {};
  }
}

function SetupRow({ icon: Icon, title, ok, okText, fixText, onFix }) {
  return (
    <View style={styles.setupRow}>
      <View style={[styles.setupIcon, { backgroundColor: ok ? "#DCFCE7" : "#FEF3C7" }]}>
        <Icon size={16} color={ok ? "#15803D" : "#B45309"} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.small}>{ok ? okText : fixText}</Text>
      </View>
      {!ok && onFix ? (
        <Pressable hitSlop={8} onPress={onFix}>
          <Text style={{ fontSize: 12.5, fontWeight: "700", color: RED }}>Fix</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function SosScreen() {
  const { data, loading, refreshing, refresh, reload } = useLoad(() => securityApi.sosMe(), []);
  const [guard, readGuard] = useGuardState();
  const [perms, checkPerms] = usePermissions();
  const [busy, setBusy] = useState("");
  const recipients = data?.recipients || [];
  const trustedPhone = data?.trustedPhone || "";
  const active = data?.active || null;
  const nativeTracking = Boolean(active && guard.activeSosId === active.id);
  const on = guard.armed;

  // Keep the list in step with the service (sent, marked safe from the notification).
  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guard.state, guard.activeSosId]);

  // Fallback live sharing when the SOS was sent without the service (Expo Go, SOS not switched on).
  useLocationShare(Boolean(active) && !nativeTracking, (points) => securityApi.sosLocations(active.id, points), {
    everyMs: 10000,
    everyM: 0,
  });

  const run = async (key, fn) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      toast.error(e?.message || "That did not work. Please try again.");
    } finally {
      setBusy("");
      readGuard();
      checkPerms();
    }
  };

  const turnOn = () =>
    run("toggle", async () => {
      if (!SosGuard.available) throw new Error("Volume-button SOS needs the installed SMSPRO app (it does not run in Expo Go).");
      if (!recipients.length && !trustedPhone) throw new Error("Add a family member or a trusted person's number first — they are who SOS alerts.");
      await Notifications.requestPermissionsAsync().catch(() => null);
      const fg = await Location.requestForegroundPermissionsAsync();
      if (fg.status !== "granted") throw new Error("SOS needs your location. Allow location for SMSPRO and try again.");
      const bg = await Location.requestBackgroundPermissionsAsync().catch(() => ({ status: "denied" }));
      const { key } = await securityApi.sosArm();
      SosGuard.arm(API_BASE_URL, key);
      toast.success("SOS is on. Press a volume button 5 times quickly to alert your family.");
      if (bg.status !== "granted") {
        Alert.alert(
          "Allow location all the time",
          "So SOS can send your location when the app is closed, set SMSPRO's location permission to \"Allow all the time\".",
          [
            { text: "Later", style: "cancel" },
            { text: "Open settings", onPress: () => Linking.openSettings() },
          ],
        );
      } else if (!SosGuard.getState().ignoringBatteryOptimizations) {
        SosGuard.requestIgnoreBatteryOptimizations();
      }
    });

  const turnOff = () =>
    run("toggle", async () => {
      if (active) throw new Error("Tap \"I'm safe\" first, then turn SOS off.");
      SosGuard.disarm();
      await securityApi.sosDisarm().catch(() => null);
      toast.success("SOS is off on this phone");
    });

  const sendNow = () =>
    Alert.alert("Send SOS now?", `Your ${recipients.length ? "family" : "contacts"} will get an alert with your live location.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Send SOS",
        style: "destructive",
        onPress: () =>
          run("send", async () => {
            if (SosGuard.available && guard.armed) {
              SosGuard.triggerNow();
              toast.success("Sending SOS…");
              return;
            }
            await securityApi.sosTrigger({ ...(await quickFix()), trigger: "button" });
            toast.success("SOS sent to your family");
            reload();
          }),
      },
    ]);

  const markSafe = () =>
    run("safe", async () => {
      if (nativeTracking || guard.state === "sending") SosGuard.markSafe();
      if (active) await securityApi.resolveSos(active.id);
      toast.success("Marked safe. Your family has been told.");
      reload();
    });

  if (loading) {
    return (
      <Page title="SOS" backTo="/security" background={BG}>
        <Loader />
      </Page>
    );
  }

  const sending = guard.state === "sending" || guard.state === "countdown";
  const serverMismatch = on && data && !data.armedOnServer;

  return (
    <Page title="SOS" subtitle="Alert your family in an emergency" backTo="/security" refreshing={refreshing} onRefresh={refresh} background={BG}>
      {active || sending ? (
        <Card style={{ backgroundColor: "#FEF2F2", borderColor: "#FECACA", marginBottom: 14 }}>
          <View style={styles.row}>
            <View style={[styles.bigIcon, { backgroundColor: RED }]}>
              <Siren size={22} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: "#7F1D1D" }]}>
                {guard.state === "countdown" ? "SOS countdown…" : active ? "SOS active" : "Sending SOS…"}
              </Text>
              <Text style={[styles.small, { color: "#991B1B" }]}>
                {active
                  ? `Started ${timeAgo(active.startedAt)} · ${active.recipients} family member${active.recipients === 1 ? "" : "s"} alerted`
                  : "Getting your location and alerting your family."}
              </Text>
            </View>
          </View>
          {active?.lastLocation ? (
            <View style={{ marginTop: 12 }}>
              <TileMap key={active.id} trail={active.trail || []} position={active.lastLocation} height={200} />
            </View>
          ) : null}
          <PrimaryButton tone="#15803D" style={{ marginTop: 12 }} loading={busy === "safe"} title="I'm safe" onPress={markSafe} />
        </Card>
      ) : null}

      <Card style={{ marginBottom: 14 }}>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Volume-button SOS</Text>
            <Text style={styles.small}>
              {on ? "On — works even when the app is closed and the screen is locked." : "Off on this phone."}
            </Text>
          </View>
          <Switch value={on} disabled={busy === "toggle"} onValueChange={(v) => (v ? turnOn() : turnOff())} />
        </View>
        {serverMismatch ? (
          <Text style={[styles.small, { color: "#B45309", marginTop: 8 }]}>
            SOS was turned on on another phone, so it is paused here. Turn it off and on again to use this phone.
          </Text>
        ) : null}
        {guard.lastError && on ? <Text style={[styles.small, { color: RED, marginTop: 8 }]}>Last problem: {guard.lastError}</Text> : null}
        {!SosGuard.available ? (
          <Text style={[styles.small, { color: "#B45309", marginTop: 8 }]}>
            Volume-button SOS needs the installed Android app. The button below still works.
          </Text>
        ) : null}
      </Card>

      {!active && !sending ? (
        <Pressable onPress={sendNow} disabled={busy === "send"} style={({ pressed }) => [styles.sosBtn, pressed && { opacity: 0.85 }]}>
          <Siren size={30} color="#fff" />
          <Text style={styles.sosBtnText}>{busy === "send" ? "Sending…" : "Send SOS now"}</Text>
        </Pressable>
      ) : null}

      <Section title="How it works">
        <Card>
          {[
            "Press a volume button (up or down) 5 times quickly, or tap \"Send SOS\" on the \"SOS protection is on\" notification.",
            "Your phone vibrates and a 5-second countdown starts. Tap Cancel on the notification if it was a mistake.",
            "Your family members get an app alert and can follow you live until you tap \"I'm safe\". Your trusted person gets an SMS with your location.",
          ].map((t, i) => (
            <Text key={t} style={[styles.body, i && { marginTop: 6 }]}>
              {i + 1}. {t}
            </Text>
          ))}
          <Text style={[styles.small, { marginTop: 10 }]}>
            While music or a video is playing in another app, or during a call, the volume buttons belong to that app — use the
            button above instead.
          </Text>
        </Card>
      </Section>

      <Section title="Setup">
        <Card>
          <SetupRow
            icon={Users}
            title="Family members"
            ok={recipients.length > 0}
            okText={`${recipients.length} will be alerted`}
            fixText="Nobody to alert yet. Add family in QR Security."
            onFix={() => router.push("/security/family?add=1")}
          />
          <SetupRow
            icon={MapPin}
            title="Location: Allow all the time"
            ok={perms.background}
            okText="Location works when the app is closed"
            fixText={perms.location ? "Only while using the app. Set it to \"Allow all the time\"." : "Location is off for SMSPRO."}
            onFix={() => Linking.openSettings()}
          />
          <SetupRow
            icon={Bell}
            title="Notifications"
            ok={perms.notifications}
            okText="You'll see the countdown and the Cancel button"
            fixText="Turn on notifications to see the countdown and Cancel."
            onFix={() => Linking.openSettings()}
          />
          {SosGuard.available ? (
            <SetupRow
              icon={BatteryCharging}
              title="Battery: Unrestricted"
              ok={guard.ignoringBatteryOptimizations}
              okText="Android won't stop SOS in the background"
              fixText="Battery saver may stop SOS. On Xiaomi, Oppo, Vivo, Realme also turn on Autostart."
              onFix={() => SosGuard.requestIgnoreBatteryOptimizations()}
            />
          ) : null}
        </Card>
      </Section>

      {recipients.length || trustedPhone ? (
        <Section title="Who gets your SOS">
          {trustedPhone ? (
            <Card style={{ marginBottom: 8 }}>
              <Text style={styles.title}>+91 {trustedPhone}</Text>
              <Text style={styles.small}>Trusted person — gets an SMS with your location</Text>
            </Card>
          ) : null}
          {recipients.map((r) => (
            <Card key={r.userId} style={{ marginBottom: 8 }}>
              <Text style={styles.title}>{r.name}</Text>
              <Text style={styles.small}>{r.relation === "added you" ? "Added you to their family" : r.relation}</Text>
            </Card>
          ))}
        </Section>
      ) : null}
    </Page>
  );
}

// ---------- What a family member sees ----------

export function SosLiveScreen() {
  const { id } = useLocalSearchParams();
  const { data: sos, loading, reload, refreshing, refresh } = useLoad(() => securityApi.getSos(id), [id]);

  useEffect(() => {
    const t = setInterval(reload, 10000);
    const off = subscribeToUserEvents({
      "security:sos": (p) => {
        if (String(p?.sosId) === String(id)) reload();
      },
    });
    return () => {
      clearInterval(t);
      off();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (loading) {
    return (
      <Page title="SOS" backTo="/security" background={BG}>
        <Loader />
      </Page>
    );
  }
  if (!sos) {
    return (
      <Page title="SOS" backTo="/security" background={BG}>
        <EmptyState title="SOS not found" detail="It may have been removed, or it was not sent to you." />
      </Page>
    );
  }

  const name = sos.mine ? "You" : sos.person?.name || "Family member";
  const live = sos.status === "active";
  const pos = sos.lastLocation;

  return (
    <Page
      title={live ? `${name} needs help` : `${name} ${sos.mine ? "are" : "is"} safe`}
      subtitle={`SOS ${timeAgo(sos.startedAt)}`}
      backTo="/security"
      refreshing={refreshing}
      onRefresh={refresh}
      background={BG}
    >
      <Card style={live ? { backgroundColor: "#FEF2F2", borderColor: "#FECACA" } : { backgroundColor: "#F0FDF4", borderColor: "#BBF7D0" }}>
        <Text style={[styles.title, { color: live ? "#7F1D1D" : "#14532D" }]}>
          {live ? "🚨 SOS is active" : "✅ Marked safe"}
        </Text>
        <Text style={[styles.small, { color: live ? "#991B1B" : "#166534" }]}>
          {live
            ? pos?.at
              ? `Location updated ${timeAgo(pos.at)}${pos.accuracyM ? ` · within ${pos.accuracyM} m` : ""}`
              : "Waiting for their location…"
            : `Ended ${timeAgo(sos.resolvedAt)}`}
        </Text>
      </Card>

      {pos ? (
        <View style={{ marginTop: 12 }}>
          <TileMap key={sos.id || sos._id} trail={sos.trail || []} position={pos} height={300} />
        </View>
      ) : null}

      {!sos.mine ? (
        <View style={{ gap: 10, marginTop: 14 }}>
          {sos.person?.phone ? (
            <PrimaryButton
              tone={RED}
              title={`Call ${sos.person.name.split(" ")[0]}`}
              left={<Phone size={18} color="#fff" />}
              onPress={() => Linking.openURL(`tel:${sos.person.phone}`)}
            />
          ) : null}
          {sos.mapsLink ? (
            <PrimaryButton variant="dark" title="Open in Google Maps" left={<MapPin size={18} color="#fff" />} onPress={() => Linking.openURL(sos.mapsLink)} />
          ) : null}
          {live ? <PrimaryButton variant="outline" title="Call emergency (112)" onPress={() => Linking.openURL("tel:112")} /> : null}
        </View>
      ) : live ? (
        <PrimaryButton style={{ marginTop: 14 }} title="Open my SOS" onPress={() => router.replace("/security/sos")} />
      ) : null}
    </Page>
  );
}

// ---------- Banner on the QR Security home ----------

export function IncomingSosBanner() {
  const { data, reload } = useLoad(() => securityApi.sosIncoming(), [], { initial: [], silent: true });
  useEffect(() => subscribeToUserEvents({ "security:sos": () => reload() }), []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!data?.length) return null;
  return (
    <View style={{ gap: 8, marginBottom: 12 }}>
      {data.map((s) => (
        <Pressable key={s.id} onPress={() => router.push(`/security/sos/${s.id}`)} style={styles.incoming}>
          <Siren size={20} color="#fff" />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14, fontWeight: "800", color: "#fff" }}>{s.person?.name || "Family member"} sent an SOS</Text>
            <Text style={{ fontSize: 12, color: "#FEE2E2" }}>{`${timeAgo(s.startedAt)} · tap to see their live location`}</Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

// ---------- App-wide: alert on an incoming SOS, keep the service alive ----------

export function SosBinding({ enabled }) {
  useEffect(() => {
    if (!enabled) return undefined;
    SosGuard.ensureRunning();
    const sub = AppState.addEventListener("change", (s) => s === "active" && SosGuard.ensureRunning());
    const off = subscribeToUserEvents({
      "security:sos": (p) => {
        if (p?.type === "started") {
          Alert.alert(`🚨 SOS from ${p.name || "your family"}`, `${p.name || "A family member"} needs help.`, [
            { text: "Later", style: "cancel" },
            { text: "See location", onPress: () => router.push(`/security/sos/${p.sosId}`) },
          ]);
        } else if (p?.type === "resolved") {
          toast.success(`${p.name || "Your family member"} is safe`);
        }
      },
    });
    return () => {
      sub.remove();
      off();
    };
  }, [enabled]);
  return null;
}

const styles = StyleSheet.create({
  title: { fontSize: 15, fontWeight: "700", color: INK },
  small: { fontSize: 12, color: SLATE[500], marginTop: 3 },
  body: { fontSize: 13, color: SLATE[700], lineHeight: 19 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  bigIcon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  sosBtn: {
    backgroundColor: RED,
    borderRadius: 20,
    paddingVertical: 22,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginBottom: 4,
  },
  sosBtnText: { color: "#fff", fontSize: 18, fontWeight: "800" },
  setupRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 },
  setupIcon: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  incoming: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: RED, borderRadius: 16, padding: 14 },
});
