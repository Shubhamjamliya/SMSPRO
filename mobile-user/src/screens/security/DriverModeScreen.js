// Web modules/security/pages/DriverMode.jsx: the driver's own side - requests, duty and the pass.
// Old invite links (?code=…) are not ported: the web app no longer creates them.
import * as Location from "expo-location";
import { router } from "expo-router";
import { Car, Check, Eye, IdCard, LogOut, MapPin, Power, QrCode, ShieldCheck, Signal, X } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { securityApi, timeAgo } from "../../api/security";
import { useAction, useLoad } from "../../components/kit";
import { Consent } from "../../components/security/parts";
import { Button, Card, CheckBox, ChoiceChips, ConfirmSheet, Empty, ErrorState, ListSkeleton, LiveDot, SecPage, T, Tx } from "../../components/security/ui";
import { refreshSecurity, useSecurity } from "../../components/shell/securityStore";
import { toast } from "../../components/ui";
import useFocusReload from "../../hooks/useFocusReload";
import useLatest from "../../hooks/useLatest";
import useLocationShare from "../../hooks/useLocationShare";
import useNow from "../../hooks/useNow";
import { subscribeToUserEvents } from "../../lib/socket";
import { KEYS, store } from "../../storage";

const CONSENT = [
  { icon: MapPin, text: "Your live location is shared with this employer only while you are on duty." },
  { icon: Eye, text: "A banner is always shown on your screen while sharing is on." },
  { icon: Power, text: "You can end duty or leave at any time. Trips are deleted after 30 days." },
];

/** Location first, so the owner is only told "on duty" when the phone can share it. */
async function checkLocation() {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== "granted") throw new Error("Please allow location access to go on duty.");
  const fix = Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  const tooLong = new Promise((_, reject) => setTimeout(reject, 15_000));
  await Promise.race([fix, tooLong]).catch(() => {
    throw new Error("Couldn't get your location. Try again outdoors.");
  });
}

export default function DriverModeScreen() {
  const { data, refreshing, error, reload, refresh } = useLoad(() => securityApi.myLinks(), [], { silent: true });
  useFocusReload(reload);
  const { driverTick } = useSecurity();
  useNow(30_000);
  const [busyId, setBusyId] = useState("");
  const [leaving, setLeaving] = useState(null);
  const [, run] = useAction();

  const links = data?.links || [];
  const onDuty = links.find((l) => l.onDuty);
  const tracker = useLocationShare(Boolean(onDuty), securityApi.sendLocations, { everyMs: 5000, everyM: 20, bufferKey: KEYS.dutyBuffer });

  const reloadRef = useLatest(reload);
  const stopped = tracker.status === "stopped"; // the server ended the duty
  useEffect(() => {
    if (driverTick || stopped) reloadRef.current();
  }, [driverTick, stopped, reloadRef]);
  useEffect(
    () =>
      subscribeToUserEvents({
        "security:link-ended": () => {
          toast("Your employer removed you. Location sharing has stopped.");
          reloadRef.current();
        },
      }),
    [reloadRef],
  );

  const act = (id, fn, success) => {
    setBusyId(id);
    run(async () => {
      await fn();
      refreshSecurity();
      await reload();
    }, { success }).finally(() => setBusyId(""));
  };
  const leave = () =>
    act("leave", async () => {
      await securityApi.exitLink(leaving.id);
      setLeaving(null);
    }, leaving.status === "invited" ? "Invite declined" : "You've left. Nothing is shared anymore.");
  const declining = leaving?.status === "invited";

  return (
    <SecPage
      title="Driver mode"
      subtitle="For drivers employed through QR Security"
      backTo="/security"
      refreshing={refreshing}
      onRefresh={refresh}
      banner={onDuty ? <SharingBanner tracker={tracker} owner={onDuty.owner?.name} /> : null}
      contentStyle={{ gap: 12, paddingHorizontal: 16, paddingTop: 16 }}
    >
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data ? (
        <ListSkeleton rows={2} />
      ) : !links.length ? (
        <Empty icon={IdCard} title="No driver requests yet" text="Show your personal QR (or its 12-character code) to your employer. When they add you, the request appears here for you to accept." />
      ) : (
        links.map((link) =>
          link.status === "invited" ? (
            <Request
              key={link.id}
              link={link}
              busy={busyId === link.id}
              onDecline={() => setLeaving(link)}
              onAccept={() => act(link.id, () => securityApi.acceptLink(link.id, data.consentVersion), "You're linked. Start duty whenever you begin driving.")}
            />
          ) : (
            <Employer
              key={link.id}
              link={link}
              otherDuty={Boolean(onDuty)}
              busy={busyId === link.id}
              onLeave={() => setLeaving(link)}
              onStart={(vehicleId) =>
                act(link.id, async () => {
                  await checkLocation();
                  await securityApi.startDuty(link.id, vehicleId);
                }, "You're on duty")}
              onStop={() =>
                act(link.id, async () => {
                  await securityApi.stopDuty();
                  // Positions of this duty must not be added to the next one.
                  store.remove(KEYS.dutyBuffer);
                }, "Off duty. Location sharing stopped.")}
            />
          ),
        )
      )}
      <ConfirmSheet
        open={Boolean(leaving)}
        onClose={() => setLeaving(null)}
        title={declining ? "Decline this invite?" : "Leave this employer?"}
        text={declining ? "Your employer will be told you declined. Nothing is shared." : "Location sharing stops immediately and your pass stops working. Your employer will be told."}
        confirmLabel={declining ? "Decline" : "Leave"}
        tone="danger"
        loading={busyId === "leave"}
        onConfirm={leave}
      />
    </SecPage>
  );
}

/** Always visible while the location is shared. */
function SharingBanner({ tracker, owner }) {
  const failed = tracker.status === "error";
  const detail = failed
    ? tracker.error
    : tracker.lastSentAt
      ? [`Last sent ${timeAgo(tracker.lastSentAt)}`, tracker.accuracy && `±${tracker.accuracy} m`, tracker.buffered && `${tracker.buffered} waiting for signal`].filter(Boolean).join(" · ")
      : "Finding your location…";
  return (
    <View style={{ marginHorizontal: 16, marginTop: 12, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: failed ? "#92400E" : "#166534", elevation: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <LiveDot size={12} color="#7bf1a8" ring="#7bf1a8" />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Tx s={13.5} w="700" c="#fff">{failed ? "On duty — location not reaching your employer" : `Sharing location with ${owner || "your employer"}'s family`}</Tx>
          <Tx s={11.5} c="rgba(255,255,255,0.8)">{detail}</Tx>
        </View>
        <Signal size={18} color="rgba(255,255,255,0.8)" />
      </View>
      <Tx s={11} c="rgba(255,255,255,0.7)" style={{ marginTop: 8 }}>Keep this screen open while driving — phones pause location when the screen locks.</Tx>
    </View>
  );
}

function Request({ link, busy, onAccept, onDecline }) {
  const [agreed, setAgreed] = useState(false);
  return (
    <Card style={{ padding: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: "#EDE6F6" }}><IdCard size={22} color="#5B3E96" /></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Tx head s={15.5} w="700">{link.owner?.name} added you as their driver</Tx>
          {link.vehicles.length ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Car size={12} color={T.soft} />
              <Tx s={12.5} c={T.soft} style={{ flex: 1 }}>{link.vehicles.map((v) => v.label).join(", ")}</Tx>
            </View>
          ) : null}
        </View>
      </View>
      <Consent points={CONSENT} style={{ marginTop: 16 }} />
      <CheckBox checked={agreed} icon={Check} onPress={() => setAgreed((a) => !a)} style={{ marginTop: 12 }}><Tx s={13} lh={1.375}>{"I agree to share my location with this employer while I'm on duty."}</Tx></CheckBox>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
        <Button variant="outline" icon={X} style={{ flex: 1 }} onPress={onDecline}>Decline</Button>
        <Button icon={Check} style={{ flex: 1 }} disabled={!agreed} loading={busy} onPress={onAccept}>Accept</Button>
      </View>
    </Card>
  );
}

function Employer({ link, otherDuty, busy, onLeave, onStart, onStop }) {
  const [vehicleId, setVehicleId] = useState(link.vehicles.length === 1 ? link.vehicles[0].id : null);
  const active = link.status === "active";
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16 }}>
        <View style={{ width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: link.onDuty ? "#DCFCE7" : T.sand }}><ShieldCheck size={22} color={link.onDuty ? "#166534" : T.goldDeep} /></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Tx head s={15.5} w="700">Driving for {link.owner?.name}</Tx>
          <Tx s={12.5} c={T.soft}>{link.status === "suspended" ? "Suspended by your employer" : link.onDuty ? "On duty" : "Off duty"}</Tx>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Leave" hitSlop={6} onPress={onLeave} style={{ padding: 8 }}><LogOut size={17} color={T.soft} /></Pressable>
      </View>
      {active && !link.onDuty && link.vehicles.length > 1 ? (
        <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
          <Tx s={12.5} w="600" style={{ marginBottom: 8 }}>Which vehicle today?</Tx>
          <ChoiceChips value={vehicleId} onChange={setVehicleId} options={link.vehicles.map((v) => ({ value: v.id, label: v.label, icon: Car }))} />
        </View>
      ) : null}
      <View style={{ flexDirection: "row", gap: 8, borderTopWidth: 1, borderTopColor: T.line, padding: 12 }}>
        <Button variant="outline" icon={QrCode} style={{ flex: 1 }} disabled={!active} onPress={() => router.push(`/security/driver/pass/${link.id}`)}>My pass</Button>
        {link.onDuty ? (
          <Button variant="danger" icon={Power} style={{ flex: 1 }} loading={busy} onPress={onStop}>End duty</Button>
        ) : (
          <Button icon={Power} style={{ flex: 1 }} disabled={!active || otherDuty} loading={busy} onPress={() => onStart(vehicleId)}>Start duty</Button>
        )}
      </View>
      {link.onDuty && link.lastLocation?.at ? <Tx s={11.5} c={T.soft} style={{ paddingHorizontal: 16, paddingBottom: 12, textAlign: "center" }}>Your employer last received your location {timeAgo(link.lastLocation.at)}</Tx> : null}
    </Card>
  );
}
