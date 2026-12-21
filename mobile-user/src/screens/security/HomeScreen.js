// Web modules/security/pages/Home.jsx
import { router } from "expo-router";
import { ArrowLeft, Bell, Briefcase, Car, ChevronRight, Download, GraduationCap, IdCard, Lock, Package, Printer, ScanLine, Siren, Users } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { securityApi, tagUnderReview } from "../../api/security";
import { useAction } from "../../components/kit";
import { AlertRow } from "../../components/security/parts";
import RegisterSelf from "../../components/security/RegisterSelf";
import { CARD_SHADOW, Bone, Card, ErrorState, Hero, HeroBadge, LiveDot, QrImage, QrUnderReview, RoundButton, Rows, SecPage, Section, T, Tx } from "../../components/security/ui";
import { refreshSecurity, useSecurity } from "../../components/shell/securityStore";
import useFocusReload from "../../hooks/useFocusReload";
import { goTo } from "../../navigation/back";
import { IncomingSosBanner } from "./SosScreens";

const PROTECT = [
  { key: "vehicle", label: "Vehicle", sub: "Car, bike, scooter", icon: Car, tint: "#E6EEF7", ink: "#1F4E85", to: "/security/tags/new?type=vehicle" },
  { key: "person", label: "Family", sub: "Child, elder", icon: Users, tint: "#FBEADF", ink: "#9A4A16", to: "/security/family" },
  { key: "school", label: "School", sub: "Students, teachers", icon: GraduationCap, tint: "#E6EEF7", ink: "#1F4E85", to: "/security/school?add=1" },
  { key: "office", label: "Office", sub: "Team, colleagues", icon: Briefcase, tint: "#EDE6F6", ink: "#5B3E96", to: "/security/office?add=1" },
  { key: "drivers", label: "Driver", sub: "Your hired driver", icon: IdCard, tint: "#EDE6F6", ink: "#5B3E96", to: "/security/drivers?invite=1" },
  { key: "item", label: "Item", sub: "Pet, bag, keys", icon: Package, tint: "#E7F2EA", ink: "#2C6B40", to: "/security/tags/new?type=item" },
];
const STEPS = [
  { icon: Printer, title: "Get a Shuzox QR", text: "Each printed QR can be linked to one thing: your bag, car or child." },
  { icon: ScanLine, title: "Scan & link", text: "Scan it here, fill in the details, and stick it on. You can edit the details later." },
  { icon: Bell, title: "Anyone can help", text: "Whoever scans it sees your details and can call you. You're notified with their location." },
];

export default function SecurityHomeScreen() {
  const { overview, loading, error, unread } = useSecurity();
  const [refreshing, setRefreshing] = useState(false);
  useFocusReload(refreshSecurity);
  const counts = overview?.counts || {};
  const asDriver = overview?.asDriver || {};
  const requests = asDriver.pendingRequests || 0;
  const refresh = async () => {
    setRefreshing(true);
    await refreshSecurity();
    setRefreshing(false);
  };

  return (
    <SecPage nav header={null} backTo="/" refreshing={refreshing} onRefresh={refresh}>
      <View style={styles.head}>
        <RoundButton icon={ArrowLeft} label="All services" onPress={() => goTo("/")} shadow />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Tx s={11} w="600" c={T.goldDeep} style={{ letterSpacing: 1.98 }}>SMSPRO</Tx>
          <Tx head s={22} w="800" lh={1.1} style={{ letterSpacing: -0.55 }}>QR Security</Tx>
        </View>
      </View>

      <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
        {overview?.self ? <PersonalQr self={overview.self} /> : overview ? <RegisterSelf request={overview.selfRequest} /> : loading ? <Bone style={{ height: 210, borderRadius: 26 }} /> : error ? <ErrorState error={error} onRetry={refreshSecurity} /> : null}
      </View>

      {requests || asDriver.employers ? (
        <Strip
          icon={IdCard}
          bg="#EDE6F6"
          fg="#3B2766"
          dot="#5B3E96"
          title={requests ? `${requests} driver request${requests > 1 ? "s" : ""}` : "Driver mode"}
          text={requests ? "Someone wants to add you as their driver. Tap to accept or decline." : "Start duty and show your verified pass."}
          onPress={() => router.push("/security/driver")}
        />
      ) : null}
      {unread > 0 ? (
        <Strip icon={Siren} bg="#FEE2E2" fg="#7F1D1D" dot="#e7000b" title={`${unread} new alert${unread > 1 ? "s" : ""}`} text="Someone scanned your QR. Tap to see." onPress={() => goTo("/security/alerts")} />
      ) : null}

      {/* SOS (app only, from the team's main branch) */}
      <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
        <IncomingSosBanner />
      </View>
      <Strip icon={Siren} bg="#FEF2F2" fg="#7F1D1D" dot="#DC2626" title="SOS" text="Hold both volume buttons for 3 seconds to alert your family with your live location." onPress={() => router.push("/security/sos")} />

      <Section title="Protect something" style={{ marginTop: 24 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {PROTECT.map((p) => (
            <Pressable key={p.key} accessibilityRole="button" accessibilityLabel={p.label} onPress={() => router.push(p.to)} style={({ pressed }) => [styles.tile, pressed && { transform: [{ scale: 0.98 }] }]}>
              <View style={[styles.tileIcon, { backgroundColor: p.tint }]}><p.icon size={21} color={p.ink} /></View>
              <Tx s={15} w="700" head style={{ marginTop: 12 }}>{p.label}</Tx>
              <Tx s={12} c={T.soft}>{p.sub}</Tx>
              {counts[p.key] ? (
                <View style={styles.count}><Tx s={11} w="700">{counts[p.key]}</Tx></View>
              ) : (
                <Tx s={18} w="400" lh={1} c={T.goldDeep} style={{ position: "absolute", right: 12, top: 12 }}>+</Tx>
              )}
            </Pressable>
          ))}
        </View>
        {counts.driversOnDuty ? (
          <Card onPress={() => goTo("/security/drivers")} style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 10, padding: 14 }}>
            <LiveDot />
            <Tx s={13.5} w="600" style={{ flex: 1 }}>{counts.driversOnDuty} driver{counts.driversOnDuty > 1 ? "s" : ""} on duty now</Tx>
            <Tx s={12.5} w="600" c={T.goldDeep}>See live</Tx>
          </Card>
        ) : null}
      </Section>

      {overview?.recentAlerts?.length ? (
        <Section title="Recent alerts" style={{ marginTop: 24 }} action={<Pressable accessibilityRole="button" hitSlop={10} onPress={() => goTo("/security/alerts")}><Tx s={13} w="600" c={T.goldDeep}>See all</Tx></Pressable>}>
          <View style={{ gap: 8 }}>
            {overview.recentAlerts.slice(0, 3).map((a) => <AlertRow key={a.id} alert={a} compact onPress={() => router.push(`/security/alerts?focus=${a.id}`)} />)}
          </View>
        </Section>
      ) : null}

      <Section title="How it works" style={{ marginTop: 24 }}>
        <Rows>
          {STEPS.map((s, i) => (
            <View key={s.title} style={{ flexDirection: "row", gap: 12, padding: 16 }}>
              <View style={styles.step}><Tx s={13} w="700" c={T.goldDeep}>{i + 1}</Tx></View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <s.icon size={15} color={T.goldDeep} />
                  <Tx s={14} w="700">{s.title}</Tx>
                </View>
                <Tx s={12.5} lh={1.625} c={T.soft} style={{ marginTop: 2 }}>{s.text}</Tx>
              </View>
            </View>
          ))}
        </Rows>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 12 }}>
          <Lock size={12} color={T.soft} />
          <Tx s={11.5} c={T.soft}>Your QR holds no personal data — just a private link.</Tx>
        </View>
      </Section>
    </SecPage>
  );
}

function PersonalQr({ self }) {
  const [busy, run] = useAction();
  const inReview = tagUnderReview(self.tag);
  const open = () => router.push(`/security/tags/${self.id}`);
  const download = () =>
    run(() => securityApi.downloadSticker(self.id, "card", `my-qr-${self.assetNo}.pdf`), { success: "Print, cut and keep it in your wallet", errorFallback: "Could not download the card" });
  return (
    <Hero>
      <View style={{ flex: 1, minWidth: 0 }}>
        <HeroBadge />
        <Tx head s={22} w="700" lh={1.25} c="#fff" numberOfLines={1} style={{ marginTop: 12 }}>{self.label}</Tx>
        {inReview ? (
          <Tx s={12} lh={1.375} c="rgba(255,255,255,0.6)" style={{ marginTop: 8 }}>
            {self.tag?.review?.status === "rejected" ? "Your QR was not approved. Contact support for help." : "Your QR is under review. We'll notify you once it's approved — then you can download your wallet card."}
          </Tx>
        ) : (
          <>
            <Tx s={13} mono c="rgba(255,255,255,0.7)" style={{ marginTop: 4, letterSpacing: 0.65 }}>{self.tag?.displayCode}</Tx>
            <Tx s={12} lh={1.375} c="rgba(255,255,255,0.6)" style={{ marginTop: 8 }}>Keep it in your wallet. If something happens, anyone can alert your family.</Tx>
          </>
        )}
        <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
          {inReview ? null : (
            <Pressable accessibilityRole="button" disabled={busy} onPress={download} style={[styles.heroButton, { backgroundColor: "#E8C27A" }, busy && { opacity: 0.6 }]}>
              <Download size={14} color={T.ink} />
              <Tx s={12.5} w="600">{busy ? "Preparing…" : "Wallet card"}</Tx>
            </Pressable>
          )}
          <Pressable accessibilityRole="button" onPress={open} style={[styles.heroButton, { gap: 4, backgroundColor: "rgba(255,255,255,0.1)" }]}>
            <Tx s={12.5} w="600" c="#fff">Manage</Tx>
            <ChevronRight size={14} color="#fff" />
          </Pressable>
        </View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Open my QR" onPress={open}>
        {inReview ? <QrUnderReview tag={self.tag} size={118} dark /> : <QrImage svg={self.tag?.qrSvg} size={118} dim={self.tag?.status === "paused"} />}
      </Pressable>
    </Hero>
  );
}

function Strip({ icon: Icon, bg, fg, dot, title, text, onPress }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.strip, { backgroundColor: bg }]}>
      <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: dot }}><Icon size={19} color="#fff" /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Tx s={14} w="700" c={fg}>{title}</Tx>
        <Tx s={12} c={fg} style={{ opacity: 0.8 }}>{text}</Tx>
      </View>
      <ChevronRight size={18} color={fg} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  heroButton: { height: 36, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, paddingHorizontal: 14 },
  strip: { flexDirection: "row", alignItems: "center", gap: 12, marginHorizontal: 16, marginTop: 12, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 12 },
  tile: { flexGrow: 1, flexBasis: "45%", borderRadius: 20, borderWidth: 1, borderColor: T.line, backgroundColor: "#fff", padding: 16, ...CARD_SHADOW },
  tileIcon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  count: { position: "absolute", right: 12, top: 12, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: T.sand },
  step: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: T.sand },
});
