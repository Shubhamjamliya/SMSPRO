// Web modules/security/pages/AssetDetail.jsx
import { router, useLocalSearchParams } from "expo-router";
import { Bell, ChevronDown, Siren, CirclePause, Download, ExternalLink, HeartPulse, IdCard, MessageCircle, MessageSquare, Pencil, Play, RefreshCw, ScanLine, Smartphone, Trash2, TriangleAlert } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { cleanPlate, isMobile, securityApi, tagUnderReview, timeAgo } from "../../api/security";
import SiteLocation from "../../components/construction/SiteLocation";
import { openUrl } from "../../components/construction/follow";
import { useAction, useLoad } from "../../components/kit";
import AntiTheftSection from "../../components/security/AntiTheft";
import { AlertRow, AssetLine, PhotoPicker, StickerDownloads } from "../../components/security/parts";
import { Bone, Button, Card, Chip, ChipRow, ConfirmSheet, DashedNote, ErrorState, Field, Input, QrImage, QrUnderReview, RoundButton, Row, Rows, SecPage, Section, Sheet, StatusPill, T, TYPE_META, Toggle, Tx, TypeIcon } from "../../components/security/ui";
import { refreshSecurity, useSecurity } from "../../components/shell/securityStore";
import { toast } from "../../components/ui";
import useFocusReload from "../../hooks/useFocusReload";
import useLatest from "../../hooks/useLatest";
import { goTo } from "../../navigation/back";

const PREFS = [
  { key: "push", label: "App notification", sub: "Instant, free", icon: Bell },
  { key: "whatsapp", label: "WhatsApp", sub: "For important & urgent alerts", icon: MessageCircle },
  { key: "sms", label: "SMS", sub: "For urgent alerts only", icon: MessageSquare },
];
const DRIVER_PREF = { key: "notifyOnDutyDriver", label: "Also alert my driver", sub: "If a driver is on duty with this vehicle", icon: IdCard, tint: "#EDE6F6", ink: "#5B3E96" };

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export default function TagDetailScreen() {
  const { id } = useLocalSearchParams();
  const { alertTick } = useSecurity();
  const { data: asset, setData: setAsset, error, refreshing, reload, refresh } = useLoad(() => securityApi.getAsset(id), [id], { silent: true });
  useFocusReload(reload);
  const reloadRef = useLatest(reload);
  useEffect(() => {
    if (alertTick) reloadRef.current();
  }, [alertTick, reloadRef]);
  const [sheet, setSheet] = useState(""); // download | edit | rotate | archive
  const [edit, setEdit] = useState({ label: "", photoUrl: "", plateNo: "", contact: {}, medical: {}, trustedPhone: "", location: null });
  const [lostForm, setLostForm] = useState({ message: "", reward: "" });
  const [busy, run] = useAction();

  if (error && !asset) {
    return <SecPage title="Tag" backTo="/security/tags" contentStyle={{ padding: 16 }}><ErrorState error={error} onRetry={reload} /></SecPage>;
  }
  if (!asset) {
    return (
      <SecPage title="Loading…" backTo="/security/tags" contentStyle={{ padding: 16, gap: 12 }}>
        <Bone style={{ height: 300, borderRadius: 26 }} />
        <Bone style={{ height: 64 }} />
        <Bone style={{ height: 160 }} />
      </SecPage>
    );
  }

  const { tag } = asset;
  const kind = asset.type;
  const contact = asset.contact || {};
  const medical = asset.medical || {};
  const hasMedical = ["person", "self"].includes(kind);
  const lostOn = Boolean(asset.lost?.on);
  const isSelf = asset.type === "self";
  const paused = tag?.status === "paused";
  const patchTag = (next) => setAsset((a) => ({ ...a, tag: { ...a.tag, ...next } }));

  const togglePause = () =>
    run(async () => {
      patchTag(await securityApi.setTagStatus(id, paused ? "active" : "paused"));
      refreshSecurity();
    }, { success: paused ? "QR is active again" : "QR paused — scans will show it's not in use" });
  const rotate = () =>
    run(async () => {
      const next = await securityApi.rotateTag(id);
      patchTag(next);
      setSheet(tagUnderReview(next) ? "" : "download");
      refreshSecurity();
    }, { success: "New QR issued. The old sticker no longer works — print the new one." });
  const archive = () =>
    run(async () => {
      await securityApi.archiveAsset(id);
      refreshSecurity();
      goTo("/security/tags");
    }, { success: `${asset.label} removed and its QR switched off` });
  const savePref = async (key, value) => {
    const put = (v) => setAsset((a) => ({ ...a, alertPrefs: { ...a.alertPrefs, [key]: v } }));
    put(value);
    try {
      await securityApi.updateAsset(id, { alertPrefs: { [key]: value } });
    } catch (e) {
      put(!value);
      toast.error(e.message);
    }
  };
  const saveEdit = () => {
    if (!edit.label.trim()) {
      toast.error("The name can't be empty");
      return;
    }
    if (edit.contact.phone && !isMobile(edit.contact.phone)) {
      toast.error("Enter a valid 10-digit mobile number");
      return;
    }
    if (isSelf && edit.trustedPhone && !isMobile(edit.trustedPhone)) {
      toast.error("Enter your trusted person's 10-digit mobile number");
      return;
    }
    if (isSelf && edit.trustedPhone && edit.trustedPhone === edit.contact.phone) {
      toast.error("Enter a different number from yours for the trusted person");
      return;
    }
    run(async () => {
      const body = { label: edit.label.trim(), photoUrl: edit.photoUrl, contact: Object.fromEntries(Object.entries(edit.contact).map(([k, v]) => [k, v.trim()])) };
      if (hasMedical) body.medical = edit.medical;
      if (isSelf && edit.trustedPhone) body.trustedPhone = edit.trustedPhone;
      if (kind !== "vehicle" && edit.location) body.location = edit.location;
      if (kind === "vehicle" && edit.plateNo.trim()) body.vehicle = { plateNo: cleanPlate(edit.plateNo) };
      const updated = await securityApi.updateAsset(id, body);
      setAsset((a) => ({ ...a, ...updated, tag: a.tag }));
      setSheet("");
      refreshSecurity();
    }, { success: "Saved" });
  };
  const openEdit = () => {
    const pick = (from, keys) => Object.fromEntries(keys.map((k) => [k, from[k] || ""]));
    setEdit({
      label: asset.label,
      photoUrl: asset.photoUrl || "",
      plateNo: asset.vehicle?.plateNo || "",
      contact: pick(contact, ["name", "phone", "address", "fatherName", "motherName"]),
      medical: pick(medical, ["bloodGroup", "allergies", "conditions", "medications"]),
      trustedPhone: asset.trustedPhone || "",
      location: asset.location || null,
    });
    setSheet("edit");
  };
  const putIn = (group, key) => (value) => setEdit((x) => ({ ...x, [group]: { ...x[group], [key]: value } }));
  const saveLost = (on) =>
    run(async () => {
      const updated = await securityApi.setLost(id, on ? { on, message: lostForm.message.trim(), reward: lostForm.reward.trim() } : { on });
      setAsset((a) => ({ ...a, ...updated, tag: a.tag }));
      setSheet("");
    }, { success: on ? "Marked as lost — anyone who scans sees your message" : "Lost mode is off" });
  const close = () => setSheet("");
  const stats = [["Scans", tag?.scanCount], ["Last 7 days", asset.stats?.scansLast7d], ["Alerts", tag?.alertCount]];

  return (
    <SecPage
      title={asset.label}
      subtitle={`${TYPE_META[asset.type]?.label || ""} · ${asset.assetNo}`}
      backTo={isSelf ? "/security" : "/security/tags"}
      refreshing={refreshing}
      onRefresh={refresh}
      right={<RoundButton icon={Pencil} size={16} label="Edit" onPress={openEdit} />}
    >
      <View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
        <Card style={{ alignItems: "center", padding: 20 }}>
          {tagUnderReview(tag) ? <QrUnderReview tag={tag} size={240} /> : (
            <>
              <View>
                <QrImage svg={tag?.qrSvg} size={220} dim={paused} />
                {paused ? <View style={styles.paused}><View style={styles.pausedPill}><Tx s={12} w="700" c="#fff">Paused</Tx></View></View> : null}
              </View>
              <Tx s={15} w="600" mono style={{ marginTop: 12, letterSpacing: 3 }}>{tag?.displayCode}</Tx>
              <View style={{ marginTop: 8 }}>
                {paused ? <StatusPill tone="warn">{'Paused — scanners see "not in use"'}</StatusPill> : <StatusPill tone="good">Active — anyone can alert you</StatusPill>}
              </View>
              <View style={styles.pair}>
                {stats.map(([k, v]) => (
                  <View key={k} style={styles.stat}>
                    <Tx head s={18} w="800">{v || 0}</Tx>
                    <Tx s={11} c={T.soft}>{k}</Tx>
                  </View>
                ))}
              </View>
              {tag?.lastScannedAt ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 8 }}>
                  <ScanLine size={12} color={T.soft} />
                  <Tx s={11.5} c={T.soft}>Last scanned {timeAgo(tag.lastScannedAt)}</Tx>
                </View>
              ) : null}
              <View style={styles.pair}>
                <Button icon={Download} style={{ flex: 1 }} onPress={() => setSheet("download")}>Sticker</Button>
                <Button variant="outline" icon={paused ? Play : CirclePause} style={{ flex: 1 }} loading={busy && !sheet} onPress={togglePause}>{paused ? "Resume" : "Pause"}</Button>
              </View>
              {tag?.url ? (
                <Pressable accessibilityRole="link" hitSlop={8} onPress={() => openUrl(tag.url)} style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12 }}>
                  <ExternalLink size={13} color={T.goldDeep} />
                  <Tx s={12.5} w="600" c={T.goldDeep}>See what people see when they scan</Tx>
                </Pressable>
              ) : null}
            </>
          )}
        </Card>
      </View>

      <Section title="Details" style={{ marginTop: 20 }}>
        <Card style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16 }}>
          <TypeIcon asset={asset} size={52} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Tx s={15} w="700" numberOfLines={1}>{asset.label}</Tx>
            <AssetLine asset={asset} />
            {asset.person?.notes ? <Tx s={12.5} style={{ marginTop: 4 }}>📝 {asset.person.notes}</Tx> : null}
          </View>
        </Card>
        <Facts
          title="Shown when someone scans"
          onEdit={openEdit}
          rows={[["Owner", kind !== "person" && contact.name], ["Father", contact.fatherName], ["Mother", contact.motherName], ["Mobile", contact.phone], ["Address", kind !== "vehicle" && contact.address]]}
          empty="No contact details yet. Add a mobile number so people who scan can call you."
          style={{ marginTop: 8 }}
        />
      </Section>

      {/* Your own QR: recovery login and tracking for a stolen phone. */}
      {isSelf ? <AntiTheftSection /> : null}

      {isSelf ? null : (
        <Section title="Lost mode" style={{ marginTop: 20 }}>
          <Card style={[{ padding: 16 }, lostOn && { borderColor: "#FCA5A5", backgroundColor: "#FEF2F2" }]}>
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
              <View style={{ width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: lostOn ? "#e7000b" : "#fef2f2" }}><TriangleAlert size={18} color={lostOn ? "#fff" : T.red} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Tx s={14.5} w="700">{lostOn ? "Marked as lost" : "Lost it?"}</Tx>
                <Tx s={12.5} lh={1.375} c={T.soft}>
                  {lostOn ? asset.lost.message || "Anyone who scans sees a big LOST notice and can call you." : "Turn on lost mode. Whoever scans it sees a big LOST notice, your message and any reward."}
                </Tx>
                {lostOn && asset.lost.reward ? <Tx s={12.5} w="600" c={T.red} style={{ marginTop: 4 }}>Reward: {asset.lost.reward}</Tx> : null}
              </View>
            </View>
            {lostOn ? (
              <Button variant="outline" style={{ marginTop: 12 }} loading={busy && !sheet} onPress={() => saveLost(false)}>Found it — turn off lost mode</Button>
            ) : (
              <Button style={{ marginTop: 12 }} onPress={() => { setLostForm({ message: "", reward: "" }); setSheet("lost"); }}>Mark as lost</Button>
            )}
          </Card>
        </Section>
      )}

      {hasMedical ? (
        <Section title="Emergency medical info" style={{ marginTop: 20 }}>
          <Facts
            icon={HeartPulse}
            title="Shown only in an emergency"
            onEdit={openEdit}
            rows={[["Blood group", medical.bloodGroup], ["Allergies", medical.allergies], ["Conditions", medical.conditions], ["Medicines", medical.medications]]}
            empty={`Add blood group, allergies or medicines. A person who finds ${isSelf ? "you" : asset.label} sees them only after pressing the emergency button.`}
          />
        </Section>
      ) : null}

      <Section title="How you get alerts" style={{ marginTop: 20 }}>
        <Rows>
          {(asset.type === "vehicle" ? [...PREFS, DRIVER_PREF] : PREFS).map((p) => (
            <Row key={p.key} icon={p.icon} tint={p.tint} ink={p.ink} title={p.label} sub={p.sub} right={<Toggle label={p.label} checked={asset.alertPrefs?.[p.key] !== false} onChange={(v) => savePref(p.key, v)} />} />
          ))}
        </Rows>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 }}>
          <Smartphone size={12} color={T.soft} />
          <Tx s={11.5} c={T.soft} style={{ flex: 1 }}>Allow notifications for this app so alerts reach you instantly.</Tx>
        </View>
      </Section>

      <Section title="Alert history" style={{ marginTop: 20 }}>
        {asset.recentAlerts?.length ? (
          <View style={{ gap: 8 }}>
            {asset.recentAlerts.map((a) => <AlertRow key={a.id} alert={{ ...a, assetLabel: asset.label, assetType: asset.type }} onPress={() => router.push(`/security/alerts?focus=${a.id}`)} />)}
          </View>
        ) : <DashedNote>No alerts yet. When someone scans this QR and sends an alert, it shows up here.</DashedNote>}
      </Section>

      {/* A printed QR stays linked for good. */}
      {tag?.fromBatch ? null : (
      <Section title="Lost or copied sticker?" style={{ marginTop: 20 }}>
        <Rows>
          <Row icon={RefreshCw} tint="#fffbeb" ink="#bb4d00" title="Replace QR" sub="The old sticker stops working immediately" onPress={() => setSheet("rotate")} />
          {isSelf ? null : <Row icon={Trash2} tint="#fef2f2" ink={T.red} title="Remove" titleColor={T.red} sub="Sold the car, item gone? Switch its QR off for good" onPress={() => setSheet("archive")} />}
        </Rows>
      </Section>
      )}

      <Sheet open={sheet === "download"} onClose={close} title="Download & print">
        <Tx s={13} c={T.soft} style={{ marginBottom: 12 }}>Print at 100% scale. Waterproof sticker paper or lamination makes it last much longer.</Tx>
        <StickerDownloads asset={asset} onDownloaded={close} />
      </Sheet>
      <Sheet open={sheet === "edit"} onClose={close} title="Edit" footer={<Button loading={busy} onPress={saveEdit}>Save</Button>}>
        <View style={{ gap: 16 }}>
          <Field label="Name shown when scanned">
            <Input value={edit.label} maxLength={40} accessibilityLabel="Name shown when scanned" onChangeText={(label) => setEdit((x) => ({ ...x, label }))} />
          </Field>
          {kind === "vehicle" ? (
            <Field label="Vehicle number"><Input mono spacing={0.75} value={edit.plateNo} maxLength={16} autoCapitalize="characters" autoCorrect={false} accessibilityLabel="Vehicle number" onChangeText={(v) => setEdit((x) => ({ ...x, plateNo: v.toUpperCase() }))} /></Field>
          ) : null}
          {kind === "person" ? (
            <View style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ flex: 1 }}><Field label="Father's name"><Input value={edit.contact.fatherName} maxLength={60} accessibilityLabel="Father's name" onChangeText={putIn("contact", "fatherName")} /></Field></View>
              <View style={{ flex: 1 }}><Field label="Mother's name"><Input value={edit.contact.motherName} maxLength={60} accessibilityLabel="Mother's name" onChangeText={putIn("contact", "motherName")} /></Field></View>
            </View>
          ) : (
            <Field label={isSelf ? "Your name" : "Owner's name"}><Input value={edit.contact.name} maxLength={60} accessibilityLabel="Owner's name" onChangeText={putIn("contact", "name")} /></Field>
          )}
          <Field label="Mobile number for the Call button">
            <Input value={edit.contact.phone} keyboardType="number-pad" maxLength={10} accessibilityLabel="Mobile number for the Call button" onChangeText={(v) => putIn("contact", "phone")(v.replace(/\D/g, "").slice(0, 10))} />
          </Field>
          {kind === "vehicle" ? null : (
            <Field label="Address" hint="Search or drag the pin to the exact place, then add the house no. above.">
              <View style={{ gap: 8 }}>
                <Input value={edit.contact.address} maxLength={300} placeholder="House no., street, area, city" accessibilityLabel="Address" onChangeText={putIn("contact", "address")} />
                <SiteLocation
                  value={{ address: edit.contact.address, lat: edit.location?.lat ?? null, lng: edit.location?.lng ?? null }}
                  onPick={({ address, lat, lng }) => setEdit((x) => ({ ...x, location: { lat, lng }, contact: { ...x.contact, address: address || x.contact.address } }))}
                />
              </View>
            </Field>
          )}
          {isSelf ? (
            <Field label="Emergency number (trusted person)" icon={Siren} hint="Your SOS alert goes to this number by SMS, with your live location. Use a parent, spouse or friend.">
              <Input value={edit.trustedPhone} keyboardType="number-pad" maxLength={10} placeholder="10-digit mobile number" accessibilityLabel="Trusted person's mobile number" onChangeText={(v) => setEdit((x) => ({ ...x, trustedPhone: v.replace(/\D/g, "").slice(0, 10) }))} />
            </Field>
          ) : null}
          {hasMedical ? (
            <View style={{ gap: 12, borderRadius: 18, padding: 14, backgroundColor: "#FEF2F2" }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <HeartPulse size={14} color="#9f0712" />
                <Tx s={13} w="700" c="#9f0712">Emergency medical info (optional)</Tx>
              </View>
              <BloodGroup value={edit.medical.bloodGroup} onChange={putIn("medical", "bloodGroup")} />
              <Field label="Allergies"><Input value={edit.medical.allergies} maxLength={200} placeholder="e.g. Peanuts, penicillin" accessibilityLabel="Allergies" onChangeText={putIn("medical", "allergies")} /></Field>
              <Field label="Medical conditions"><Input value={edit.medical.conditions} maxLength={200} placeholder="e.g. Asthma, epilepsy" accessibilityLabel="Medical conditions" onChangeText={putIn("medical", "conditions")} /></Field>
              <Field label="Medicines"><Input value={edit.medical.medications} maxLength={200} placeholder="e.g. Inhaler in bag" accessibilityLabel="Medicines" onChangeText={putIn("medical", "medications")} /></Field>
            </View>
          ) : null}
          <Field label="Photo" optional><PhotoPicker value={edit.photoUrl} onChange={(photoUrl) => setEdit((x) => ({ ...x, photoUrl }))} /></Field>
        </View>
      </Sheet>
      <Sheet open={sheet === "lost"} onClose={close} title={`Mark ${asset.label} as lost`} footer={<Button loading={busy} onPress={() => saveLost(true)}>Turn on lost mode</Button>}>
        <View style={{ gap: 16 }}>
          <Tx s={13} c={T.soft}>Anyone who scans the QR sees a big LOST notice with this message, and can call you. You get a priority alert with their location.</Tx>
          <Field label="Message for the finder" optional><Input value={lostForm.message} maxLength={200} placeholder="e.g. Please call me, I lost it near the metro station" accessibilityLabel="Message for the finder" onChangeText={(message) => setLostForm((x) => ({ ...x, message }))} /></Field>
          <Field label="Reward" optional><Input value={lostForm.reward} maxLength={80} placeholder="e.g. ₹500" accessibilityLabel="Reward" onChangeText={(reward) => setLostForm((x) => ({ ...x, reward }))} /></Field>
        </View>
      </Sheet>
      <ConfirmSheet
        open={sheet === "rotate"}
        onClose={close}
        title="Replace this QR?"
        text="A new code is issued straight away. Anyone scanning the old sticker will see that it's no longer active. You'll need to print and attach the new one."
        confirmLabel="Replace QR"
        loading={busy}
        onConfirm={rotate}
      />
      <ConfirmSheet
        open={sheet === "archive"}
        onClose={close}
        title={`Remove ${asset.label}?`}
        text="Its QR stops working for good and it's removed from your list. Past alerts stay in your history."
        confirmLabel="Remove"
        tone="danger"
        loading={busy}
        onConfirm={archive}
      />
    </SecPage>
  );
}

/** Label and value rows with an Edit link; `empty` when there is nothing to show. */
function Facts({ icon: Icon, title, rows, empty, onEdit, style }) {
  const shown = rows.filter(([, v]) => v);
  return (
    <Card style={[{ padding: 16 }, style]}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {Icon ? <Icon size={15} color="#e7000b" /> : null}
          <Tx s={13} w="700">{title}</Tx>
        </View>
        <Pressable accessibilityRole="button" hitSlop={10} onPress={onEdit}><Tx s={12.5} w="600" c={T.goldDeep}>Edit</Tx></Pressable>
      </View>
      {shown.length ? (
        <View style={{ gap: 6, marginTop: 8 }}>
          {shown.map(([k, v]) => (
            <View key={k} style={{ flexDirection: "row", justifyContent: "space-between", gap: 16 }}>
              <Tx s={13} c={T.soft}>{k}</Tx>
              <Tx s={13} w="500" style={{ flexShrink: 1, textAlign: "right" }}>{v}</Tx>
            </View>
          ))}
        </View>
      ) : <Tx s={12.5} c={T.soft} style={{ marginTop: 4 }}>{empty}</Tx>}
    </Card>
  );
}

/** A <select>: opens its choices in place, inside the edit sheet. */
function BloodGroup({ value, onChange }) {
  const [open, setOpen] = useState(false);
  return (
    <Field label="Blood group">
      <Pressable accessibilityRole="button" accessibilityLabel={`Blood group: ${value || "Not set"}`} onPress={() => setOpen((o) => !o)} style={styles.select}>
        <Tx s={15}>{value || "Not set"}</Tx>
        <ChevronDown size={16} color={T.ink} />
      </Pressable>
      {open ? (
        <View style={{ marginTop: 8 }}>
          <ChipRow>{["", ...BLOOD_GROUPS].map((g) => <Chip key={g} label={g || "Not set"} active={value === g} onPress={() => { onChange(g); setOpen(false); }} />)}</ChipRow>
        </View>
      ) : null}
    </Field>
  );
}

const styles = StyleSheet.create({
  select: { height: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 24, borderWidth: 1, borderColor: T.line, backgroundColor: "#fff", paddingHorizontal: 16 },
  paused: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  pausedPill: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: T.ink },
  pair: { alignSelf: "stretch", flexDirection: "row", gap: 8, marginTop: 16 },
  stat: { flex: 1, alignItems: "center", borderRadius: 24, paddingVertical: 10, backgroundColor: T.cream },
});
