// Web modules/security/pages/Drivers.jsx. `?invite=1` opens the Add sheet. The old one-time codes
// (created by nothing in the web app any more, valid 24 hours) are not shown here.
import { router, useLocalSearchParams } from "expo-router";
import { Car, ChevronRight, IdCard, MapPin, Plus, ScanLine, Send, UserPlus } from "lucide-react-native";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { securityApi } from "../../api/security";
import { useAction, useLoad } from "../../components/kit";
import { FindByCode, useFindByCode } from "../../components/security/FindByCode";
import { Avatar, DriverStatus, FoundPerson, Hint } from "../../components/security/parts";
import VehiclePicker from "../../components/security/VehiclePicker";
import { AddButton, Button, Card, Empty, ErrorState, Field, ListSkeleton, SecPage, Sheet, T, Tx } from "../../components/security/ui";
import { refreshSecurity, useSecurity } from "../../components/shell/securityStore";
import useFocusReload from "../../hooks/useFocusReload";
import useLatest from "../../hooks/useLatest";

const HOW = [
  { icon: ScanLine, text: "Scan your driver's personal QR, or type the 12-character code printed under it" },
  { icon: Send, text: "They get a request in their app and accept it — then they get a live, screenshot-proof pass" },
  { icon: MapPin, text: "You see their live location only while they're on duty" },
];

export default function DriversScreen() {
  const { invite } = useLocalSearchParams();
  const { driverTick } = useSecurity();
  const { data, refreshing, error, reload, refresh } = useLoad(
    async () => {
      const [{ drivers }, vehicles] = await Promise.all([securityApi.listDrivers(), securityApi.listAssets("vehicle")]);
      return { drivers, vehicles };
    },
    [],
    { silent: true },
  );
  useFocusReload(reload);
  const reloadRef = useLatest(reload);
  useEffect(() => {
    if (driverTick) reloadRef.current();
  }, [driverTick, reloadRef]);
  const add = () => router.setParams({ invite: "1" });

  return (
    <SecPage nav title="Drivers" subtitle="Your hired drivers and their live location" backTo="/security" right={<AddButton icon={Plus} onPress={add} />} refreshing={refreshing} onRefresh={refresh}>
      <View style={{ gap: 10, paddingHorizontal: 16, paddingTop: 16 }}>
        {error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : !data ? (
          <ListSkeleton rows={2} />
        ) : !data.drivers.length ? (
          <Empty
            icon={IdCard}
            title="No drivers yet"
            text="Scan your driver's personal QR or enter its code. They accept the request in their app and you're connected."
            action={<Button icon={UserPlus} onPress={add}>Add a driver</Button>}
          />
        ) : (
          data.drivers.map((d) => (
            <Card key={d.id} onPress={() => router.push(`/security/drivers/${d.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }}>
              <View>
                <Avatar name={d.driverName} photoUrl={d.photoUrl} />
                {d.onDuty ? <View style={{ position: "absolute", right: -2, bottom: -2, width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: "#fff", backgroundColor: "#00a63e" }} /> : null}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Tx s={15} w="700" numberOfLines={1}>{d.driverName}</Tx>
                <View style={{ marginTop: 4 }}><DriverStatus driver={d} /></View>
                {d.vehicles?.length ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 }}>
                    <Car size={12} color={T.soft} />
                    <Tx s={12} c={T.soft} numberOfLines={1} style={{ flex: 1 }}>{d.vehicles.map((v) => v.label).join(", ")}</Tx>
                  </View>
                ) : null}
              </View>
              <ChevronRight size={18} color={T.soft} />
            </Card>
          ))
        )}

        <Card style={{ marginTop: 2, padding: 16 }}>
          <Tx head s={14} w="700">How it works</Tx>
          <View style={{ gap: 12, marginTop: 12 }}>
            {HOW.map((h) => (
              <View key={h.text} style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
                <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: T.sand }}><h.icon size={15} color={T.goldDeep} /></View>
                <Tx s={13} lh={1.375} style={{ flex: 1, paddingTop: 6 }}>{h.text}</Tx>
              </View>
            ))}
          </View>
          <Tx s={11.5} lh={1.625} c={T.soft} style={{ marginTop: 12 }}>{"Drivers explicitly agree to location sharing, see a banner whenever it's on, and can stop at any time."}</Tx>
        </Card>
      </View>

      <AddDriver open={invite === "1"} vehicles={data?.vehicles || []} onClose={() => router.setParams({ invite: undefined })} onSent={reload} />
    </SecPage>
  );
}

function AddDriver({ open, vehicles, onClose, onSent }) {
  const [vehicleIds, setVehicleIds] = useState([]);
  const [saving, run] = useAction();
  const finder = useFindByCode({ search: securityApi.lookupDriver, invalid: "The code has 12 letters and numbers, like 7K2M-9XPA-Q3TD." });
  const { found, scanning } = finder;
  const reset = () => {
    finder.reset();
    setVehicleIds([]);
  };
  const close = () => {
    onClose();
    reset();
  };
  const send = () =>
    run(async () => {
      await securityApi.requestDriver(found.code, vehicleIds);
      close();
      onSent();
      refreshSecurity();
    }, { success: `Request sent to ${found.name}. They'll be your driver once they accept.` });

  return (
    <Sheet
      open={open}
      onClose={close}
      title={found ? "Send driver request" : "Add a driver"}
      footer={found ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button variant="outline" style={{ flex: 1 }} onPress={reset}>Back</Button>
          <Button style={{ flex: 1 }} icon={Send} loading={saving} disabled={Boolean(found.linkStatus)} onPress={send}>Send request</Button>
        </View>
      ) : scanning ? (
        <Button variant="outline" onPress={() => finder.setScanning(false)}>Type the code instead</Button>
      ) : (
        <Button icon={UserPlus} loading={finder.checking} onPress={() => finder.lookup(finder.code)}>Find driver</Button>
      )}
    >
      {found ? (
        <View style={{ gap: 16 }}>
          <FoundPerson found={found} />
          {found.linkStatus ? (
            <Hint warn>{found.linkStatus === "invited" ? "You've already sent this person a request. Waiting for them to accept." : "This person is already your driver."}</Hint>
          ) : (
            <>
              <Field label="Vehicles they drive" optional><VehiclePicker vehicles={vehicles} value={vehicleIds} onChange={setVehicleIds} /></Field>
              <Hint>{"Check this is the right person. They'll get a request in their app and become your driver only after they accept."}</Hint>
            </>
          )}
        </View>
      ) : (
        <FindByCode finder={finder} scanLabel="Scan driver's QR" divider="or enter the code" label="Driver's QR code" />
      )}
    </Sheet>
  );
}
