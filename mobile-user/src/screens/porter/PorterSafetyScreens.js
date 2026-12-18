// Web porter/user/pages/CancelBooking.jsx, SOS.jsx and EmergencyContacts.jsx. On the web, cancel
// never reaches the server and SOS only shows a message; here both do what they say.
import { router, useFocusEffect } from "expo-router";
import { CircleAlert, MapPin, Phone, Plus, Shield, Trash2, TriangleAlert, User } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Keyboard, Linking, Platform, Pressable, Share, StyleSheet, TextInput, View } from "react-native";
import { CANCEL_REASONS, porterApi } from "../../api/porter";
import { useAction } from "../../components/kit";
import { Btn, CallButton, creamCard, CreamLabel, CreamPage, PorterSheet } from "../../components/porter/ui";
import { Text, toast, useScopedFont } from "../../components/ui";
import { CONTACTS_KEY, usePorter } from "../../context/PorterContext";
import { locateMe } from "../../lib/locate";
import { goTo, useAppBack } from "../../navigation/back";
import { store } from "../../storage";
import { isPaid, ORANGE } from "./lib";
import useTrip from "./useTrip";

export function PorterCancelScreen() {
  const back = useAppBack();
  const { activeTripId, ready, resetBooking } = usePorter();
  const { trip } = useTrip(activeTripId, { every: 0 });
  const [reason, setReason] = useState("");
  const [cancelled, setCancelled] = useState(null);
  const [busy, run] = useAction();
  if (!ready) return null;

  if (cancelled) {
    return (
      <CreamPage title="Booking cancelled" onBack={() => goTo("/porter")} footer={<Btn title="Back to home" onPress={() => goTo("/porter")} />}>
        <View style={{ alignItems: "center", paddingVertical: 48 }}>
          <View style={styles.big}>
            <CircleAlert size={32} color="#6a7282" />
          </View>
          <Text heading style={{ fontSize: 18, lineHeight: 27, fontWeight: "800", color: "#101828" }}>Shipment cancelled</Text>
          <Text style={{ marginTop: 8, textAlign: "center", fontSize: 13, lineHeight: 19.5, color: "#6a7282" }}>
            Your parcel booking has been cancelled. {cancelled.paid ? "You already paid for this trip. Contact support about your refund." : "No charges applied."}
          </Text>
          {cancelled.paid ? <Btn outline title="Contact support" onPress={() => router.push("/profile/support?backTo=/porter")} style={{ marginTop: 20, paddingHorizontal: 24 }} /> : null}
        </View>
      </CreamPage>
    );
  }

  const cancel = () =>
    run(async () => {
      const done = await porterApi.cancelTrip(activeTripId, { reason });
      setCancelled({ paid: isPaid(done) || isPaid(trip) });
      resetBooking();
    }, { errorFallback: "Could not cancel this booking." });

  return (
    <CreamPage
      title="Cancel booking"
      subtitle={trip?.tripNumber || "Active shipment"}
      footer={
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Btn outline title="Keep booking" onPress={back} style={{ flex: 1 }} />
          <Btn title="Cancel shipment" busy={busy} disabled={!reason || !activeTripId} onPress={cancel} style={{ flex: 1 }} />
        </View>
      }
    >
      <View style={styles.warning}>
        <Text style={{ fontSize: 13, lineHeight: 19.5, fontWeight: "600", color: "#973c00" }}>Cancelling after a partner is assigned may incur a small cancellation fee on future bookings.</Text>
      </View>
      <CreamLabel>Reason for cancellation</CreamLabel>
      <View style={{ gap: 8 }}>
        {CANCEL_REASONS.map((r) => {
          const on = r === reason;
          return (
            <Pressable key={r} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setReason(r)} style={[styles.option, on && { borderColor: ORANGE, backgroundColor: "#FFF1F1" }]}>
              <View key={String(on)} style={[styles.radio, on && { borderColor: ORANGE, backgroundColor: ORANGE }]} />
              <Text style={{ flex: 1, lineHeight: 21, fontWeight: on ? "700" : "500", color: "#101828" }}>{r}</Text>
            </Pressable>
          );
        })}
      </View>
    </CreamPage>
  );
}

// ---------- SOS ----------

const dial = (number) => Linking.openURL(`tel:${number}`).catch(() => toast.error("Could not open the phone app."));

export function PorterSosScreen() {
  const back = useAppBack();
  const { activeTripId } = usePorter();
  const { trip } = useTrip(activeTripId, { every: 0 });
  const [busy, run] = useAction();

  const message = (at) => {
    const partner = [trip?.driver?.name, trip?.driver?.vehicleNumber].filter(Boolean).join(", ");
    return [
      "I need help during a parcel delivery.",
      at && `My location: https://www.google.com/maps?q=${at.lat},${at.lng}`,
      trip?.tripNumber && `Shipment: ${trip.tripNumber}`,
      partner && `Partner: ${partner}`,
    ].filter(Boolean).join("\n");
  };
  const share = () => run(async () => Share.share({ message: message(await locateMe()) }), { errorFallback: "Could not share your location." });
  const alert = () =>
    run(async () => {
      const contacts = (await store.get(CONTACTS_KEY)) || [];
      if (!contacts.length) {
        toast.error("Add an emergency contact first.");
        router.push("/porter/emergency-contacts");
        return;
      }
      const to = contacts.map((c) => c.phone.replace(/[^\d+]/g, "")).join(Platform.OS === "android" ? ";" : ",");
      // Asking for help must not fail because the location is off or slow.
      const at = await Promise.race([locateMe().catch(() => null), new Promise((done) => setTimeout(done, 8000))]);
      await Linking.openURL(`sms:${to}?body=${encodeURIComponent(message(at))}`);
    }, { errorFallback: "Could not open the messages app." });

  const options = [
    ["🚔", "Call Police (100)", () => dial(100), true],
    ["🚑", "Call Ambulance (108)", () => dial(108), true],
    ["📍", "Share live location", share],
    ["📞", "Alert emergency contacts", alert],
    ["⚠️", "Report safety issue", () => router.push("/profile/report-safety-emergency?backTo=/porter/sos")],
  ];
  return (
    <CreamPage title="Safety & SOS" subtitle="Emergency assistance for your shipment">
      <View style={styles.intro}>
        <Shield size={32} color={ORANGE} />
        <View style={{ flex: 1 }}>
          <Text style={{ lineHeight: 21, fontWeight: "700", color: "#101828" }}>Your safety matters</Text>
          <Text style={{ fontSize: 12, lineHeight: 18, color: "#4a5565" }}>Use SOS only in genuine emergencies during parcel pickup or delivery.</Text>
        </View>
      </View>
      <View style={{ gap: 8, marginBottom: 16 }}>
        {options.map(([icon, label, onPress, urgent]) => (
          <Pressable key={label} accessibilityRole="button" disabled={busy && !urgent} onPress={onPress} style={[styles.sos, urgent && { borderColor: `${ORANGE}4D`, backgroundColor: "#FFF1F1" }, busy && !urgent && { opacity: 0.6 }]}>
            <Text style={{ fontSize: 24, lineHeight: 32 }}>{icon}</Text>
            <Text style={{ fontSize: 15, lineHeight: 22.5, fontWeight: "700", color: "#101828" }}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable accessibilityRole="button" onPress={() => router.push("/porter/emergency-contacts")} style={[creamCard, styles.manage]}>
        <Phone size={16} color={ORANGE} />
        <Text style={{ flex: 1, lineHeight: 21, fontWeight: "700", color: "#101828" }}>Manage emergency contacts</Text>
        <MapPin size={16} color="#99a1af" />
      </Pressable>
      <View style={styles.misuse}>
        <TriangleAlert size={16} color="#e17100" style={{ marginTop: 2 }} />
        <Text style={{ flex: 1, fontSize: 11, lineHeight: 16.5, color: "#973c00" }}>Misuse of SOS may result in account suspension.</Text>
      </View>
      <Btn outline title="Back to shipment" onPress={back} style={{ marginTop: 16 }} />
    </CreamPage>
  );
}

// ---------- Emergency contacts (kept on this phone, removed on logout) ----------

const BLANK = { name: "", phone: "", relation: "Family" };

export function PorterContactsScreen() {
  const font = useScopedFont("500");
  const [contacts, setContacts] = useState([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(BLANK);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      store.get(CONTACTS_KEY).then((saved) => alive && setContacts(saved || []));
      return () => {
        alive = false;
      };
    }, []),
  );

  const save = (next) => {
    setContacts(next);
    store.set(CONTACTS_KEY, next);
  };
  const add = () => {
    const name = form.name.trim();
    const digits = form.phone.replace(/\D/g, "");
    if (!name) return toast.error("Enter the contact's name");
    if (digits.length < 10 || digits.length > 13) return toast.error("Enter a valid phone number");
    save([...contacts, { id: `ec${Date.now()}`, name, phone: form.phone.trim(), relation: form.relation.trim() || "Contact" }]);
    Keyboard.dismiss();
    setForm(BLANK);
    return setOpen(false);
  };

  return (
    <CreamPage
      title="Emergency contacts"
      subtitle="Messaged from Safety & SOS"
      right={
        <Pressable accessibilityLabel="Add contact" onPress={() => setOpen(true)} style={styles.add}>
          <Plus size={20} color={ORANGE} />
        </Pressable>
      }
    >
      <Text style={{ marginBottom: 16, fontSize: 13, lineHeight: 19.5, color: "#6a7282" }}>
        {'"Alert emergency contacts" opens a message to these people with your location and shipment details. They are saved only on this phone.'}
      </Text>
      <View style={{ gap: 8 }}>
        {contacts.map((c) => (
          <View key={c.id} style={[creamCard, { flexDirection: "row", alignItems: "center", gap: 12, padding: 16 }]}>
            <View style={styles.person}>
              <User size={20} color={ORANGE} />
            </View>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ lineHeight: 21, fontWeight: "700", color: "#101828" }}>{c.name}</Text>
              <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 18, color: "#6a7282" }}>{c.relation} · {c.phone}</Text>
            </View>
            <CallButton phone={c.phone} color={ORANGE} size={36} />
            <Pressable accessibilityLabel={`Remove ${c.name}`} hitSlop={8} onPress={() => save(contacts.filter((x) => x.id !== c.id))} style={styles.remove}>
              <Trash2 size={16} color="#99a1af" />
            </Pressable>
          </View>
        ))}
        {contacts.length ? null : (
          <View style={[creamCard, { alignItems: "center", paddingHorizontal: 24, paddingVertical: 32 }]}>
            <Text style={{ fontWeight: "700", color: "#101828" }}>No contacts yet</Text>
            <Btn title="Add contact" icon={Plus} onPress={() => setOpen(true)} style={{ marginTop: 16, paddingHorizontal: 24 }} />
          </View>
        )}
      </View>
      <PorterSheet visible={open} onClose={() => setOpen(false)} title="Add emergency contact" handle>
        <View style={{ gap: 12, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 20 }}>
          {[["name", "Contact name", { autoCapitalize: "words", maxLength: 60 }], ["phone", "Phone number", { keyboardType: "phone-pad", maxLength: 17 }], ["relation", "Relation (e.g. Family, Friend)", { maxLength: 30 }]].map(([key, placeholder, props]) => (
            <TextInput key={key} value={form[key]} onChangeText={(v) => setForm((f) => ({ ...f, [key]: v }))} placeholder={placeholder} accessibilityLabel={placeholder} placeholderTextColor="#99a1af" style={[styles.input, font]} {...props} />
          ))}
          <Btn title="Save contact" onPress={add} />
        </View>
      </PorterSheet>
    </CreamPage>
  );
}

const styles = StyleSheet.create({
  big: { width: 64, height: 64, marginBottom: 16, borderRadius: 32, backgroundColor: "#f3f4f6", alignItems: "center", justifyContent: "center" },
  warning: { marginBottom: 16, borderRadius: 24, borderWidth: 1, borderColor: "#fee685", backgroundColor: "#fffbeb", padding: 16 },
  option: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 24, borderWidth: 1, borderColor: "#f3f4f6", backgroundColor: "#fff", padding: 12 },
  radio: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: "#d1d5dc" },
  intro: { marginBottom: 16, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 24, backgroundColor: "#FFF1F1", padding: 16 },
  sos: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 24, borderWidth: 1, borderColor: "#f3f4f6", backgroundColor: "#fff", padding: 16 },
  manage: { marginBottom: 16, flexDirection: "row", alignItems: "center", gap: 8, padding: 16 },
  misuse: { flexDirection: "row", gap: 8, borderRadius: 24, backgroundColor: "#fffbeb", padding: 12 },
  add: { width: 36, height: 36, borderRadius: 18, backgroundColor: "#FFF1F1", alignItems: "center", justifyContent: "center" },
  person: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#FFF1F1", alignItems: "center", justifyContent: "center" },
  remove: { width: 32, height: 32, borderRadius: 16, backgroundColor: "#f9fafb", alignItems: "center", justifyContent: "center" },
  input: { borderRadius: 24, borderWidth: 1, borderColor: "#e5e7eb", paddingHorizontal: 16, paddingVertical: 12, fontSize: 14, color: "#101828" },
});
