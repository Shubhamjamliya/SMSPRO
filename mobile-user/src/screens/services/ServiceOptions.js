// The choices on a service page (web PremiumServiceDetailPage): option groups, variants, duration,
// subscription plans and the admin's custom fields.
import { LinearGradient } from "expo-linear-gradient";
import { CircleCheck, Clock, Info, SlidersHorizontal } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import hs from "../../api/homeservice";
import ImageSourcePicker from "../../components/account/ImageSourcePicker";
import { errorMessage, useAction } from "../../components/kit";
import { AddPill, H, HsButton, idOf, Media, PASTELS, SheetHead } from "../../components/services/ui";
import { BottomSheet, Text, toast, useScopedFont } from "../../components/ui";
import { locateMe } from "../../lib/locate";
import { Radio } from "./PackageParts";
import { durationOptions, durationPrice, durationText } from "./pricing";

const byPrice = (key) => (a, b) => (Number(a[key]) || 0) - (Number(b[key]) || 0);

// ---------- Option groups ----------

function Option({ item, line, busy, onStep, onInfo }) {
  const picture = Boolean(item.imageUrl);
  return (
    <View style={[styles.option, picture ? { height: 90 } : { padding: 16 }]}>
      {picture ? <Media src={item.imageUrl} width={96} style={{ width: 96, height: 90 }} /> : null}
      <View style={[{ flex: 1, justifyContent: "space-between" }, picture && { padding: 8 }]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text numberOfLines={picture ? 1 : 2} style={{ flexShrink: 1, fontSize: picture ? 12 : 14, fontWeight: picture ? "700" : "600", color: H.text }}>{item.title}</Text>
          {item.description || item.duration ? <Pressable accessibilityLabel={`About ${item.title}`} hitSlop={10} onPress={onInfo}><Info size={14} color={H.muted} /></Pressable> : null}
        </View>
        {picture ? <Text style={{ fontSize: 12, fontWeight: "700", color: H.brand }}>{Number(item.price) > 0 ? `₹${item.price}` : ""}</Text> : null}
      </View>
      <View style={picture ? { justifyContent: "flex-end", padding: 8 } : { alignItems: "flex-end", gap: 8 }}>
        {!picture && Number(item.price) > 0 ? <Text style={{ fontWeight: "700", color: H.brand }}>₹{item.price}</Text> : null}
        <AddPill quantity={line?.serviceCount || (line ? 1 : 0)} busy={busy} onAdd={() => onStep(1)} onIncrease={() => onStep(1)} onDecrease={() => onStep(-1)} />
      </View>
    </View>
  );
}

export function OptionGroups({ groups, lineNamed, busyId, onStep }) {
  const { width } = useWindowDimensions();
  const [group, setGroup] = useState(null);
  const [shown, setShown] = useState(null);
  const [info, setInfo] = useState(null);
  const [infoShown, setInfoShown] = useState(null);
  const tile = (width - 28 - 24) / 3 - 0.1;
  const openGroup = (g) => { setShown(g); setGroup(g); };
  return (
    <View style={{ gap: 12, marginTop: 20 }}>
      <Text heading style={styles.heading}>Service Categories</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {groups.map((g, i) => {
          const color = PASTELS[i % PASTELS.length];
          return g.iconUrl ? (
            <Pressable key={idOf(g) || i} onPress={() => openGroup(g)} style={[styles.group, { width: tile, justifyContent: "flex-end", borderColor: H.border }]}>
              <Media src={g.iconUrl} width={tile} style={StyleSheet.absoluteFill} />
              <LinearGradient colors={["transparent", "rgba(0,0,0,0.2)", "rgba(0,0,0,0.8)"]} style={StyleSheet.absoluteFill} />
              <Text numberOfLines={2} style={{ padding: 8, fontSize: 10, lineHeight: 12.5, fontWeight: "900", color: "#fff" }}>{g.title}</Text>
            </Pressable>
          ) : (
            <Pressable key={idOf(g) || i} onPress={() => openGroup(g)} style={[styles.group, { width: tile, padding: 8, alignItems: "center", justifyContent: "center", borderColor: color.border, backgroundColor: color.bg }]}>
              <View style={styles.groupLetter}><Text style={{ fontSize: 12, fontWeight: "900", color: color.text }}>{g.title?.[0]?.toUpperCase() || "S"}</Text></View>
              <Text numberOfLines={2} style={{ fontSize: 10, lineHeight: 12.5, fontWeight: "700", textAlign: "center", color: color.text }}>{g.title}</Text>
            </Pressable>
          );
        })}
      </View>
      <BottomSheet visible={Boolean(group)} onClose={() => setGroup(null)} style={styles.sheet}>
        <SheetHead title={`${shown?.title || ""} Options & Packages`} onClose={() => setGroup(null)} />
        <ScrollView contentContainerStyle={{ gap: 12, padding: 20, paddingBottom: 32 }}>
          <Text style={{ fontSize: 12, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase", color: H.muted }}>Available Options:</Text>
          {[...(shown?.items || [])].sort(byPrice("price")).map((item) => (
            <Option key={idOf(item) || item.title} item={item} line={lineNamed(item.title)} busy={busyId === `group:${item.title}`} onStep={(by) => onStep(item, by)} onInfo={() => { setInfoShown(item); setInfo(item); }} />
          ))}
        </ScrollView>
        <BottomSheet visible={Boolean(info)} onClose={() => setInfo(null)} style={styles.sheet}>
          <SheetHead title={`${infoShown?.title || ""} Info`} size={14} onClose={() => setInfo(null)} />
          <ScrollView contentContainerStyle={{ gap: 12, padding: 20, paddingBottom: 32 }}>
            {infoShown?.duration ? <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Clock size={13} color={H.brand} /><Text style={{ fontSize: 12, fontWeight: "700", color: H.text }}>{infoShown.duration}</Text></View> : null}
            {infoShown?.description ? <Text style={{ fontSize: 12, lineHeight: 19.5, color: H.sub }}>{infoShown.description}</Text> : null}
            <Text style={{ paddingTop: 8, borderTopWidth: 1, borderTopColor: H.border, fontWeight: "900", color: H.brand }}>Price: ₹{infoShown?.price}</Text>
          </ScrollView>
        </BottomSheet>
      </BottomSheet>
    </View>
  );
}

// ---------- Variants ----------

export function Variants({ service, variants, lineNamed, busyId, onStep }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -14, marginVertical: 12 }} contentContainerStyle={{ gap: 10, paddingHorizontal: 14, paddingVertical: 4 }}>
      {[...variants].sort(byPrice("extraPrice")).map((v) => {
        const line = lineNamed(`${service.title} - ${v.title}`);
        return (
          <View key={idOf(v) || v.title} style={styles.variant}>
            <Media src={v.iconUrl || v.image || service.icon || service.image} width={120} style={{ width: "100%", height: 110, borderRadius: 8 }} />
            <Text numberOfLines={2} style={{ minHeight: 32, marginVertical: 9, fontSize: 12, lineHeight: 15.6, fontWeight: "700", color: H.text }}>{v.title}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 8, borderTopWidth: 1, borderTopColor: H.border }}>
              <Text style={{ fontSize: 13, fontWeight: "800", color: H.text }}>₹{v.extraPrice || 0}</Text>
              <AddPill quantity={line?.serviceCount || (line ? 1 : 0)} busy={busyId === idOf(v)} onAdd={() => onStep(v, 1, line)} onIncrease={() => onStep(v, 1, line)} onDecrease={() => onStep(v, -1, line)} style={{ width: 62, height: 26 }} />
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

// ---------- Duration ----------

export function Durations({ service, value, onChange }) {
  return (
    <View style={styles.panel}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 }}>
        <Clock size={14} color={H.brand} />
        <Text heading style={{ fontWeight: "600", color: H.text }}>Select Massage Duration</Text>
      </View>
      <Text style={{ marginBottom: 12, fontSize: 12, lineHeight: 19.5, color: H.sub }}>
        Standard base charge is <Text style={{ fontSize: 12, fontWeight: "600", color: H.brand }}>₹{service.basePrice || 0} for {service.minimumMinutes || 30} Mins</Text>. Extra duration will be charged at ₹{service.pricePerMinute || 0} per 10 Mins.
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {durationOptions(service).map((m) => {
          const on = value === m;
          return (
            <Pressable key={m} accessibilityState={{ selected: on }} onPress={() => onChange(m)} style={[styles.duration, on && { borderColor: H.brand, backgroundColor: "#FFF3E8" }]}>
              <Text style={{ fontSize: 12, fontWeight: "600", color: on ? H.brand : H.text }}>{durationText(m)}</Text>
              <Text style={{ marginTop: 4, fontSize: 12, fontWeight: "500", color: on ? H.brand : H.muted }}>₹{durationPrice(service, m).toFixed(0)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// ---------- Subscription plans ----------

export function Plans({ plans, isAdded, busyId, onSelect }) {
  return (
    <View style={{ gap: 12, marginTop: 20 }}>
      <Text heading style={styles.heading}>Choose Subscription Plan</Text>
      {plans.map((p) => {
        const added = isAdded(p);
        const perks = [
          `${p.visitsCredits || 4} Visits ${p.visitFrequency ? `(${p.visitFrequency})` : "Included"}`,
          p.bookingDiscount > 0 && `${p.bookingDiscount}% Extra Discount`,
          p.freeInspection && "Free Inspection/Checkup",
          p.prioritySupport && "Priority Support",
          p.memberPricing && "Special Member Prices",
        ].filter(Boolean);
        return (
          <View key={p.title} style={[styles.plan, added && { borderColor: "#8FD9BC", backgroundColor: "#F0FBF7" }]}>
            <View style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                  <Text heading style={{ fontWeight: "700", color: H.brand }}>{p.title}</Text>
                  {p.isPopular ? <Text style={styles.popular}>Recommended Plan</Text> : null}
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 }}>
                  <Clock size={12} color={H.sub} />
                  <Text style={{ fontSize: 10.5, fontWeight: "500", color: H.sub }}>Validity: {p.duration || "30 Days"}</Text>
                </View>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: "800", color: H.brand }}>₹{p.price}</Text>
                {Number(p.originalPrice) > Number(p.price) ? <Text style={{ fontSize: 10.5, textDecorationLine: "line-through", color: H.muted }}>₹{p.originalPrice}</Text> : null}
              </View>
            </View>
            <View style={styles.perks}>
              {perks.map((perk) => (
                <View key={perk} style={{ width: "47%", flexDirection: "row", gap: 6 }}>
                  <CircleCheck size={12} color={H.brand} style={{ marginTop: 2 }} />
                  <Text style={{ flex: 1, fontSize: 11, lineHeight: 15, fontWeight: "500", color: H.text }}>{perk}</Text>
                </View>
              ))}
            </View>
            {p.description ? <Text style={{ fontSize: 10.5, lineHeight: 17, color: H.sub }}>{p.description}</Text> : null}
            <HsButton
              title={added ? "Added ✓" : "Select Plan"}
              outline={!added}
              color={added ? "#009966" : H.brand}
              disabled={added}
              busy={busyId === p.title}
              onPress={() => onSelect(p)}
              style={{ alignSelf: "flex-end", height: 32, paddingHorizontal: 16, borderRadius: 8, opacity: 1 }}
              textStyle={{ fontSize: 11 }}
            />
          </View>
        );
      })}
    </View>
  );
}

// ---------- Custom fields ----------

const pad = (n) => String(n).padStart(2, "0");
const asDate = (value, type) => {
  const d = value ? new Date(type === "time" ? `2000-01-01T${value}:00` : `${value}T00:00:00`) : new Date();
  return Number.isNaN(d.getTime()) ? new Date() : d;
};
const fromDate = (d, type) => (type === "time" ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);

function FieldInput({ field, value, onChange }) {
  const font = useScopedFont("400");
  const [open, setOpen] = useState(false);
  const [busy, run] = useAction();
  const type = field.fieldType;
  const options = field.options || [];
  const input = ({ style, ...props }) => <TextInput value={String(value ?? "")} onChangeText={onChange} placeholderTextColor={H.muted} style={[styles.input, font, style]} {...props} />;
  const trigger = (label) => (
    <Pressable onPress={() => setOpen(true)} style={[styles.input, { justifyContent: "center" }]}><Text style={{ color: value ? H.text : H.muted }}>{value || label}</Text></Pressable>
  );

  if (type === "dropdown") {
    return (
      <>
        {trigger("Select Option")}
        <BottomSheet visible={open} onClose={() => setOpen(false)} style={styles.sheet}>
          <SheetHead title={field.label} onClose={() => setOpen(false)} />
          <ScrollView contentContainerStyle={{ paddingVertical: 8 }}>
            {options.map((o) => (
              <Pressable key={o} onPress={() => { onChange(o); setOpen(false); }} style={{ flexDirection: "row", gap: 12, padding: 16, paddingHorizontal: 20 }}><Radio on={value === o} /><Text style={{ color: H.text }}>{o}</Text></Pressable>
            ))}
          </ScrollView>
        </BottomSheet>
      </>
    );
  }
  if (type === "radio") {
    return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, paddingTop: 4 }}>
        {options.map((o) => <Pressable key={o} hitSlop={6} onPress={() => onChange(o)} style={styles.choice}><Radio on={value === o} /><Text style={{ color: H.sub }}>{o}</Text></Pressable>)}
      </View>
    );
  }
  if (type === "checkbox") {
    return (
      <Pressable hitSlop={6} accessibilityRole="checkbox" accessibilityState={{ checked: Boolean(value) }} onPress={() => onChange(!value)} style={styles.choice}>
        <View style={[styles.check, value && { borderColor: H.brand, backgroundColor: H.brand }]}>{value ? <Text style={{ fontSize: 11, lineHeight: 14, fontWeight: "700", color: "#fff" }}>✓</Text> : null}</View>
        <Text style={{ color: H.sub }}>Enable this Option</Text>
      </Pressable>
    );
  }
  if (type === "date" || type === "time") {
    return (
      <>
        {trigger(type === "date" ? "Select date" : "Select time")}
        {open ? <DateTimePicker mode={type} value={asDate(value, type)} onValueChange={(_, d) => { setOpen(false); if (d) onChange(fromDate(d, type)); }} onDismiss={() => setOpen(false)} /> : null}
      </>
    );
  }
  if (type === "image" || type === "file") {
    const upload = (asset) => run(async () => onChange(await hs.uploadFile(asset)), { success: "File uploaded successfully!", errorFallback: "Upload failed" });
    return (
      <>
        <Pressable disabled={busy} onPress={() => setOpen(true)} style={styles.upload}>
          {busy ? <ActivityIndicator size="small" color={H.brand} /> : null}
          <Text style={{ fontSize: 12, fontWeight: "600", color: H.brand }}>{busy ? "Uploading file..." : value ? "Change photo" : "Choose photo"}</Text>
        </Pressable>
        {value ? <Text numberOfLines={1} style={{ fontSize: 10, fontWeight: "700", color: "#008236" }}>UPLOADED</Text> : null}
        <ImageSourcePicker isOpen={open} onClose={() => setOpen(false)} onFileSelect={upload} title={field.label} description="Choose how you want to add your photo." />
      </>
    );
  }
  if (type === "location") {
    const locate = async () => {
      try {
        const p = await locateMe();
        onChange(`${p.lat}, ${p.lng}`);
        toast.success("Location detected!");
      } catch (err) {
        toast.error(errorMessage(err, "Failed to get location"));
      }
    };
    return (
      <View style={{ flexDirection: "row", gap: 8 }}>
        {input({ placeholder: "Latitude, Longitude coordinates", style: { flex: 1 } })}
        <Pressable onPress={locate} style={styles.locate}><Text style={{ fontSize: 12, fontWeight: "600", color: H.brand }}>Locate Me</Text></Pressable>
      </View>
    );
  }
  if (type === "textarea") return input({ multiline: true, style: { height: 84, paddingTop: 10, textAlignVertical: "top" } });
  return input({ keyboardType: type === "number" ? "numeric" : "default" });
}

export function CustomFields({ fields, answers, onAnswer }) {
  return (
    <View style={{ marginTop: 12, paddingVertical: 8, paddingHorizontal: 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 16 }}>
        <View style={{ padding: 6, borderRadius: 10, backgroundColor: "#fff7ed" }}><SlidersHorizontal size={20} color={H.brand} /></View>
        <Text heading style={{ fontWeight: "500", fontSize: 20, lineHeight: 28, color: H.text }}>Custom Options</Text>
      </View>
      <View style={{ gap: 16 }}>
        {fields.map((f) => (
          <View key={f._id || f.name} style={{ gap: 4 }}>
            <Text style={{ fontSize: 12, fontWeight: "600", color: H.sub }}>{f.label}{f.isRequired ? <Text style={{ fontSize: 12, color: H.red }}> *</Text> : null}</Text>
            <FieldInput field={f} value={answers[f.name]} onChange={(v) => onAnswer(f.name, v)} />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 16, lineHeight: 24, fontWeight: "600", letterSpacing: -0.4, color: H.text },
  group: { minHeight: 76, borderWidth: 1, borderRadius: 8, overflow: "hidden" },
  groupLetter: { width: 28, height: 28, marginBottom: 4, borderRadius: 4, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.9)" },
  sheet: { borderTopLeftRadius: 14, borderTopRightRadius: 14, backgroundColor: "#fff" },
  option: { flexDirection: "row", borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff", overflow: "hidden" },
  variant: { width: 148, padding: 10, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: H.card },
  panel: { marginTop: 20, padding: 16, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: H.card },
  duration: { width: "48.5%", alignItems: "center", padding: 12, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: H.card },
  plan: { gap: 10, padding: 14, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: H.card },
  popular: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, overflow: "hidden", backgroundColor: H.brand, fontSize: 9, fontWeight: "700", textTransform: "uppercase", color: "#fff" },
  perks: { flexDirection: "row", flexWrap: "wrap", columnGap: 10, rowGap: 6, padding: 10, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff" },
  input: { minHeight: 44, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, borderWidth: 1, borderColor: H.border, backgroundColor: H.card, fontSize: 14, color: H.text },
  choice: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4 },
  check: { width: 18, height: 18, borderRadius: 4, borderWidth: 1.5, borderColor: "#d1d5dc", alignItems: "center", justifyContent: "center" },
  upload: { alignSelf: "flex-start", flexDirection: "row", gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, backgroundColor: "#fff7ed" },
  locate: { justifyContent: "center", paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: "#ffedd4", backgroundColor: "#fff7ed" },
});
