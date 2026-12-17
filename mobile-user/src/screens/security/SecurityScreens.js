// QR Security (web /security/*): Home.jsx, Assets.jsx, AddAsset.jsx, AssetDetail.jsx (+ StickerDownloads),
// Alerts.jsx. People-tracking pages are in PeopleScreens.js.
import { useState } from "react";
import { Linking, Pressable, StyleSheet, Switch, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SvgXml } from "react-native-svg";
import {
  Bell,
  BellOff,
  Briefcase,
  Car,
  CheckCheck,
  ChevronRight,
  CreditCard,
  Download,
  Grid3x3,
  IdCard,
  Lock,
  MessageCircle,
  MessageSquare,
  Package,
  QrCode,
  ShieldCheck,
  Siren,
  StickyNote,
  Users,
  GraduationCap,
} from "lucide-react-native";
import { Text, toast } from "../../components/ui";
import AppImage from "../../components/ui/AppImage";
import {
  Card,
  Chips,
  EmptyState,
  Field,
  ListRow,
  Loader,
  Page,
  Pill,
  PrimaryButton,
  Section,
  SLATE,
  StatusPill,
  Tabs,
  formatDate,
  useLoad,
} from "../../components/kit";
import { securityApi, tagUnderReview, timeAgo } from "../../api/security";
import { IncomingSosBanner } from "./SosScreens";

export const INK = "#1C1A17";
export const GOLD = "#C9A04A";
export const GOLD_DEEP = "#A97E2C";

export function QrImage({ svg, size = 200, dim = false }) {
  if (!svg) return <View style={{ width: size, height: size, borderRadius: 16, backgroundColor: SLATE[100] }} />;
  return (
    <View style={{ width: size, height: size, backgroundColor: "#fff", borderRadius: 16, padding: 8, opacity: dim ? 0.35 : 1 }}>
      <SvgXml xml={svg} width="100%" height="100%" />
    </View>
  );
}

function QrUnderReview({ tag, size = 200, dark }) {
  const rejected = tag?.review?.status === "rejected";
  return (
    <View style={{ width: size, height: size, borderRadius: 16, alignItems: "center", justifyContent: "center", padding: 12, backgroundColor: dark ? "rgba(255,255,255,0.08)" : "#F3EFE8" }}>
      <ShieldCheck size={28} color={dark ? "#E8C27A" : GOLD_DEEP} />
      <Text style={{ marginTop: 8, fontSize: 12, fontWeight: "700", textAlign: "center", color: dark ? "#fff" : INK }}>
        {rejected ? "Not approved" : "Under review"}
      </Text>
    </View>
  );
}

const PROTECT = [
  { key: "vehicle", label: "Vehicle", sub: "Car, bike, scooter", Icon: Car, tint: "#E6EEF7", ink: "#1F4E85", to: "/security/tags/new?type=vehicle" },
  { key: "person", label: "Family", sub: "Child, elder", Icon: Users, tint: "#FBEADF", ink: "#9A4A16", to: "/security/family?add=1" },
  { key: "school", label: "School", sub: "Students, teachers", Icon: GraduationCap, tint: "#E6EEF7", ink: "#1F4E85", to: "/security/school?add=1" },
  { key: "office", label: "Office", sub: "Team, colleagues", Icon: Briefcase, tint: "#EDE6F6", ink: "#5B3E96", to: "/security/office?add=1" },
  { key: "driver", label: "Driver", sub: "Your hired driver", Icon: IdCard, tint: "#EDE6F6", ink: "#5B3E96", to: "/security/drivers?invite=1" },
  { key: "item", label: "Item", sub: "Pet, bag, keys", Icon: Package, tint: "#E7F2EA", ink: "#2C6B40", to: "/security/tags/new?type=item" },
];

const SEVERITY_TONE = { critical: "red", high: "orange", normal: "blue", low: "slate" };

export function AlertRow({ alert, onPress, actions }) {
  return (
    <Card onPress={onPress} style={{ marginBottom: 8, borderColor: alert.status === "new" ? "#FCA5A5" : SLATE[200] }}>
      <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
        <View style={[styles.alertIcon, { backgroundColor: alert.severity === "critical" ? "#DC2626" : "#F3EFE8" }]}>
          <Siren size={17} color={alert.severity === "critical" ? "#fff" : GOLD_DEEP} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, fontWeight: "700", color: INK }}>{alert.reasonLabel}</Text>
          <Text style={styles.small}>
            {alert.assetLabel} · {timeAgo(alert.createdAt)}
          </Text>
          {alert.note ? <Text style={[styles.body, { marginTop: 4 }]}>“{alert.note}”</Text> : null}
        </View>
        <Pill tone={alert.status === "new" ? "red" : alert.status === "resolved" ? "green" : SEVERITY_TONE[alert.severity] || "slate"}>
          {alert.status === "new" ? "New" : alert.status}
        </Pill>
      </View>
      {actions || null}
    </Card>
  );
}

export function SecurityHomeScreen() {
  const [downloading, setDownloading] = useState(false);
  const { data: overview, loading, refreshing, refresh } = useLoad(() => securityApi.overview(), []);
  const self = overview?.self;
  const counts = overview?.counts || {};
  const asDriver = overview?.asDriver || {};
  const unread = overview?.unreadAlerts || 0;
  const selfInReview = tagUnderReview(self?.tag);

  const downloadSelf = async () => {
    setDownloading(true);
    try {
      await securityApi.downloadSticker(self.id, "card", `my-qr-${self.assetNo}.pdf`);
      toast.success("Card ready — print, cut and keep it in your wallet");
    } catch (e) {
      toast.error(e?.message || "Could not download the card");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Page title="QR Security" subtitle="SMSPRO" backTo="/" refreshing={refreshing} onRefresh={refresh} background="#FBF8F3">
      <IncomingSosBanner />
      {loading && !overview ? (
        <Loader />
      ) : self ? (
        <View style={styles.hero}>
          <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
            <View style={{ flex: 1 }}>
              <View style={styles.heroPill}>
                <ShieldCheck size={13} color="#E8C27A" />
                <Text style={{ fontSize: 11, fontWeight: "600", color: "#E8C27A" }}>Your personal QR</Text>
              </View>
              <Text style={{ marginTop: 10, fontSize: 21, fontWeight: "700", color: "#fff" }} numberOfLines={1}>{self.label}</Text>
              {selfInReview ? (
                <Text style={styles.heroText}>
                  {self.tag?.review?.status === "rejected"
                    ? "Your QR was not approved. Contact support for help."
                    : "Your QR is under review. We'll notify you once it's approved — then you can download your wallet card."}
                </Text>
              ) : (
                <>
                  <Text style={{ marginTop: 2, fontSize: 13, letterSpacing: 1.5, color: "rgba(255,255,255,0.7)" }}>{self.tag?.displayCode}</Text>
                  <Text style={styles.heroText}>Keep it in your wallet. If something happens, anyone can alert your family.</Text>
                </>
              )}
              <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                {!selfInReview ? (
                  <Pressable onPress={downloadSelf} disabled={downloading} style={[styles.heroBtn, { backgroundColor: "#E8C27A" }]}>
                    <Download size={14} color={INK} />
                    <Text style={{ fontSize: 12.5, fontWeight: "600", color: INK }}>{downloading ? "Preparing…" : "Wallet card"}</Text>
                  </Pressable>
                ) : null}
                <Pressable onPress={() => router.push(`/security/tags/${self.id}`)} style={[styles.heroBtn, { backgroundColor: "rgba(255,255,255,0.1)" }]}>
                  <Text style={{ fontSize: 12.5, fontWeight: "600", color: "#fff" }}>Manage</Text>
                  <ChevronRight size={14} color="#fff" />
                </Pressable>
              </View>
            </View>
            <Pressable onPress={() => router.push(`/security/tags/${self.id}`)}>
              {selfInReview ? <QrUnderReview tag={self.tag} size={112} dark /> : <QrImage svg={self.tag?.qrSvg} size={112} dim={self.tag?.status === "paused"} />}
            </Pressable>
          </View>
        </View>
      ) : null}

      {asDriver.pendingRequests || asDriver.employers ? (
        <Pressable onPress={() => router.push("/security/driver")} style={[styles.banner, { backgroundColor: "#EDE6F6" }]}>
          <View style={[styles.bannerIcon, { backgroundColor: "#5B3E96" }]}>
            <IdCard size={18} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14, fontWeight: "700", color: "#3B2766" }}>
              {asDriver.pendingRequests ? `${asDriver.pendingRequests} driver request${asDriver.pendingRequests > 1 ? "s" : ""}` : "Driver mode"}
            </Text>
            <Text style={{ fontSize: 12, color: "#3B2766", opacity: 0.8 }}>
              {asDriver.pendingRequests ? "Someone wants to add you as their driver. Tap to accept or decline." : "Start duty and show your verified pass."}
            </Text>
          </View>
          <ChevronRight size={18} color="#3B2766" />
        </Pressable>
      ) : null}

      {unread > 0 ? (
        <Pressable onPress={() => router.push("/security/alerts")} style={[styles.banner, { backgroundColor: "#FEE2E2" }]}>
          <View style={[styles.bannerIcon, { backgroundColor: "#DC2626" }]}>
            <Siren size={18} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14, fontWeight: "700", color: "#7F1D1D" }}>
              {unread} new alert{unread > 1 ? "s" : ""}
            </Text>
            <Text style={{ fontSize: 12, color: "#7F1D1D", opacity: 0.8 }}>Someone scanned your QR. Tap to see.</Text>
          </View>
          <ChevronRight size={18} color="#7F1D1D" />
        </Pressable>
      ) : null}

      <Pressable onPress={() => router.push("/security/sos")} style={[styles.banner, { backgroundColor: "#FEF2F2", borderWidth: 1, borderColor: "#FECACA" }]}>
        <View style={[styles.bannerIcon, { backgroundColor: "#DC2626" }]}>
          <Siren size={18} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, fontWeight: "700", color: "#7F1D1D" }}>SOS</Text>
          <Text style={{ fontSize: 12, color: "#7F1D1D", opacity: 0.8 }}>
            Hold both volume buttons for 3 seconds to alert your family with your live location.
          </Text>
        </View>
        <ChevronRight size={18} color="#7F1D1D" />
      </Pressable>

      <Section title="Protect something">
        <View style={styles.grid}>
          {PROTECT.map(({ key, label, sub, Icon, tint, ink, to }) => {
            const count = key === "driver" ? counts.drivers : counts[key];
            return (
              <Card key={key} onPress={() => router.push(to)} style={styles.tile}>
                <View style={[styles.tileIcon, { backgroundColor: tint }]}>
                  <Icon size={20} color={ink} />
                </View>
                <Text style={{ marginTop: 10, fontSize: 15, fontWeight: "700", color: INK }}>{label}</Text>
                <Text style={styles.small}>{sub}</Text>
                <View style={styles.tileCount}>
                  <Text style={{ fontSize: count ? 11 : 18, fontWeight: count ? "700" : "300", color: count ? INK : GOLD_DEEP }}>{count || "+"}</Text>
                </View>
              </Card>
            );
          })}
        </View>
        {counts.driversOnDuty ? (
          <Card onPress={() => router.push("/security/drivers")} style={{ marginTop: 10, flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: "#16A34A" }} />
            <Text style={{ flex: 1, fontSize: 13.5, fontWeight: "600", color: INK }}>
              {counts.driversOnDuty} driver{counts.driversOnDuty > 1 ? "s" : ""} on duty now
            </Text>
            <Text style={{ fontSize: 12.5, fontWeight: "600", color: GOLD_DEEP }}>See live</Text>
          </Card>
        ) : null}
      </Section>

      <Section title="My tags & tools">
        <ListRow icon={QrCode} title="All my QR tags" subtitle={`${counts.total ?? ""} tags`.trim()} onPress={() => router.push("/security/tags")} />
        <ListRow icon={Bell} title="Alerts" subtitle="Everything people sent from your QRs" onPress={() => router.push("/security/alerts")} />
        <ListRow icon={IdCard} title="Driver mode" subtitle="If you drive for someone" onPress={() => router.push("/security/driver")} />
      </Section>

      {overview?.recentAlerts?.length ? (
        <Section
          title="Recent alerts"
          action={
            <Pressable onPress={() => router.push("/security/alerts")}>
              <Text style={{ fontSize: 13, fontWeight: "600", color: GOLD_DEEP }}>See all</Text>
            </Pressable>
          }
        >
          {overview.recentAlerts.slice(0, 3).map((a) => (
            <AlertRow key={a.id} alert={a} onPress={() => router.push({ pathname: "/security/alerts", params: { focus: a.id } })} />
          ))}
        </Section>
      ) : null}

      <Section title="How it works">
        <Card>
          {[
            ["Add & print", "Add a car, child or item. Download the sticker and print it at home."],
            ["Anyone can scan", "A stranger scans with any phone camera — no app, no login."],
            ["You're alerted", "You get an instant alert. Your number is never shown."],
          ].map(([title, text], i) => (
            <View key={title} style={{ flexDirection: "row", gap: 10, paddingVertical: 8 }}>
              <View style={styles.stepDot}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: GOLD_DEEP }}>{i + 1}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: "700", color: INK }}>{title}</Text>
                <Text style={styles.small}>{text}</Text>
              </View>
            </View>
          ))}
        </Card>
        <View style={{ flexDirection: "row", gap: 6, justifyContent: "center", alignItems: "center", marginTop: 10 }}>
          <Lock size={12} color={SLATE[500]} />
          <Text style={{ fontSize: 11.5, color: SLATE[500] }}>Your QR holds no personal data — just a private link.</Text>
        </View>
      </Section>
    </Page>
  );
}

const TYPE_LABEL = { vehicle: "Vehicle", person: "Family member", item: "Item", self: "Personal QR" };

export function AssetsScreen() {
  const [type, setType] = useState("");
  const { data, loading, refreshing, refresh } = useLoad(() => securityApi.listAssets(type || undefined), [type]);
  const rows = data || [];
  return (
    <Page
      title="My QR tags"
      backTo="/security"
      refreshing={refreshing}
      onRefresh={refresh}
      background="#FBF8F3"
      footer={<PrimaryButton variant="dark" title="Add a new tag" onPress={() => router.push("/security/tags/new")} />}
    >
      <Chips
        value={type}
        onChange={setType}
        options={[
          { value: "", label: "All" },
          { value: "vehicle", label: "Vehicles" },
          { value: "person", label: "People" },
          { value: "item", label: "Items" },
        ]}
      />
      <View style={{ marginTop: 12 }}>
        {loading ? (
          <Loader />
        ) : rows.length ? (
          rows.map((a) => (
            <ListRow
              key={a.id}
              image={a.photoUrl}
              icon={a.photoUrl ? undefined : QrCode}
              title={a.label}
              subtitle={`${TYPE_LABEL[a.type] || a.type} · ${a.tag?.displayCode || a.assetNo}`}
              onPress={() => router.push(`/security/tags/${a.id}`)}
              badges={
                <>
                  {tagUnderReview(a.tag) ? <Pill tone="amber">{a.tag?.review?.status === "rejected" ? "Not approved" : "Under review"}</Pill> : null}
                  {a.tag?.status === "paused" ? <Pill>Paused</Pill> : null}
                  {a.tag?.lastScannedAt ? <Pill tone="blue">{`Scanned ${timeAgo(a.tag.lastScannedAt)}`}</Pill> : null}
                </>
              }
            />
          ))
        ) : (
          <EmptyState icon={QrCode} title="No tags yet" detail="Add a car, child or item and print its QR sticker." />
        )}
      </View>
    </Page>
  );
}

const ASSET_TYPES = [
  { value: "vehicle", title: "Vehicle", text: "Car, bike or scooter. Get alerts for wrong parking, lights on, towing or damage.", Icon: Car, tint: "#E6EEF7", ink: "#1F4E85" },
  { value: "person", title: "Family member", text: "A child or elder. If someone finds them, they can alert you instantly.", Icon: Users, tint: "#FBEADF", ink: "#9A4A16" },
  { value: "item", title: "Item or pet", text: "Bag, keys, wallet, gadget or your pet's collar.", Icon: Package, tint: "#E7F2EA", ink: "#2C6B40" },
];
const VEHICLE_KINDS = ["car", "bike", "scooter", "other"].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }));
const RELATIONS = ["Son", "Daughter", "Mother", "Father", "Grandparent", "Other"].map((r) => ({ value: r, label: r }));
const ITEM_CATEGORIES = ["pet", "bag", "keys", "wallet", "gadget", "other"].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }));

export function AddAssetScreen() {
  const params = useLocalSearchParams();
  const [type, setType] = useState(ASSET_TYPES.some((t) => t.value === params.type) ? params.type : null);
  const [labelTouched, setLabelTouched] = useState(false);
  const [form, setForm] = useState({
    label: "",
    vehicle: { kind: "car", plateNo: "", color: "", make: "", model: "" },
    person: { firstName: "", relation: "", notes: "" },
    item: { category: "pet", description: "" },
    guardianConsent: false,
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState(null);

  const set = (group, key, value) => setForm((f) => ({ ...f, [group]: { ...f[group], [key]: value } }));
  const suggested = (() => {
    if (type === "vehicle") {
      const v = form.vehicle;
      return [v.color, v.model || v.make].filter(Boolean).join(" ") || (v.kind === "other" ? "My vehicle" : `My ${v.kind}`);
    }
    if (type === "person") return form.person.firstName || "";
    return "";
  })();
  const label = labelTouched ? form.label : suggested;

  const submit = async () => {
    const e = {};
    if (!label.trim()) e.label = type === "item" ? "What is it called?" : "Give it a name people will see when they scan";
    if (type === "vehicle" && form.vehicle.plateNo && !/^[A-Z0-9]{4,12}$/.test(form.vehicle.plateNo.replace(/[\s-]/g, "").toUpperCase()))
      e.plateNo = "Enter a valid number plate";
    if (type === "person") {
      if (!form.person.firstName.trim()) e.firstName = "First name is required";
      if (!form.guardianConsent) e.consent = "Please confirm you are the parent or guardian";
    }
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      const body = { type, label: label.trim() };
      if (type === "vehicle") body.vehicle = { ...form.vehicle, plateNo: form.vehicle.plateNo.replace(/[\s-]/g, "").toUpperCase() };
      if (type === "person") {
        body.person = form.person;
        body.guardianConsent = true;
      }
      if (type === "item") body.item = form.item;
      setCreated(await securityApi.createAsset(body));
    } catch (err) {
      toast.error(err?.message || "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  if (created) {
    return (
      <Page title="QR ready" backTo="/security" background="#FBF8F3">
        <Card style={{ alignItems: "center", padding: 20 }}>
          {tagUnderReview(created.tag) ? <QrUnderReview tag={created.tag} size={180} /> : <QrImage svg={created.tag?.qrSvg} size={200} />}
          <Text style={{ marginTop: 12, fontSize: 18, fontWeight: "700", color: INK }}>{created.label}</Text>
          <Text style={styles.small}>{created.tag?.displayCode}</Text>
          <Text style={[styles.body, { textAlign: "center", marginTop: 8 }]}>
            {tagUnderReview(created.tag)
              ? "We're reviewing this QR. You'll be notified once it's approved and you can print the sticker."
              : "Download the sticker, print it and stick it where people will see it."}
          </Text>
        </Card>
        <PrimaryButton variant="dark" style={{ marginTop: 16 }} title="Open tag" onPress={() => router.replace(`/security/tags/${created.id}`)} />
        <PrimaryButton variant="outline" style={{ marginTop: 10 }} title="Add another" onPress={() => (setCreated(null), setType(null), setLabelTouched(false))} />
      </Page>
    );
  }

  if (!type) {
    return (
      <Page title="What do you want to protect?" backTo="/security" background="#FBF8F3">
        {ASSET_TYPES.map(({ value, title, text, Icon, tint, ink }) => (
          <Card key={value} onPress={() => setType(value)} style={{ marginBottom: 10, flexDirection: "row", gap: 12, alignItems: "center" }}>
            <View style={[styles.tileIcon, { backgroundColor: tint }]}>
              <Icon size={20} color={ink} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15, fontWeight: "700", color: INK }}>{title}</Text>
              <Text style={styles.small}>{text}</Text>
            </View>
            <ChevronRight size={18} color={SLATE[300]} />
          </Card>
        ))}
        <Card onPress={() => router.push("/security/drivers?invite=1")} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
          <View style={[styles.tileIcon, { backgroundColor: "#EDE6F6" }]}>
            <IdCard size={20} color="#5B3E96" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15, fontWeight: "700", color: INK }}>Driver</Text>
            <Text style={styles.small}>Add your hired driver and see them live while on duty.</Text>
          </View>
          <ChevronRight size={18} color={SLATE[300]} />
        </Card>
      </Page>
    );
  }

  const meta = ASSET_TYPES.find((t) => t.value === type);
  return (
    <Page
      title={`Add ${meta.title.toLowerCase()}`}
      onBack={() => (params.type ? router.back() : setType(null))}
      background="#FBF8F3"
      footer={<PrimaryButton variant="dark" loading={saving} title="Create QR" onPress={submit} />}
    >
      {type === "vehicle" ? (
        <>
          <Text style={styles.label}>Type</Text>
          <Chips options={VEHICLE_KINDS} value={form.vehicle.kind} onChange={(v) => set("vehicle", "kind", v)} />
          <Field
            label="Number plate (optional)"
            hint="Private. Helps you tell vehicles apart."
            error={errors.plateNo}
            placeholder="MH 12 AB 1234"
            autoCapitalize="characters"
            value={form.vehicle.plateNo}
            onChangeText={(v) => set("vehicle", "plateNo", v.toUpperCase())}
          />
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Field style={{ flex: 1 }} label="Colour (optional)" placeholder="White" value={form.vehicle.color} onChangeText={(v) => set("vehicle", "color", v)} />
            <Field style={{ flex: 1 }} label="Model (optional)" placeholder="Swift" value={form.vehicle.model} onChangeText={(v) => set("vehicle", "model", v)} />
          </View>
        </>
      ) : null}
      {type === "person" ? (
        <>
          <Field label="First name" error={errors.firstName} placeholder="Aarav" value={form.person.firstName} onChangeText={(v) => set("person", "firstName", v)} />
          <Text style={styles.label}>Relation (optional)</Text>
          <Chips options={RELATIONS} value={form.person.relation} onChange={(v) => set("person", "relation", v)} />
          <Field
            label="Private notes (optional)"
            hint="Allergies, medical needs — for you only."
            placeholder="e.g. Asthma, carries inhaler"
            value={form.person.notes}
            onChangeText={(v) => set("person", "notes", v)}
          />
          <Pressable onPress={() => setForm((f) => ({ ...f, guardianConsent: !f.guardianConsent }))} style={styles.consent}>
            <Switch value={form.guardianConsent} onValueChange={(v) => setForm((f) => ({ ...f, guardianConsent: v }))} />
            <Text style={[styles.body, { flex: 1 }]}>{"I am this person's parent or guardian, or they agreed to this QR."}</Text>
          </Pressable>
          {errors.consent ? <Text style={{ fontSize: 12, color: "#DC2626" }}>{errors.consent}</Text> : null}
        </>
      ) : null}
      {type === "item" ? (
        <>
          <Text style={styles.label}>What is it?</Text>
          <Chips options={ITEM_CATEGORIES} value={form.item.category} onChange={(v) => set("item", "category", v)} />
          <Field
            label="Description (optional)"
            placeholder="Black backpack, brown Labrador…"
            value={form.item.description}
            onChangeText={(v) => set("item", "description", v)}
          />
        </>
      ) : null}
      <Field
        label="Name shown when scanned"
        error={errors.label}
        placeholder={type === "item" ? "Bruno / Black backpack" : "Name"}
        value={label}
        onChangeText={(v) => {
          setLabelTouched(true);
          setForm((f) => ({ ...f, label: v }));
        }}
      />
    </Page>
  );
}

const STICKERS = {
  vehicle: { label: "Vehicle sticker", sub: "Big windscreen sticker + a spare", Icon: StickyNote },
  card: { label: "Wallet / ID card", sub: "Card size, 6 per page", Icon: CreditCard },
  sheet: { label: "Small tags", sub: "8 copies for bags, keys, collars", Icon: Grid3x3 },
};
const STICKER_ORDER = { vehicle: ["vehicle", "sheet", "card"], person: ["card", "sheet", "vehicle"], self: ["card", "sheet", "vehicle"], item: ["sheet", "card", "vehicle"] };
const PREFS = [
  { key: "push", label: "App notification", sub: "Instant, free", Icon: Bell },
  { key: "whatsapp", label: "WhatsApp", sub: "For important & urgent alerts", Icon: MessageCircle },
  { key: "sms", label: "SMS", sub: "For urgent alerts only", Icon: MessageSquare },
];

export function AssetDetailScreen() {
  const { id } = useLocalSearchParams();
  const [busy, setBusy] = useState("");
  const [editing, setEditing] = useState(null);
  const { data: asset, setData, loading, reload, refreshing, refresh } = useLoad(() => securityApi.getAsset(id), [id]);

  const run = async (name, fn) => {
    setBusy(name);
    try {
      await fn();
    } catch (e) {
      toast.error(e?.message || "That did not work. Please try again.");
    } finally {
      setBusy("");
    }
  };

  if (loading) return <Page title="QR tag" backTo="/security/tags"><Loader /></Page>;
  if (!asset) return <Page title="QR tag" backTo="/security/tags"><EmptyState title="Tag not found" /></Page>;

  const paused = asset.tag?.status === "paused";
  const isSelf = asset.type === "self";
  const inReview = tagUnderReview(asset.tag);

  return (
    <Page
      title={asset.label}
      subtitle={`${TYPE_LABEL[asset.type] || ""} · ${asset.assetNo}`}
      backTo="/security/tags"
      refreshing={refreshing}
      onRefresh={refresh}
      background="#FBF8F3"
      right={
        <Pressable onPress={() => setEditing({ label: asset.label })} style={styles.editBtn}>
          <Text style={{ fontSize: 12, fontWeight: "700", color: SLATE[700] }}>Edit</Text>
        </Pressable>
      }
    >
      <Card style={{ alignItems: "center", padding: 20 }}>
        {inReview ? <QrUnderReview tag={asset.tag} size={220} /> : <QrImage svg={asset.tag?.qrSvg} size={220} dim={paused} />}
        <Text style={{ marginTop: 10, fontSize: 15, letterSpacing: 2, fontWeight: "700", color: INK }}>{asset.tag?.displayCode}</Text>
        <View style={{ flexDirection: "row", gap: 22, marginTop: 12 }}>
          {[
            ["Scans", asset.tag?.scanCount || 0],
            ["Last 7 days", asset.stats?.scansLast7d || 0],
            ["Alerts", asset.tag?.alertCount || 0],
          ].map(([k, v]) => (
            <View key={k} style={{ alignItems: "center" }}>
              <Text style={{ fontSize: 18, fontWeight: "800", color: INK }}>{v}</Text>
              <Text style={styles.small}>{k}</Text>
            </View>
          ))}
        </View>
        {asset.tag?.lastScannedAt ? <Text style={styles.small}>Last scanned {timeAgo(asset.tag.lastScannedAt)}</Text> : null}
        {asset.tag?.url ? (
          <Pressable onPress={() => Linking.openURL(asset.tag.url)}>
            <Text style={{ marginTop: 8, fontSize: 12.5, fontWeight: "600", color: GOLD_DEEP }}>Preview what people see when they scan</Text>
          </Pressable>
        ) : null}
      </Card>

      {editing ? (
        <Card style={{ marginTop: 14 }}>
          <Field label="Name shown when scanned" value={editing.label} onChangeText={(v) => setEditing({ label: v })} hint={asset.type === "person" ? "First name or nickname only." : undefined} />
          <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
            <PrimaryButton variant="outline" style={{ flex: 1 }} title="Cancel" onPress={() => setEditing(null)} />
            <PrimaryButton
              variant="dark"
              style={{ flex: 1 }}
              loading={busy === "edit"}
              title="Save"
              onPress={() =>
                run("edit", async () => {
                  const updated = await securityApi.updateAsset(id, { label: editing.label.trim() });
                  setData((a) => ({ ...a, ...updated }));
                  setEditing(null);
                  toast.success("Saved");
                })
              }
            />
          </View>
        </Card>
      ) : null}

      {!inReview ? (
        <Section title="Download & print">
          {(STICKER_ORDER[asset.type] || STICKER_ORDER.item).map((key) => {
            const s = STICKERS[key];
            return (
              <ListRow
                key={key}
                icon={s.Icon}
                title={s.label}
                subtitle={busy === key ? "Preparing…" : s.sub}
                onPress={() =>
                  run(key, async () => {
                    await securityApi.downloadSticker(asset.id, key, `qr-${asset.assetNo}-${key}.pdf`);
                  })
                }
              />
            );
          })}
        </Section>
      ) : null}

      {asset.person?.notes ? (
        <Section title="Private notes">
          <Card><Text style={styles.body}>📝 {asset.person.notes}</Text></Card>
        </Section>
      ) : null}

      <Section title="How should we alert you?">
        <Card>
          {PREFS.map(({ key, label, sub, Icon }) => (
            <View key={key} style={styles.prefRow}>
              <Icon size={17} color={GOLD_DEEP} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: "600", color: INK }}>{label}</Text>
                <Text style={styles.small}>{sub}</Text>
              </View>
              <Switch
                value={asset.alertPrefs?.[key] !== false}
                onValueChange={(v) =>
                  run(`pref-${key}`, async () => {
                    setData((a) => ({ ...a, alertPrefs: { ...a.alertPrefs, [key]: v } }));
                    await securityApi.updateAsset(id, { alertPrefs: { [key]: v } }).catch((e) => {
                      reload();
                      throw e;
                    });
                  })
                }
              />
            </View>
          ))}
          {asset.type === "vehicle" ? (
            <View style={styles.prefRow}>
              <IdCard size={17} color={GOLD_DEEP} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: "600", color: INK }}>Also alert my driver</Text>
                <Text style={styles.small}>When a driver is on duty with this vehicle</Text>
              </View>
              <Switch
                value={asset.alertPrefs?.notifyOnDutyDriver !== false}
                onValueChange={(v) =>
                  run("pref-driver", async () => {
                    setData((a) => ({ ...a, alertPrefs: { ...a.alertPrefs, notifyOnDutyDriver: v } }));
                    await securityApi.updateAsset(id, { alertPrefs: { notifyOnDutyDriver: v } });
                  })
                }
              />
            </View>
          ) : null}
        </Card>
      </Section>

      {asset.recentAlerts?.length ? (
        <Section title="Recent alerts">
          {asset.recentAlerts.map((a) => (
            <AlertRow key={a.id} alert={{ ...a, assetLabel: asset.label }} onPress={() => router.push({ pathname: "/security/alerts", params: { focus: a.id } })} />
          ))}
        </Section>
      ) : null}

      <Section title="Manage">
        <PrimaryButton
          variant="outline"
          loading={busy === "pause"}
          title={paused ? "Turn QR back on" : "Pause this QR"}
          onPress={() =>
            run("pause", async () => {
              const tag = await securityApi.setTagStatus(id, paused ? "active" : "paused");
              setData((a) => ({ ...a, tag: { ...a.tag, ...tag } }));
              toast.success(paused ? "QR is active again" : "QR paused — scans show it as inactive");
            })
          }
        />
        <PrimaryButton
          variant="outline"
          style={{ marginTop: 8 }}
          loading={busy === "rotate"}
          title="Replace QR (old sticker stops working)"
          onPress={() =>
            run("rotate", async () => {
              const tag = await securityApi.rotateTag(id);
              setData((a) => ({ ...a, tag: { ...a.tag, ...tag } }));
              toast.success("New QR made. Print the new sticker.");
            })
          }
        />
        {!isSelf ? (
          <PrimaryButton
            tone="#DC2626"
            style={{ marginTop: 8 }}
            loading={busy === "remove"}
            title={`Remove ${asset.label}`}
            onPress={() =>
              run("remove", async () => {
                await securityApi.archiveAsset(id);
                toast.success(`${asset.label} removed and its QR switched off`);
                router.dismissTo("/security/tags");
              })
            }
          />
        ) : null}
      </Section>
    </Page>
  );
}

export function AlertsScreen() {
  const { focus } = useLocalSearchParams();
  const [filter, setFilter] = useState("open");
  const [expanded, setExpanded] = useState(focus || null);
  const [busyId, setBusyId] = useState(null);
  const { data, setData, loading, refreshing, refresh, reload } = useLoad(
    () => securityApi.listAlerts({ status: filter || undefined, limit: 50 }),
    [filter],
  );
  const alerts = data?.alerts || [];

  const setStatus = async (alert, status, quiet) => {
    setBusyId(alert.id);
    try {
      const updated = await securityApi.updateAlert(alert.id, status);
      setData((d) => ({
        ...d,
        unread: Math.max(0, (d.unread || 0) - (alert.status === "new" && status !== "new" ? 1 : 0)),
        alerts: d.alerts.map((x) => (x.id === alert.id ? { ...x, ...updated } : x)).filter((x) => filter !== "open" || ["new", "seen"].includes(x.status)),
      }));
      if (!quiet) toast.success(status === "resolved" ? "Marked as resolved" : status === "spam" ? "Marked as spam — thanks, this helps stop abuse" : "Updated");
    } catch (e) {
      if (!quiet) toast.error(e?.message || "Could not update");
    } finally {
      setBusyId(null);
    }
  };

  const open = (a) => {
    setExpanded((x) => (x === a.id ? null : a.id));
    if (a.status === "new") setStatus(a, "seen", true);
  };

  return (
    <Page
      title="Alerts"
      backTo="/security"
      refreshing={refreshing}
      onRefresh={refresh}
      background="#FBF8F3"
      right={
        data?.unread ? (
          <Pressable
            onPress={async () => {
              try {
                const { updated } = await securityApi.markAllSeen();
                toast.success(`${updated || 0} marked as read`);
                reload();
              } catch (e) {
                toast.error(e?.message || "Could not update");
              }
            }}
            style={styles.editBtn}
          >
            <CheckCheck size={15} color={SLATE[700]} />
          </Pressable>
        ) : null
      }
    >
      <Tabs
        value={filter}
        onChange={setFilter}
        tabs={[
          { value: "open", label: "Open" },
          { value: "", label: "All" },
          { value: "resolved", label: "Resolved" },
        ]}
      />
      <View style={{ marginTop: 12 }}>
        {loading ? (
          <Loader />
        ) : alerts.length ? (
          alerts.map((a) => (
            <AlertRow
              key={a.id}
              alert={a}
              onPress={() => open(a)}
              actions={
                expanded === a.id ? (
                  <View style={{ marginTop: 10 }}>
                    <View style={{ backgroundColor: "#F7F3EC", borderRadius: 10, padding: 10 }}>
                      <Text style={styles.small}>
                        {a.alertNo} · {formatDate(a.createdAt, true)}
                      </Text>
                      <Text style={styles.small}>
                        Sent via:{" "}
                        {Object.entries(a.channels || {})
                          .filter(([, c]) => c?.status === "sent")
                          .map(([k]) => ({ push: "App", whatsapp: "WhatsApp", sms: "SMS" })[k] || k)
                          .join(", ") || "in-app"}
                      </Text>
                    </View>
                    <View style={{ flexDirection: "row", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                      {a.status !== "resolved" ? (
                        <PrimaryButton variant="dark" style={{ height: 36, flexGrow: 1 }} loading={busyId === a.id} title="Resolved" onPress={() => setStatus(a, "resolved")} />
                      ) : null}
                      <PrimaryButton variant="outline" style={{ height: 36, flexGrow: 1 }} title="Open tag" onPress={() => router.push(`/security/tags/${a.assetId}`)} />
                      {a.status !== "spam" ? (
                        <PrimaryButton variant="outline" style={{ height: 36, flexGrow: 1 }} title="Spam" onPress={() => setStatus(a, "spam")} />
                      ) : null}
                    </View>
                  </View>
                ) : null
              }
            />
          ))
        ) : (
          <EmptyState
            icon={BellOff}
            title={filter === "open" ? "No open alerts" : "No alerts yet"}
            detail="When someone scans one of your QRs and sends an alert, you'll get a notification and it will appear here."
            action={<PrimaryButton variant="outline" title="View my tags" onPress={() => router.push("/security/tags")} />}
          />
        )}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  small: { fontSize: 12, color: SLATE[500], marginTop: 2 },
  body: { fontSize: 13, color: SLATE[700], lineHeight: 19 },
  label: { fontSize: 12.5, fontWeight: "700", color: SLATE[700], marginTop: 14, marginBottom: 6 },
  hero: { backgroundColor: "#1C1A17", borderRadius: 26, padding: 18 },
  heroPill: { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start", backgroundColor: "rgba(255,255,255,0.1)", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  heroText: { marginTop: 8, fontSize: 12, color: "rgba(255,255,255,0.6)", lineHeight: 17 },
  heroBtn: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, paddingHorizontal: 13, height: 36 },
  banner: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, padding: 14, marginTop: 12 },
  bannerIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 },
  tile: { width: "48.5%", borderRadius: 20 },
  tileIcon: { width: 44, height: 44, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  tileCount: { position: "absolute", right: 12, top: 12, minWidth: 22, alignItems: "center", backgroundColor: "#F3EFE8", borderRadius: 999, paddingHorizontal: 6 },
  stepDot: { width: 34, height: 34, borderRadius: 17, backgroundColor: "#F3EFE8", alignItems: "center", justifyContent: "center" },
  alertIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  editBtn: { backgroundColor: SLATE[100], borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  prefRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: SLATE[100] },
  consent: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 14 },
});
