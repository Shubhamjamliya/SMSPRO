// Rows and pickers shared by the QR Security pages (web security/components/*.jsx).
import * as ImagePicker from "expo-image-picker";
import { Camera, ChevronRight, CreditCard, Grid3x3, MapPin, QrCode, Siren, StickyNote, X } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { assetSubtitle, securityApi, tagUnderReview, timeAgo } from "../../api/security";
import { openUrl } from "../construction/follow";
import { useAction } from "../kit";
import { AppImage, resolveMediaUrl, toast } from "../ui";
import { CARD_SHADOW, Card, SEVERITY, SeverityPill, StatusPill, T, Tx, TypeIcon } from "./ui";

/** One alert. Unread ones carry a stripe in the colour of their severity. */
export function AlertRow({ alert, onPress, compact, focused, children }) {
  const sev = SEVERITY[alert.severity] || SEVERITY.low;
  const unread = alert.status === "new";
  return (
    <View style={[styles.alert, focused && { borderColor: sev.dot, boxShadow: `0px 0px 0px 3px ${sev.bg}` }]}>
      {unread ? <View style={[styles.stripe, { backgroundColor: sev.dot }]} /> : null}
      <Pressable accessibilityRole="button" onPress={onPress} style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, padding: 14 }}>
        <TypeIcon asset={{ type: alert.assetType }} size={40} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Tx s={14} w={unread ? "700" : "600"} numberOfLines={1}>{alert.reasonLabel}</Tx>
          <Tx s={12.5} c={T.soft} numberOfLines={1} style={{ marginTop: 2 }}>{alert.assetLabel || "Your tag"} · {timeAgo(alert.createdAt)}</Tx>
          {!compact && (alert.kind === "emergency" || alert.location?.mapUrl) ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", columnGap: 4 }}>
          {alert.kind === "emergency" ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2, backgroundColor: "#e7000b" }}>
              <Siren size={12} color="#fff" />
              <Tx s={11} w="700" c="#fff">Emergency</Tx>
            </View>
          ) : null}
          {alert.location?.mapUrl ? (
            <Pressable accessibilityRole="link" hitSlop={6} onPress={() => openUrl(alert.location.mapUrl)} style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 8 }}>
              <MapPin size={13} color={T.goldDeep} />
              <Tx s={12.5} w="600" c={T.goldDeep}>{alert.trailPoints > 1 ? "Latest location (live)" : "Where they were"}</Tx>
            </Pressable>
          ) : null}
            </View>
          ) : null}
          {!compact && alert.note ? <View style={styles.note}><Tx s={13} lh={1.375}>“{alert.note}”</Tx></View> : null}
          {!compact && alert.photoUrl ? (
            <Pressable accessibilityRole="imagebutton" accessibilityLabel="Photo sent with the alert" onPress={() => openUrl(resolveMediaUrl(alert.photoUrl))} style={{ alignSelf: "flex-start", marginTop: 8 }}>
              <AppImage src={alert.photoUrl} width={300} placeholderType="none" contentFit="cover" style={{ width: 96, height: 96, borderRadius: 14 }} />
            </Pressable>
          ) : null}
          {!compact ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
              <SeverityPill severity={alert.severity} />
              {alert.status === "resolved" ? <View style={[styles.state, { backgroundColor: "#dcfce7" }]}><Tx s={11} w="600" c="#016630">Resolved</Tx></View> : null}
              {alert.status === "spam" ? <View style={[styles.state, { backgroundColor: "#f3f4f6" }]}><Tx s={11} w="600" c="#4a5565">Marked spam</Tx></View> : null}
            </View>
          ) : null}
        </View>
        {compact ? <ChevronRight size={18} color={T.soft} style={{ marginTop: 10 }} /> : unread ? <View style={{ width: 10, height: 10, borderRadius: 5, marginTop: 6, backgroundColor: sev.dot }} /> : null}
      </Pressable>
      {children ? <View style={{ paddingHorizontal: 14, paddingBottom: 14 }}>{children}</View> : null}
    </View>
  );
}

export function TagState({ tag }) {
  if (tagUnderReview(tag)) return tag.review.status === "rejected" ? <StatusPill tone="bad">Not approved</StatusPill> : <StatusPill tone="warn">Under review</StatusPill>;
  return tag?.status === "paused" ? <StatusPill tone="warn">Paused</StatusPill> : null;
}

// ---------- People ----------

const initials = (name) => String(name || "?").trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");

export function Avatar({ name, photoUrl, size = 50 }) {
  const box = { width: size, height: size, borderRadius: size / 2 };
  if (photoUrl) return <AppImage src={photoUrl} width={size * 3} placeholderType="none" contentFit="cover" style={box} />;
  return <View style={[box, { alignItems: "center", justifyContent: "center", backgroundColor: "#EDE6F6" }]}><Tx head s={size * 0.36} w="700" c="#5B3E96">{initials(name)}</Tx></View>;
}

export function DriverStatus({ driver }) {
  if (driver.status === "invited") return <StatusPill tone="warn">Request sent</StatusPill>;
  if (driver.status === "declined") return <StatusPill tone="bad">Declined</StatusPill>;
  if (driver.status === "suspended") return <StatusPill tone="neutral">Suspended</StatusPill>;
  if (driver.onDuty) return <StatusPill tone="live">On duty · live</StatusPill>;
  return <StatusPill tone="neutral">{`Off duty${driver.lastLocation?.at ? ` · ${timeAgo(driver.lastLocation.at)}` : ""}`}</StatusPill>;
}

/** The person behind a scanned code. */
export function FoundPerson({ found }) {
  return (
    <Card style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16 }}>
      <Avatar name={found.name} photoUrl={found.photoUrl} size={54} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Tx head s={16} w="700" numberOfLines={1}>{found.name}</Tx>
        {found.phoneLast4 ? <Tx s={13} c={T.soft}>Phone ••••••{found.phoneLast4}</Tx> : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 }}>
          <QrCode size={13} color={T.goldDeep} />
          <Tx s={12.5} w="600" mono c={T.goldDeep} style={{ letterSpacing: 0.6 }}>{found.displayCode}</Tx>
        </View>
      </View>
    </Card>
  );
}

export const Hint = ({ children, warn }) => (
  <View style={{ borderRadius: 24, padding: 12, paddingHorizontal: 14, backgroundColor: warn ? "#FEF3C7" : T.sand }}><Tx s={12.5} lh={1.375} c={warn ? "#92400E" : T.soft}>{children}</Tx></View>
);

/** "Before you accept" list. */
export function Consent({ points, style }) {
  return (
    <View style={[{ gap: 10, borderRadius: 24, padding: 14, backgroundColor: T.cream }, style]}>
      <Tx s={12.5} w="700">Before you accept</Tx>
      {points.map((p) => (
        <View key={p.text} style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
          <p.icon size={14} color={T.goldDeep} style={{ marginTop: 2 }} />
          <Tx s={12.5} lh={1.375} style={{ flex: 1 }}>{p.text}</Tx>
        </View>
      ))}
    </View>
  );
}

// ---------- Tags ----------

export const AssetLine = ({ asset }) => <Tx s={12.5} c={T.soft} numberOfLines={1}>{assetSubtitle(asset)}</Tx>;

const LAYOUTS = {
  vehicle: { label: "Vehicle sticker", sub: "Big windscreen sticker + a spare", icon: StickyNote },
  card: { label: "Wallet / ID card", sub: "Card size, 6 per page", icon: CreditCard },
  sheet: { label: "Small tags", sub: "8 copies for bags, keys, collars", icon: Grid3x3 },
};
/** The best layout for each type comes first. */
const ORDER = { vehicle: ["vehicle", "sheet", "card"], person: ["card", "sheet", "vehicle"], self: ["card", "sheet", "vehicle"], item: ["sheet", "card", "vehicle"] };

export function StickerDownloads({ asset, onDownloaded }) {
  const [busy, run] = useAction();
  const [layout, setLayout] = useState("");
  const download = (key) => {
    setLayout(key);
    run(
      async () => {
        await securityApi.downloadSticker(asset.id, key, `qr-${asset.assetNo}-${key}.pdf`);
        onDownloaded?.();
      },
      { success: "Print it at 100% scale (no 'fit to page')", errorFallback: "Could not download the sticker" },
    );
  };
  return (
    <View style={{ gap: 8 }}>
      {(ORDER[asset.type] || ORDER.item).map((key, i) => {
        const l = LAYOUTS[key];
        const best = i === 0;
        return (
          <Pressable key={key} accessibilityRole="button" disabled={busy} onPress={() => download(key)} style={[styles.layout, best && { backgroundColor: T.ink, borderColor: T.ink }, busy && { opacity: 0.7 }]}>
            <View style={[styles.layoutIcon, best && { backgroundColor: "rgba(255,255,255,0.12)" }]}>
              {busy && layout === key ? <ActivityIndicator size="small" color={best ? "#E8C27A" : T.goldDeep} /> : <l.icon size={18} color={best ? "#E8C27A" : T.goldDeep} />}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Tx s={14} w="600" c={best ? "#fff" : T.ink}>{l.label}</Tx>
                {best ? <View style={{ borderRadius: 999, backgroundColor: "#E8C27A", paddingHorizontal: 6, paddingVertical: 2 }}><Tx s={10} w="700">BEST</Tx></View> : null}
              </View>
              <Tx s={12} c={best ? "rgba(255,255,255,0.65)" : T.soft}>{l.sub} · PDF</Tx>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Optional private photo. */
export function PhotoPicker({ value, onChange, label = "Add photo" }) {
  const [busy, run] = useAction();
  const pick = () =>
    run(
      async () => {
        const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.6 });
        const photo = result.assets?.[0];
        if (result.canceled || !photo) return;
        if ((photo.fileSize || 0) > 5 * 1024 * 1024) {
          toast.error("This photo is over 5MB. Pick a smaller one.");
          return;
        }
        onChange(await securityApi.uploadPhoto(photo));
      },
      { errorFallback: "Could not upload the photo" },
    );
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={pick} style={[styles.photo, value && { borderColor: "transparent" }]}>
        {value ? <AppImage src={value} width={240} placeholderType="none" contentFit="cover" style={StyleSheet.absoluteFill} /> : null}
        {busy ? <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.6)" }]}><ActivityIndicator color={T.ink} /></View> : value ? null : <Camera size={22} color={T.soft} />}
      </Pressable>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Tx s={13.5} w="600">{value ? "Photo added" : label}</Tx>
        <Tx s={12} c={T.soft}>Private — only you see it. Never shown when someone scans.</Tx>
        {value ? (
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => onChange("")} style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 }}>
            <X size={13} color={T.red} />
            <Tx s={12} w="600" c={T.red}>Remove</Tx>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  alert: { borderRadius: 18, borderWidth: 1, borderColor: T.line, backgroundColor: "#fff", overflow: "hidden", ...CARD_SHADOW },
  stripe: { position: "absolute", left: 0, top: 0, bottom: 0, width: 4 },
  note: { marginTop: 8, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: T.cream },
  state: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  layout: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 24, borderWidth: 1, borderColor: T.line, backgroundColor: "#fff", padding: 12 },
  layoutIcon: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: T.sand },
  photo: { width: 80, height: 80, borderRadius: 24, borderWidth: 1, borderStyle: "dashed", borderColor: "#CFC5B7", backgroundColor: "#fff", alignItems: "center", justifyContent: "center", overflow: "hidden" },
});
