// Web RescheduleBooking (/services/reschedule-booking/:id): pick a new day and slot.
import { useMemo, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Text } from "../../components/ui";
import { Card, Chips, EmptyState, Loader, Page, PrimaryButton, Section, SLATE, formatDate, useAction, useLoad } from "../../components/kit";
import hs from "../../api/homeservice";
import { SLOTS, dayOptions } from "./slots";

export default function ServicesRescheduleScreen() {
  const { id } = useLocalSearchParams();
  const { data: b, loading } = useLoad(async () => (await hs.getBooking(id))?.data, [id]);
  const days = useMemo(() => dayOptions(), []);
  const [day, setDay] = useState(days[0].value);
  const [slot, setSlot] = useState(null);
  const [busy, run] = useAction();

  // Same-day slots start 4 hours out, like the web page.
  const slots = useMemo(() => {
    const today = new Date(day).toDateString() === new Date().toDateString();
    const minHour = new Date().getHours() + 4;
    return SLOTS.filter((s) => !today || parseInt(s.start, 10) >= minHour);
  }, [day]);

  const submit = () =>
    run(
      async () => {
        const picked = SLOTS.find((s) => s.value === slot);
        await hs.rescheduleBooking(id, {
          scheduledDate: day,
          scheduledTime: picked.label,
          timeSlot: { start: picked.start, end: picked.end },
        });
        router.replace(`/services/booking/${id}`);
      },
      { success: "Reschedule request submitted." },
    );

  return (
    <Page title="Reschedule" subtitle={b?.bookingNumber ? `#${b.bookingNumber}` : undefined} backTo={`/services/booking/${id}`}>
      {loading && !b ? (
        <Loader />
      ) : !b ? (
        <EmptyState title="Booking not found" />
      ) : (
        <>
          <Card>
            <Text style={{ fontSize: 12, color: SLATE[500] }}>Currently scheduled</Text>
            <Text style={{ fontWeight: "700", color: SLATE[900], marginTop: 4 }}>
              {formatDate(b.scheduledDate)}{b.scheduledTime ? `, ${b.scheduledTime}` : ""}
            </Text>
          </Card>
          <Section title="1. Select date">
            <Chips value={day} onChange={(v) => { setDay(v); setSlot(null); }} options={days} />
          </Section>
          <Section title="2. Select time slot">
            {slots.length === 0 ? (
              <EmptyState title="No slots left today" detail="Pick another date." />
            ) : (
              <Chips value={slot} onChange={setSlot} options={slots} />
            )}
          </Section>
          <View style={{ marginTop: 18 }}>
            <PrimaryButton title="Request reschedule" disabled={!slot} loading={busy} onPress={submit} />
          </View>
        </>
      )}
    </Page>
  );
}
