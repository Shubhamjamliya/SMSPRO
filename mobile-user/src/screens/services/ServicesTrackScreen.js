// Web BookingTrack (/services/booking/:id/track): the professional's live position against the
// visit address. Position comes from the `/home-service` socket, falling back to the provider
// location on the booking (refetched every 10 s, like the web). The web's Firebase listener and
// Google route line are not ported.
import { useEffect, useState } from "react";
import { Linking, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { Phone } from "lucide-react-native";
import { Text } from "../../components/ui";
import { Card, EmptyState, Loader, Page, PrimaryButton, Section, SLATE, StatusPill, formatDate, useLoad } from "../../components/kit";
import LiveMap from "../../components/kit/LiveMap";
import { trackBooking } from "../../lib/hsSocket";
import hs from "../../api/homeservice";

const num = (v) => (v == null || v === "" ? NaN : parseFloat(v));
const pointOf = (o) => {
  const lat = num(o?.lat);
  const lng = num(o?.lng);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
};

export default function ServicesTrackScreen() {
  const { id } = useLocalSearchParams();
  const { data: b, loading, reload } = useLoad(async () => (await hs.getBooking(id))?.data, [id]);
  const [live, setLive] = useState(null);

  useEffect(() => trackBooking(id, { onLocation: setLive, onUpdate: reload }), [id, reload]);
  useEffect(() => {
    const t = setInterval(reload, 10000);
    return () => clearInterval(t);
  }, [reload]);

  const provider = b?.workerId || b?.assignedTo || b?.vendorId || null;
  const providerPos = live || pointOf(provider?.location) || pointOf(provider?.address);
  const home = pointOf(b?.address);
  const name = provider?.businessName || provider?.name;

  return (
    <Page title="Track professional" subtitle={b?.bookingNumber ? `#${b.bookingNumber}` : undefined} backTo={`/services/booking/${id}`}>
      {loading && !b ? (
        <Loader />
      ) : !b ? (
        <EmptyState title="Booking not found" />
      ) : (
        <>
          <LiveMap height={320} follow={false} trail={[providerPos, home].filter(Boolean)} position={providerPos || undefined} />
          {!providerPos ? (
            <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 8, textAlign: "center" }}>
              {"The professional's location will appear once they start moving."}
            </Text>
          ) : null}
          <Card style={{ marginTop: 12 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <Text style={{ fontSize: 15, fontWeight: "800", color: SLATE[900], flex: 1 }}>
                {b.serviceName || b.bookedItems?.[0]?.card?.title || "Service"}
              </Text>
              <StatusPill status={b.status} />
            </View>
            <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 6 }}>
              {formatDate(b.scheduledDate)}{b.scheduledTime ? `, ${b.scheduledTime}` : ""}
            </Text>
          </Card>
          {name ? (
            <Section title="Your professional">
              <Card>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <Text style={{ flex: 1, fontWeight: "800", color: SLATE[900] }}>{name}</Text>
                  {provider?.phone ? (
                    <PrimaryButton title="Call" left={<Phone size={16} color="#fff" />} onPress={() => Linking.openURL(`tel:${provider.phone}`)} />
                  ) : null}
                </View>
              </Card>
            </Section>
          ) : null}
          {b.visitOtp || b.otp ? (
            <Section title="Share this OTP when the professional arrives">
              <Card>
                <Text style={{ fontSize: 28, fontWeight: "800", letterSpacing: 8, textAlign: "center", color: SLATE[900] }}>{b.visitOtp || b.otp}</Text>
              </Card>
            </Section>
          ) : null}
        </>
      )}
    </Page>
  );
}
