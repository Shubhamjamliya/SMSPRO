// Web modules/security/pages/FamilyLive.jsx
import { useLocalSearchParams } from "expo-router";
import { Clock, Locate, MapPin, Trash2, WifiOff } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { securityApi, timeAgo } from "../../api/security";
import { openUrl } from "../../components/construction/follow";
import { useAction, useLoad } from "../../components/kit";
import { GROUPS, relationLabel } from "../../components/security/groups";
import { Avatar } from "../../components/security/parts";
import LiveMap from "../../components/security/LiveMap";
import { Bone, Button, Card, ConfirmSheet, ErrorState, SecPage, StatusPill, T, Tx } from "../../components/security/ui";
import useFocusReload from "../../hooks/useFocusReload";
import useLatest from "../../hooks/useLatest";
import useNow from "../../hooks/useNow";
import { subscribeToSecurityLink } from "../../lib/socket";
import { goTo } from "../../navigation/back";

const STALE_MS = 3 * 60 * 1000;

export default function FamilyLiveScreen({ group }) {
  const { linkId } = useLocalSearchParams();
  const back = `/security/${group}`;
  const { data: member, setData, error, refreshing, reload, refresh } = useLoad(() => securityApi.familyMember(linkId), [linkId], { silent: true });
  useFocusReload(reload);
  const now = useNow(20_000);
  const [centre, setCentre] = useState(0);
  const [removing, setRemoving] = useState(false);
  const [busy, run] = useAction();
  const handlers = useLatest({
    onPosition: (p) => setData((m) => m && { ...m, lastLocation: p }),
    onUpdate: (p) => (p.ended ? goTo(back) : reload()),
  });
  useEffect(
    () =>
      subscribeToSecurityLink(linkId, {
        "security:family-position": (p) => handlers.current.onPosition(p),
        "security:family-update": (p) => handlers.current.onUpdate(p),
      }),
    [linkId, handlers],
  );
  const remove = () =>
    run(async () => {
      await securityApi.removeFamilyMember(linkId);
      setRemoving(false);
      goTo(back);
    }, { success: "Removed — location sharing stopped" });

  const position = member?.lastLocation;
  const stale = !position?.at || now - new Date(position.at).getTime() > STALE_MS;

  return (
    <SecPage title={member?.name || GROUPS[group].title} subtitle={member ? relationLabel(member.relation) : ""} backTo={back} refreshing={refreshing} onRefresh={refresh} contentStyle={{ gap: 12, paddingHorizontal: 16, paddingTop: 16 }}>
      {error && !member ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !member ? (
        <Bone style={{ height: 320, borderRadius: 22 }} />
      ) : (
        <>
          {member.sharing ? (
            <View>
              <LiveMap key={centre} position={position} heading={position?.heading} height={340} />
              {position ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Centre on location" onPress={() => setCentre((n) => n + 1)} style={{ position: "absolute", right: 12, top: 12, width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "#fff", elevation: 4 }}>
                  <Locate size={18} color={T.ink} />
                </Pressable>
              ) : null}
            </View>
          ) : (
            <Card style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16 }}>
              <WifiOff size={18} color={T.soft} />
              <Tx s={13} style={{ flex: 1 }}>{member.name} has paused location sharing.</Tx>
            </Card>
          )}

          <Card style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16 }}>
            <Avatar name={member.name} photoUrl={member.photoUrl} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Tx s={15} w="700" numberOfLines={1}>{member.name}</Tx>
              <View style={{ marginTop: 4 }}>
                {!member.sharing ? <StatusPill>Sharing paused</StatusPill> : !position ? <StatusPill>Waiting for location</StatusPill> : stale ? <StatusPill tone="warn">{`Last seen ${timeAgo(position.at)}`}</StatusPill> : <StatusPill tone="live">{`Live · ${timeAgo(position.at)}`}</StatusPill>}
              </View>
            </View>
            {position ? (
              <Pressable accessibilityRole="link" onPress={() => openUrl(`https://www.google.com/maps?q=${position.lat},${position.lng}`)} style={{ height: 40, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, borderRadius: 999, backgroundColor: T.ink }}>
                <MapPin size={15} color="#fff" />
                <Tx s={13} w="600" c="#fff">Open map</Tx>
              </Pressable>
            ) : null}
          </Card>

          {stale && member.sharing && position ? (
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
              <Clock size={13} color={T.soft} style={{ marginTop: 2 }} />
              <Tx s={12} lh={1.375} c={T.soft} style={{ flex: 1 }}>Location updates only while {member.name} has the app open. This is their last known position.</Tx>
            </View>
          ) : null}
          {member.privateNote ? (
            <Card style={{ padding: 16 }}>
              <Tx s={12} w="700" c={T.soft} style={{ letterSpacing: 0.6, textTransform: "uppercase" }}>Your private note</Tx>
              <Tx s={13.5} lh={1.375} style={{ marginTop: 4 }}>{member.privateNote}</Tx>
            </Card>
          ) : null}
          <Button variant="ghost" color={T.red} icon={Trash2} onPress={() => setRemoving(true)}>Remove</Button>
        </>
      )}
      <ConfirmSheet open={removing} onClose={() => setRemoving(false)} title="Remove this person?" text="You will no longer see their location." confirmLabel="Remove" tone="danger" loading={busy} onConfirm={remove} />
    </SecPage>
  );
}
