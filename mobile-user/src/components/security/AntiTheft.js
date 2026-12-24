// Anti-theft, on the personal QR's page: the recovery login (email + password,
// no OTP) the owner uses on their QR's scan page after their phone is stolen,
// and "Allow all the time" location so a radar ping can find the phone with the
// app closed. See lib/radarBeacon.js and Frontend public/RadarPage.jsx.
import * as Location from "expo-location";
import { KeyRound, MapPinned } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { Alert, AppState, Linking, View } from "react-native";
import * as SosGuard from "../../../modules/sos-guard";
import { securityApi } from "../../api/security";
import { reportToRadar } from "../../lib/radarBeacon";
import { useAction, useLoad } from "../kit";
import { toast } from "../ui";
import { Button, Field, Input, Row, Rows, Section, Sheet, StatusPill, T, Tx } from "./ui";

const validPassword = (p) => p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p);

/** "always" | "foreground" | "off" */
async function readTracking() {
  const fg = await Location.getForegroundPermissionsAsync().catch(() => ({ status: "denied" }));
  if (fg.status !== "granted") return "off";
  const bg = await Location.getBackgroundPermissionsAsync().catch(() => ({ status: "denied" }));
  return bg.status === "granted" ? "always" : "foreground";
}

export default function AntiTheftSection() {
  const { data: recovery, setData: setRecovery } = useLoad(() => securityApi.getRecovery(), [], { silent: true });
  const [tracking, setTracking] = useState(null);
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, run] = useAction();

  const check = useCallback(() => {
    readTracking().then(setTracking);
  }, []);
  useEffect(() => {
    check();
    // Coming back from the system settings page: show the new state.
    const sub = AppState.addEventListener("change", (s) => s === "active" && check());
    return () => sub.remove();
  }, [check]);

  const openSheet = () => {
    setEmail(recovery?.email || "");
    setPassword("");
    setOpen(true);
  };

  const save = () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return toast.error("Enter a valid email");
    if (!validPassword(password)) return toast.error("Password: at least 8 characters, with letters and a number");
    run(async () => {
      setRecovery(await securityApi.setRecovery({ email: email.trim(), password }));
      setOpen(false);
    }, { success: "Recovery login saved" });
  };

  const turnOnTracking = async () => {
    const fg = await Location.requestForegroundPermissionsAsync().catch(() => ({ status: "denied" }));
    if (fg.status !== "granted") {
      toast.error("Allow location for SMSPRO first.");
      return;
    }
    const bg = await Location.requestBackgroundPermissionsAsync().catch(() => ({ status: "denied" }));
    if (bg.status !== "granted") {
      Alert.alert(
        "Allow location all the time",
        "So you can find this phone if it is stolen, even with the app closed, set SMSPRO's location permission to \"Allow all the time\".",
        [
          { text: "Later", style: "cancel" },
          { text: "Open settings", onPress: () => Linking.openSettings() },
        ],
      );
    } else {
      // Phones that kill closed apps (Xiaomi, Oppo, Vivo…) would drop the ping otherwise.
      if (SosGuard.available && !SosGuard.getState().ignoringBatteryOptimizations) SosGuard.requestIgnoreBatteryOptimizations();
      toast.success("Anti-theft tracking is on");
      reportToRadar({ fresh: true });
    }
    check();
  };

  const recoverySet = Boolean(recovery?.set);

  return (
    <Section title="Anti-theft" style={{ marginTop: 20 }}>
      <Rows>
        <Row
          icon={KeyRound}
          tint="#eef2ff"
          ink="#4338ca"
          title="Recovery login"
          sub={recoverySet ? `${recovery.email} · tap to change` : "Not set — add an email and password"}
          right={recoverySet ? <StatusPill tone="good">On</StatusPill> : <StatusPill tone="warn">Off</StatusPill>}
          onPress={openSheet}
        />
        <Row
          icon={MapPinned}
          tint="#ecfdf5"
          ink="#047857"
          title="Anti-theft tracking"
          sub={
            tracking === "always"
              ? "On — a ping from your Live Radar finds this phone, even with the app closed"
              : tracking === "foreground"
                ? "Only while the app is open — tap to allow location all the time"
                : "Off — tap to turn on"
          }
          right={tracking === "always" ? <StatusPill tone="good">On</StatusPill> : <StatusPill tone="warn">Off</StatusPill>}
          onPress={tracking === "always" ? undefined : turnOnTracking}
        />
      </Rows>
      <Tx s={11.5} lh={1.4} c={T.soft} style={{ marginTop: 8 }}>
        Phone stolen? From any other phone, scan your QR, tap “Owner login”, and sign in with this email and password. No OTP is needed.
      </Tx>

      <Sheet open={open} onClose={() => setOpen(false)} title="Recovery login" footer={<Button loading={busy} onPress={save}>Save</Button>}>
        <View style={{ gap: 16 }}>
          <Tx s={13} c={T.soft}>
            If your phone is ever stolen, scan your QR from any other phone and sign in with this email and password to see where your phone is. No OTP is needed, because your SIM may be in the stolen phone.
          </Tx>
          <Field label="Email">
            <Input value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" accessibilityLabel="Recovery email" maxLength={120} />
          </Field>
          <Field label={recoverySet ? "New password" : "Password"} hint="At least 8 characters, with letters and a number.">
            <Input value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="new-password" accessibilityLabel="Recovery password" maxLength={72} />
          </Field>
        </View>
      </Sheet>
    </Section>
  );
}
