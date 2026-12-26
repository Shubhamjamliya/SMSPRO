// Web modules/security/pages/DriverLive.jsx: live map, trips with replay, and managing the driver.
import { useLocalSearchParams } from "expo-router";
import { BadgeCheck, Car, ChevronRight, Clock, Locate, Pause, Play, Route, Trash2, WifiOff } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { formatDateTime, formatDuration, formatKm, securityApi, timeAgo } from "../../api/security";
import { useAction, useLoad } from "../../components/kit";
import { Avatar, DriverStatus } from "../../components/security/parts";
import LiveMap from "../../components/security/LiveMap";
import { Bone, Button, Card, ConfirmSheet, DashedNote, ErrorState, Row, Rows, SecPage, Section, Sheet, T, Tx } from "../../components/security/ui";
import VehiclePicker from "../../components/security/VehiclePicker";
import { refreshSecurity } from "../../components/shell/securityStore";
import useFocusReload from "../../hooks/useFocusReload";
import useLatest from "../../hooks/useLatest";
import useNow from "../../hooks/useNow";
import { subscribeToSecurityLink } from "../../lib/socket";
import { goTo } from "../../navigation/back";

const STALE_MS = 2 * 60 * 1000;

export default function DriverLiveScreen() {
  const { linkId } = useLocalSearchParams();
  const { data, setData, error, refreshing, reload, refresh } = useLoad(
    async () => {
      const [live, sessions] = await Promise.all([securityApi.driverLive(linkId), securityApi.driverSessions(linkId)]);
      return { driver: live.driver, session: live.session, sessions, trail: live.trail || [], position: live.driver.lastLocation || null };
    },
    [linkId],
    { silent: true },
  );
  useFocusReload(reload);
  const now = useNow(20_000); // keeps "updated x ago" and the stale warning honest
  const [replay, setReplay] = useState(null); // { session, points }
  const [centre, setCentre] = useState(0);
  const [sheet, setSheet] = useState(""); // vehicles | revoke
  const [vehicles, setVehicles] = useState([]);
  const [picked, setPicked] = useState([]);
  const [busy, run] = useAction();
  const scrollRef = useRef(null);

  const onPosition = (p) =>
    setData((d) => d && ({ ...d, position: p, trail: p.stored ? [...d.trail, { lat: p.lat, lng: p.lng, at: p.at }] : d.trail }));
  const handlers = useLatest({ onPosition, reload });
  useEffect(
    () =>
      subscribeToSecurityLink(linkId, {
        "security:driver-position": (p) => handlers.current.onPosition(p),
        "security:duty-changed": () => handlers.current.reload(),
      }),
    [linkId, handlers],
  );

  if (error && !data) {
    return <SecPage title="Driver" backTo="/security/drivers" contentStyle={{ padding: 16 }}><ErrorState error={error} onRetry={reload} /></SecPage>;
  }
  if (!data) {
    return (
      <SecPage title="Loading…" backTo="/security/drivers" contentStyle={{ padding: 16, gap: 12 }}>
        <Bone style={{ height: 320, borderRadius: 22 }} />
        <Bone style={{ height: 96 }} />
      </SecPage>
    );
  }

  const { driver, session, sessions, trail, position } = data;
  const invited = driver.status === "invited";
  const lastAt = position?.at ? new Date(position.at).getTime() : 0;
  const stale = driver.onDuty && (!lastAt || now - lastAt > STALE_MS);
  const mapTrail = replay ? replay.points : trail;

  const openReplay = (s) =>
    run(async () => {
      setReplay(await securityApi.sessionRoute(s.id));
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    });
  const openVehicles = () => {
    setPicked(driver.vehicles.map((v) => v.id));
    setSheet("vehicles");
    securityApi.listAssets("vehicle").then(setVehicles).catch(() => {});
  };
  const update = (body, success) =>
    run(async () => {
      await securityApi.updateDriver(linkId, body);
      setSheet("");
      reload();
      refreshSecurity();
    }, { success });
  const revoke = () =>
    run(async () => {
      await securityApi.revokeDriver(linkId);
      refreshSecurity();
      goTo("/security/drivers");
    }, { success: "Driver removed. Location sharing has stopped." });

  return (
    <SecPage title={driver.driverName} subtitle={driver.vehicles.map((v) => v.label).join(", ") || "No vehicle linked"} backTo="/security/drivers" scrollRef={scrollRef} refreshing={refreshing} onRefresh={refresh}>
      {invited ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
          <Card style={{ alignItems: "center", padding: 24 }}>
            <Avatar name={driver.driverName} photoUrl={driver.photoUrl} size={72} />
            <Tx head s={17} w="700" style={{ marginTop: 12, textAlign: "center" }}>Waiting for {driver.driverName.split(" ")[0]} to accept</Tx>
            <Tx s={13} lh={1.625} c={T.soft} style={{ marginTop: 4, maxWidth: 300, textAlign: "center" }}>{"They haven't accepted yet. Nothing is tracked until they do."}</Tx>
          </Card>
        </View>
      ) : (
        <>
          <View style={{ marginHorizontal: 16, marginTop: 16 }}>
            <LiveMap key={`${centre}-${replay?.session?.id || "live"}`} trail={mapTrail} position={replay ? null : position} heading={position?.heading} follow={!replay} />
            {!replay && !mapTrail.length && !position ? (
              <View pointerEvents="none" style={styles.cover}>
                <Tx head s={15} w="700" style={{ textAlign: "center" }}>{driver.onDuty ? "Waiting for first location…" : "Off duty"}</Tx>
                <Tx s={12.5} c={T.soft} style={{ marginTop: 4, textAlign: "center" }}>{driver.onDuty ? "Their phone will send a location in a few seconds." : "You'll see them here live as soon as they start duty."}</Tx>
              </View>
            ) : null}
            {replay ? (
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setReplay(null)} style={[styles.onMap, { paddingHorizontal: 12, paddingVertical: 6 }]}><Tx s={12} w="600">← Back to live</Tx></Pressable>
            ) : (
              <View style={[styles.onMap, { paddingHorizontal: 10, paddingVertical: 4 }]}><DriverStatus driver={driver} /></View>
            )}
            {replay ? null : <Pressable accessibilityRole="button" accessibilityLabel="Recenter" onPress={() => setCentre((n) => n + 1)} style={styles.locate}><Locate size={18} color={T.ink} /></Pressable>}
          </View>

          <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
            {replay ? (
              <Card style={{ padding: 16 }}>
                <Tx s={14} w="700">Trip on {formatDateTime(replay.session.startedAt)}</Tx>
                <Tx s={12.5} c={T.soft} style={{ marginTop: 4 }}>{formatKm(replay.session.distanceM)} · {formatDuration(replay.session.startedAt, replay.session.endedAt)}</Tx>
              </Card>
            ) : (
              <Card style={{ flexDirection: "row" }}>
                {[
                  { icon: Clock, k: driver.onDuty ? "On duty for" : "Status", v: driver.onDuty && session ? formatDuration(session.startedAt) : "Off duty" },
                  { icon: Route, k: "Distance", v: session ? formatKm(session.distanceM) : "—" },
                  { icon: Car, k: "Vehicle", v: session?.vehicle?.label || "—" },
                ].map((s, i) => (
                  <View key={s.k} style={[{ flex: 1, alignItems: "center", padding: 12 }, i > 0 && { borderLeftWidth: 1, borderLeftColor: T.line }]}>
                    <s.icon size={15} color={T.goldDeep} />
                    <Tx s={14} w="700" numberOfLines={1} style={{ marginTop: 4 }}>{s.v}</Tx>
                    <Tx s={11} c={T.soft}>{s.k}</Tx>
                  </View>
                ))}
              </Card>
            )}
            {!replay && position?.at ? (
              <Line icon={stale ? WifiOff : null} color={stale ? "#bb4d00" : T.soft} strong={stale} style={{ marginTop: 8 }}>
                {stale ? `No update for ${timeAgo(position.at).replace(" ago", "")} — their screen may be locked or signal weak` : `Updated ${timeAgo(position.at)}`}
              </Line>
            ) : null}
            {driver.lastPassVerifiedAt ? <Line icon={BadgeCheck} iconColor="#008236" color={T.soft} style={{ marginTop: 4 }}>Pass last verified {timeAgo(driver.lastPassVerifiedAt)}</Line> : null}
          </View>

          <Section title="Recent trips" style={{ marginTop: 20 }}>
            {sessions.length ? (
              <Rows>
                {sessions.slice(0, 15).map((s) => (
                  <Row
                    key={s.id}
                    icon={Route}
                    tint={s.endedAt ? T.sand : "#DCFCE7"}
                    ink={s.endedAt ? T.goldDeep : "#166534"}
                    title={formatDateTime(s.startedAt)}
                    sub={[s.endedAt ? `${formatKm(s.distanceM)} · ${formatDuration(s.startedAt, s.endedAt)}` : "In progress", s.endReason === "stale" && "ended (went offline)", s.vehicle?.label].filter(Boolean).join(" · ")}
                    right={<ChevronRight size={16} color={T.soft} />}
                    onPress={() => openReplay(s)}
                  />
                ))}
              </Rows>
            ) : <DashedNote>No trips yet. Trips are kept for 30 days.</DashedNote>}
          </Section>
        </>
      )}

      <Section title="Manage" style={{ marginTop: 20 }}>
        <Rows>
          {invited ? null : <Row bare icon={Car} title="Vehicles they can drive" right={<Tx s={12.5} c={T.soft}>{driver.vehicles.length}</Tx>} onPress={openVehicles} />}
          {driver.status === "active" ? <Row bare icon={Pause} title="Suspend" onPress={() => update({ status: "suspended" }, "Suspended — they can't go on duty until you resume")} /> : null}
          {driver.status === "suspended" ? <Row bare icon={Play} title="Resume" onPress={() => update({ status: "active" }, "Resumed")} /> : null}
          <Row bare icon={Trash2} ink={T.red} title={invited ? "Cancel invite" : "Remove driver"} titleColor={T.red} onPress={() => setSheet("revoke")} />
        </Rows>
      </Section>

      <Sheet open={sheet === "vehicles"} onClose={() => setSheet("")} title="Vehicles they can drive" footer={<Button loading={busy} onPress={() => update({ vehicleAssetIds: picked }, "Vehicles updated")}>Save</Button>}>
        <VehiclePicker vehicles={vehicles} value={picked} onChange={setPicked} />
      </Sheet>
      <ConfirmSheet
        open={sheet === "revoke"}
        onClose={() => setSheet("")}
        title={invited ? "Cancel this invite?" : `Remove ${driver.driverName}?`}
        text="Location sharing stops immediately, their pass stops verifying, and they're unlinked from your vehicles. Past trips stay for 30 days."
        confirmLabel="Remove"
        tone="danger"
        loading={busy}
        onConfirm={revoke}
      />
    </SecPage>
  );
}

const Line = ({ icon: Icon, iconColor, color, strong, children, style }) => (
  <View style={[{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }, style]}>
    {Icon ? <Icon size={13} color={iconColor || color} /> : null}
    <Tx s={12} w={strong ? "600" : "400"} c={color} style={{ flexShrink: 1, textAlign: "center" }}>{children}</Tx>
  </View>
);

const styles = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", borderRadius: 22, padding: 24, backgroundColor: "rgba(251,248,243,0.85)" },
  onMap: { position: "absolute", left: 8, top: 8, borderRadius: 999, backgroundColor: "#fff", elevation: 2 },
  locate: { position: "absolute", right: 8, bottom: 12, width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "#fff", elevation: 2 },
});
