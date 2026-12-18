// Port of Frontend/src/modules/taxi/user/pages/Home.jsx: pickup map, the two-stop card, savings and
// popular places; once both stops are set, the split map + booking sheet takes over the page.
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { ArrowLeft, ArrowRight, BadgeIndianRupee, ChevronRight, Crosshair, Gift, Headphones, Navigation2, Percent, ShieldCheck, Wallet } from "lucide-react-native";
import { useRef, useState } from "react";
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { reverseGeocode } from "../../api/places";
import BookingSheet, { MinimizedRide, TripCompleteHero } from "../../components/taxi/BookingSheet";
import { PlaceInput, PlaceSearch } from "../../components/taxi/PlaceSearch";
import { locateMe } from "../../lib/locate";
import { LocateButton, PickupMap, RouteMap } from "../../components/taxi/TaxiMaps";
import { NAV_CLEARANCE } from "../../components/shell/floating";
import ModuleHeader from "../../components/shell/ModuleHeader";
import { useHideModuleNav } from "../../components/shell/ModuleNav";
import { Screen, Text, toast } from "../../components/ui";
import { useCompanyName } from "../../context/AppSettingsContext";
import { useBackOverride } from "../../navigation/back";
import { EM, fareOf, N, ORANGE, placeIcon, placesFor, SEARCHING } from "./lib";
import useTaxiBooking from "./useTaxiBooking";

const SAVINGS = [
  { title: "Save with Wallet", subtitle: "Cashback on prepaid rides", icon: Wallet, colors: [ORANGE, "#FF8A3D"], to: "/wallet?from=taxi" },
  { title: "Save with Promo", subtitle: "Apply codes when you book", icon: Percent, colors: ["#009966", "#00bba7"] },
  { title: "Membership", subtitle: "Priority pickup & exclusive fares", icon: Gift, colors: ["#1d293d", "#45556c"] },
];

const HIGHLIGHTS = [
  ["Safe rides", ShieldCheck],
  ["Fair pricing", BadgeIndianRupee],
  ["24×7 support", Headphones],
];

function LiveCard({ status, onOpen }) {
  const finding = SEARCHING.includes(status);
  const action = finding ? "Back to finding drivers" : status === "awaiting_payment" ? "Open payment" : ["assigned", "arriving"].includes(status) ? "Back to live tracking" : "Open ride details";
  return (
    <View style={styles.card}>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text heading style={{ fontSize: 20, lineHeight: 28, fontWeight: "700", letterSpacing: -0.6, color: N[950] }}>{finding ? "Finding a driver" : "Ride in progress"}</Text>
          <Text style={{ marginTop: 4, lineHeight: 20, color: N[500] }}>{finding ? "Your ride request is still active — tap to continue" : "Resume tracking for your current trip"}</Text>
        </View>
        <Text style={[styles.liveTag, { backgroundColor: finding ? ORANGE : EM[500] }]}>{finding ? "Finding" : "Live"}</Text>
      </View>
      <Pressable accessibilityRole="button" onPress={onOpen} style={[styles.cta, { marginTop: 16, backgroundColor: N[950], boxShadow: undefined }]}>
        <Navigation2 size={16} color="#fff" />
        <Text style={styles.ctaText}>{action}</Text>
      </Pressable>
    </View>
  );
}

function StopsCard({ t, preview, onUseMap, onPickup, onFocus }) {
  const [typed, setTyped] = useState(null); // pickup text while it is being edited
  const shown = preview ? preview.address || "Updating location…" : t.pickup?.address || "";
  const bias = preview || t.pickup;
  return (
    <View style={styles.card}>
      <Text heading style={styles.cardTitle}>Where are you going?</Text>
      <Text style={{ marginTop: 2, fontSize: 12, color: N[500] }}>Set both stops to see fares</Text>
      <View style={{ marginTop: 14, gap: 10 }}>
        <PlaceInput
          value={typed ?? shown}
          onChangeText={setTyped}
          onFocus={onFocus}
          onBlur={() => setTyped(null)}
          onPick={(p) => {
            setTyped(null);
            onPickup(p);
          }}
          placeholder="Pickup location"
          dot={EM[500]}
          bias={bias}
        />
        <PlaceInput
          value={t.dropText}
          onChangeText={(text) => {
            t.setDropText(text);
            if (t.drop) t.setDrop(null);
          }}
          onFocus={onFocus}
          onPick={(p) => {
            t.setDropText(p.address);
            t.setDrop(p);
          }}
          onClear={() => t.setDrop(null)}
          placeholder="Where to?"
          dot={ORANGE}
          bias={bias}
        />
      </View>
      {preview ? (
        <Pressable accessibilityRole="button" onPress={onUseMap} style={styles.useMap}>
          <Crosshair size={14} color="#C2410C" />
          <Text style={{ fontSize: 13, fontWeight: "600", color: "#C2410C" }}>Use map location as pickup</Text>
        </Pressable>
      ) : null}
      <Pressable
        key={t.routeReady} // Android drops the radius when the shadow is added later
        accessibilityRole="button"
        disabled={!t.routeReady}
        onPress={t.showRides}
        style={[styles.cta, { marginTop: 12 }, !t.routeReady && styles.ctaOff]}
      >
        <Text style={[styles.ctaText, !t.routeReady && { color: N[400] }]}>
          {t.routeReady ? "See rides" : t.drop ? "Set a pickup location" : "Enter your destination"}
        </Text>
        {t.routeReady ? <ArrowRight size={16} color="#fff" /> : null}
      </Pressable>
    </View>
  );
}

function Browse({ city, company, onPlace }) {
  return (
    <>
      <View>
        <Text heading style={[styles.h2, { marginBottom: 10 }]}>Savings</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
          {SAVINGS.map(({ title, subtitle, icon: Icon, colors, to }) => (
            <Pressable key={title} accessibilityLabel={title} disabled={!to} onPress={() => router.push(to)}>
              <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.saving}>
                <View style={styles.savingGlow} />
                <View style={styles.savingIcon}>
                  <Icon size={20} color="#fff" />
                </View>
                <Text style={{ marginTop: 14, fontSize: 15, lineHeight: 21, fontWeight: "600", color: "#fff" }}>{title}</Text>
                <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 19, color: "rgba(255,255,255,0.85)" }}>{subtitle}</Text>
                {to ? (
                  <View style={{ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 2 }}>
                    <Text style={{ fontSize: 11, fontWeight: "600", color: "rgba(255,255,255,0.9)" }}>Open wallet</Text>
                    <ChevronRight size={14} color="#fff" />
                  </View>
                ) : null}
              </LinearGradient>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      <View>
        <Text style={styles.explore}>Explore</Text>
        <Text heading style={[styles.h2, { marginTop: 2, marginBottom: 12 }]}>Popular in {city.split(",")[0].trim() || "your city"}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
          {placesFor(city).map((place) => {
            const Icon = placeIcon(place.type);
            return (
              <Pressable key={place.name} accessibilityRole="button" accessibilityLabel={`Ride to ${place.name}`} onPress={() => onPlace(place)} style={styles.place}>
                <View style={styles.placeIcon}>
                  <Icon size={14} color={ORANGE} />
                </View>
                <Text numberOfLines={1} style={{ marginTop: 12, fontWeight: "600", color: N[900] }}>{place.name}</Text>
                <Text style={{ marginTop: 2, fontSize: 12, fontWeight: "500", color: N[500] }}>{place.type}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <LinearGradient colors={["#FFF8F3", "#FFFFFF", "#F8FAFC"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.brand}>
        <Text style={{ fontSize: 11, fontWeight: "600", letterSpacing: 2, textTransform: "uppercase", color: ORANGE }}>Just Order Taxi</Text>
        <Text heading style={styles.brandTitle}>{company} — Made for India, Crafted in Indore.</Text>
        <Text style={{ marginTop: 10, lineHeight: 22.5, color: "#45556c" }}>
          Premium city rides with verified partners, transparent fares, and a booking experience built for everyday India.
        </Text>
        <View style={{ marginTop: 20, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {HIGHLIGHTS.map(([label, Icon]) => (
            <View key={label} style={styles.highlight}>
              <Icon size={14} color={ORANGE} />
              <Text style={{ fontSize: 12, fontWeight: "600", color: "#314158" }}>{label}</Text>
            </View>
          ))}
        </View>
      </LinearGradient>
    </>
  );
}

export default function TaxiHomeScreen() {
  const t = useTaxiBooking();
  const company = useCompanyName();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const mapRef = useRef(null);
  const scrollRef = useRef(null);
  const seqRef = useRef(0);
  const [preview, setPreview] = useState(null); // map centre after the rider moved it
  const [locating, setLocating] = useState(false);
  const [searching, setSearching] = useState(false);

  const booking = t.open && !t.minimized;
  const city = t.location?.city || "";
  const mapHeight = Math.min(height * 0.52, 420);
  useHideModuleNav(booking || searching);
  useHideModuleNav(t.live, "switcher"); // the minimized ride bar sits there

  // Back: a live ride keeps running behind the minimized bar; before booking it clears the route.
  const leaveSheet = () => (t.live ? t.minimize() : t.reset());
  useBackOverride(() => {
    if (!booking || searching) return false;
    leaveSheet();
    return true;
  });

  const setPickup = (place) => {
    seqRef.current += 1;
    setPreview(null);
    t.setPickup({ lat: place.lat, lng: place.lng, address: place.address });
    mapRef.current?.moveTo(place);
    toast.success("Pickup confirmed");
  };

  const movePreview = async (point) => {
    const id = ++seqRef.current;
    setPreview(point);
    const place = await reverseGeocode(point.lat, point.lng).catch(() => null);
    if (id === seqRef.current) setPreview({ ...point, address: place?.address || "Pinned location" });
  };

  const locate = async () => {
    setLocating(true);
    try {
      const here = await locateMe();
      seqRef.current += 1;
      mapRef.current?.moveTo(here);
      setPreview(here);
    } catch (err) {
      toast.error(err.message || "Could not get your location.");
    } finally {
      setLocating(false);
    }
  };

  const explore = (place) => {
    if (t.live) {
      toast("Finish your current ride first");
      return;
    }
    t.setDrop(null);
    t.setDropText(place.name);
    toast(`Searching near ${place.name}`, { description: "Pick a matching suggestion for exact drop." });
    setSearching(true);
  };

  if (booking) {
    const pay = t.phase === "payment";
    const from = t.ride?.pickup?.address || t.pickup?.address;
    const to = t.ride?.drop?.address || t.drop?.address;
    return (
      <Screen edges={[]} background="#fff" statusBarStyle="dark">
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <View style={{ height: height * (pay ? 0.42 : 0.48), flexShrink: 1, backgroundColor: N[100], overflow: "hidden" }}>
            {pay ? (
              <TripCompleteHero pickupLabel={from} dropLabel={to} fare={fareOf(t.ride)} />
            ) : (
              <RouteMap
                pickup={t.pickup}
                drop={t.drop}
                driver={t.driver}
                status={t.ride?.status}
                preview={t.phase === "vehicles" || t.phase === "finding"}
                locked={t.phase === "vehicles"}
                onMetrics={t.onRoadMetrics}
              />
            )}
            <Pressable accessibilityLabel="Go back" onPress={leaveSheet} style={[styles.back, { top: insets.top + 12 }]}>
              <ArrowLeft size={20} color={N[900]} />
            </Pressable>
          </View>
          <View style={{ flex: 1, minHeight: height * 0.3 }}>
            <BookingSheet
              phase={t.phase}
              ride={t.ride}
              pickupLabel={from}
              dropLabel={to}
              vehicles={t.vehicles}
              quotes={t.quotes}
              quotesLoading={t.quotesLoading}
              selectedId={t.selectedId}
              onSelect={t.selectVehicle}
              coupon={t.coupon}
              onCoupon={t.setCoupon}
              distanceKm={t.distanceKm}
              booking={t.busy === "book"}
              onBook={t.book}
              metrics={t.metrics}
              onMinimize={t.minimize}
              onClose={t.close}
              onCancel={t.cancel}
              cancelling={t.busy === "cancel"}
              paying={t.busy === "pay"}
              onPayWallet={t.payWallet}
              onPayOnline={t.payOnline}
            />
          </View>
        </KeyboardAvoidingView>
      </Screen>
    );
  }

  return (
    <Screen edges={[]} background="#F3F4F6" statusBarStyle="dark">
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: NAV_CLEARANCE + insets.bottom + (t.live ? 80 : 0) }}>
          <View style={{ height: mapHeight, backgroundColor: "#E8ECF0" }}>
            <PickupMap ref={mapRef} initial={t.pickup} locked={t.live} onMove={movePreview} noMapStyle={{ bottom: 70 }} />
            <LinearGradient pointerEvents="none" colors={["rgba(255,255,255,0.55)", "rgba(255,255,255,0)"]} style={[styles.shade, { top: 0, height: 128 }]} />
            <LinearGradient pointerEvents="none" colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.35)"]} style={[styles.shade, { bottom: 0, height: 192 }]} />
            {!t.live ? <LocateButton onPress={locate} busy={locating} style={{ bottom: 136 }} /> : null}
          </View>
          <View style={{ marginTop: -88, paddingHorizontal: 12 }}>
            {t.live ? (
              <LiveCard status={String(t.ride.status).toLowerCase()} onOpen={t.reopen} />
            ) : (
              <StopsCard
                t={t}
                preview={preview}
                onUseMap={() => preview.address && setPickup(preview)}
                onPickup={setPickup}
                onFocus={() => scrollRef.current?.scrollTo({ y: mapHeight - 88 - insets.top - 64 })}
              />
            )}
          </View>
          <View style={{ gap: 20, paddingHorizontal: 16, paddingTop: 20 }}>
            {t.routeReady && !t.live ? (
              <Pressable accessibilityRole="button" onPress={t.showRides} style={styles.cta}>
                <Text style={styles.ctaText}>View available rides</Text>
              </Pressable>
            ) : null}
            <Browse city={city} company={company} onPlace={explore} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      <ModuleHeader source="taxi" path="/taxi" floating style={styles.top} />
      {t.live ? <MinimizedRide phase={t.phase} ride={t.ride} metrics={t.metrics} onPress={t.reopen} bottom={insets.bottom + 86} /> : null}
      {searching ? (
        <PlaceSearch
          pickupText={t.pickup?.address}
          pickupPoint={t.pickup}
          dropText={t.dropText}
          city={city}
          onClose={() => setSearching(false)}
          onConfirm={({ name, drop, pickup }) => {
            setSearching(false);
            if (pickup) t.setPickup(pickup);
            t.setDropText(name);
            t.setDrop(drop);
          }}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { position: "absolute", left: 0, right: 0, top: 0 },
  shade: { position: "absolute", left: 0, right: 0 },
  card: { borderRadius: 28, backgroundColor: "#fff", padding: 16, boxShadow: "0px 18px 50px rgba(15,23,42,0.18)" },
  cardTitle: { fontSize: 19, lineHeight: 28, fontWeight: "700", letterSpacing: -0.57, color: N[950] },
  liveTag: { alignSelf: "flex-start", borderRadius: 14, overflow: "hidden", paddingHorizontal: 10, paddingVertical: 8, fontSize: 12, fontWeight: "700", color: "#fff" },
  useMap: { marginTop: 10, height: 40, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 14, borderWidth: 1, borderColor: "rgba(255,106,0,0.2)", backgroundColor: "#FFF4ED" },
  cta: { height: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 24, backgroundColor: ORANGE, boxShadow: "0px 10px 24px rgba(255,106,0,0.3)" },
  ctaOff: { backgroundColor: N[200], boxShadow: undefined },
  ctaText: { fontWeight: "600", color: "#fff" },
  h2: { paddingHorizontal: 2, fontSize: 16, lineHeight: 24, fontWeight: "600", letterSpacing: -0.4, color: N[900] },
  explore: { paddingHorizontal: 2, fontSize: 11, fontWeight: "600", letterSpacing: 1.54, textTransform: "uppercase", color: N[400] },
  saving: { width: 200, height: 160, borderRadius: 20, padding: 16, overflow: "hidden" },
  savingGlow: { position: "absolute", right: -24, top: -24, width: 96, height: 96, borderRadius: 48, backgroundColor: "rgba(255,255,255,0.1)" },
  savingIcon: { width: 40, height: 40, borderRadius: 14, borderWidth: 1, borderColor: "rgba(255,255,255,0.25)", backgroundColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center" },
  place: { width: 132, borderRadius: 20, borderWidth: 1, borderColor: N[200], backgroundColor: "#fff", padding: 14 },
  placeIcon: { width: 44, height: 44, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: "#FFF4ED" },
  brand: { borderRadius: 22, borderWidth: 1, borderColor: "#e2e8f0", paddingHorizontal: 20, paddingVertical: 24 },
  brandTitle: { marginTop: 8, maxWidth: 225, fontSize: 20, lineHeight: 27.5, fontWeight: "600", letterSpacing: -0.5, color: "#0f172b" },
  highlight: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, borderWidth: 1, borderColor: "#e2e8f0", backgroundColor: "#fff", paddingHorizontal: 12, paddingVertical: 6 },
  back: { position: "absolute", left: 12, width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "#fff", boxShadow: "0px 8px 24px rgba(15,23,42,0.14)" },
});
