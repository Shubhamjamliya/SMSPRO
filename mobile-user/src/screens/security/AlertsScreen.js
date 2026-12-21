// Web modules/security/pages/Alerts.jsx. `?focus=<alert id>` opens one alert and scrolls to it.
import { router, useLocalSearchParams } from "expo-router";
import { Ban, BellOff, CheckCheck, CircleCheck, QrCode } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { formatDateTime, securityApi } from "../../api/security";
import { useAction, useLoad } from "../../components/kit";
import { AlertRow } from "../../components/security/parts";
import { Button, Empty, ErrorState, ListSkeleton, SecPage, Segmented, T, Tx } from "../../components/security/ui";
import { refreshSecurity, useSecurity } from "../../components/shell/securityStore";
import useFocusReload from "../../hooks/useFocusReload";
import useLatest from "../../hooks/useLatest";
import { goTo } from "../../navigation/back";

const FILTERS = [
  { value: "open", label: "Open" },
  { value: "", label: "All" },
  { value: "resolved", label: "Resolved" },
];
const CHANNELS = { push: "App", whatsapp: "WhatsApp", sms: "SMS" };

export default function AlertsScreen() {
  const { focus } = useLocalSearchParams();
  return <Alerts key={focus || ""} focusId={focus} />;
}

function Alerts({ focusId }) {
  const { alertTick } = useSecurity();
  const [filter, setFilter] = useState(focusId ? "" : "open");
  const [expanded, setExpanded] = useState(focusId);
  const [busyId, setBusyId] = useState("");
  const [readingAll, runReadAll] = useAction();
  const scrollRef = useRef(null);
  const listTop = useRef(0);
  const focusTop = useRef(null);
  const scrolledRef = useRef(false);
  const { data, setData, loading, refreshing, error, reload, refresh } = useLoad(() => securityApi.listAlerts({ status: filter || undefined, limit: 50 }), [filter], { silent: true });
  useFocusReload(reload);
  const reloadRef = useLatest(reload);
  useEffect(() => {
    if (alertTick) reloadRef.current();
  }, [alertTick, reloadRef]);

  const [, run] = useAction();
  const setStatus = (alert, status, quiet) => {
    setBusyId(alert.id);
    run(
      async () => {
        const updated = await securityApi.updateAlert(alert.id, status);
        setData((d) => d && ({
          ...d,
          unread: Math.max(0, (d.unread || 0) - (alert.status === "new" && status !== "new" ? 1 : 0)),
          alerts: d.alerts.map((x) => (x.id === alert.id ? { ...x, ...updated } : x)).filter((x) => filter !== "open" || ["new", "seen"].includes(x.status)),
        }));
        refreshSecurity();
      },
      { success: quiet ? undefined : status === "resolved" ? "Marked as resolved" : "Marked as spam — thanks, this helps stop abuse" },
    ).finally(() => setBusyId(""));
  };

  // Opening an alert from a notification marks it seen.
  const focused = focusId && data?.alerts.find((a) => a.id === focusId);
  const unseenFocus = focused?.status === "new" ? focused : null;
  const markRef = useLatest(() => unseenFocus && setStatus(unseenFocus, "seen", true));
  const unseenId = unseenFocus?.id;
  useEffect(() => {
    if (unseenId) markRef.current();
  }, [unseenId, markRef]);

  const scrollToFocus = () => {
    if (scrolledRef.current || focusTop.current == null) return;
    scrolledRef.current = true;
    setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, listTop.current + focusTop.current - 160), animated: true }), 150);
  };
  const open = (a) => {
    setExpanded((cur) => (cur === a.id ? null : a.id));
    if (a.status === "new") setStatus(a, "seen", true);
  };
  const readAll = () =>
    runReadAll(async () => {
      await securityApi.markAllSeen();
      reload();
      refreshSecurity();
    }, { success: "All caught up" });

  return (
    <SecPage
      nav
      title="Alerts"
      subtitle={data ? (data.unread ? `${data.unread} unread` : "All caught up") : " "}
      backTo="/security"
      scrollRef={scrollRef}
      refreshing={refreshing}
      onRefresh={refresh}
      right={data?.unread ? (
        <Pressable accessibilityRole="button" disabled={readingAll} onPress={readAll} style={{ height: 40, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: T.line, backgroundColor: "#fff" }}>
          <CheckCheck size={15} color={T.ink} />
          <Tx s={12.5} w="600">Read all</Tx>
        </Pressable>
      ) : null}
    >
      <View style={{ paddingHorizontal: 16, paddingTop: 12 }}><Segmented value={filter} onChange={setFilter} options={FILTERS} /></View>
      <View onLayout={(e) => { listTop.current = e.nativeEvent.layout.y; }} style={{ gap: 10, paddingHorizontal: 16, paddingTop: 12 }}>
        {error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : !data || loading ? (
          <ListSkeleton rows={4} />
        ) : !data.alerts.length ? (
          <Empty
            icon={BellOff}
            title={filter === "open" ? "No open alerts" : "No alerts yet"}
            text="When someone scans one of your QRs and sends an alert, you'll get a notification and it will appear here."
            action={<Button variant="outline" size="sm" icon={QrCode} onPress={() => goTo("/security/tags")}>View my tags</Button>}
          />
        ) : (
          data.alerts.map((a) => (
            <View key={a.id} onLayout={a.id === focusId ? (e) => { focusTop.current = e.nativeEvent.layout.y; scrollToFocus(); } : undefined}>
              <AlertRow alert={a} focused={a.id === focusId} onPress={() => open(a)}>
                {expanded === a.id ? (
                  <View style={{ gap: 12 }}>
                    <View style={{ borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: T.cream }}>
                      <Tx s={12} c={T.soft}><Tx s={12} w="600">{a.alertNo}</Tx> · {formatDateTime(a.createdAt)}</Tx>
                      <Tx s={12} c={T.soft} style={{ marginTop: 4 }}>
                        Sent via: {Object.entries(a.channels || {}).filter(([, c]) => c?.status === "sent").map(([k]) => CHANNELS[k]).filter(Boolean).join(", ") || "in-app"}
                      </Tx>
                    </View>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                      {a.status !== "resolved" ? <Button size="sm" icon={CircleCheck} loading={busyId === a.id} onPress={() => setStatus(a, "resolved")}>Resolved</Button> : null}
                      <Button size="sm" variant="outline" onPress={() => router.push(`/security/tags/${a.assetId}`)}>Open tag</Button>
                      {a.status !== "spam" ? <Button size="sm" variant="ghost" icon={Ban} disabled={busyId === a.id} onPress={() => setStatus(a, "spam")}>Spam</Button> : null}
                    </View>
                  </View>
                ) : null}
              </AlertRow>
            </View>
          ))
        )}
      </View>
    </SecPage>
  );
}
