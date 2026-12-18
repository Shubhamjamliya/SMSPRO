// Web modules/security/pages/DriverPass.jsx: the driver's live pass. The QR changes every 30 seconds
// and the clock ticks, so a screenshot is visibly old and rejected by the server a minute later. The
// next codes are fetched ahead, so a short loss of signal does not blank the screen.
import { useKeepAwake } from "expo-keep-awake";
import { useLocalSearchParams } from "expo-router";
import { ArrowLeft, BadgeCheck, Sun, WifiOff } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Rect, SvgXml } from "react-native-svg";
import { securityApi } from "../../api/security";
import { Tx } from "../../components/security/ui";
import { Screen } from "../../components/ui";
import useNow from "../../hooks/useNow";
import { goTo, useBackOverride } from "../../navigation/back";

const BOX = 292; // white card with the code (250 + 16 padding) and a 5 px ring
const RING = 4 * (BOX - 5 - 2 * 27.5) + 2 * Math.PI * 27.5;
const TOP = (BOX - 5) / 2 - 27.5; // the outline starts after the top-left corner; the ring starts at the top centre

export default function DriverPassScreen() {
  const { linkId } = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const [pass, setPass] = useState(null); // the server's answer + skew of this phone's clock
  const [error, setError] = useState("");
  const now = useNow(250);
  const fetchingRef = useRef(false);
  const retryAtRef = useRef(0);
  useKeepAwake();
  const back = () => goTo("/security/driver");
  useBackOverride(() => {
    back();
    return true;
  });

  const load = useCallback(async () => {
    if (fetchingRef.current || Date.now() < retryAtRef.current) return;
    fetchingRef.current = true;
    try {
      const data = await securityApi.getPass(linkId);
      setPass({ ...data, skew: new Date(data.serverTime).getTime() - Date.now() });
      setError("");
      retryAtRef.current = Date.now() + 2000;
    } catch (e) {
      setError(e.message || "Can't refresh your pass. Check your connection.");
      retryAtRef.current = Date.now() + 5000;
    }
    fetchingRef.current = false;
  }, [linkId]);

  const serverNow = now + (pass?.skew || 0);
  const tokens = pass?.tokens || [];
  const index = tokens.findIndex((t) => serverNow >= new Date(t.validFrom).getTime() && serverNow < new Date(t.validTo).getTime());
  const current = tokens[index];
  // Get more codes before the fetched ones run out.
  const low = index === -1 || index >= tokens.length - 2;
  useEffect(() => {
    if (low) load();
  }, [low, now, load]);

  const left = current ? Math.max(0, new Date(current.validTo).getTime() - serverNow) : 0;
  const progress = pass ? Math.min(1, left / pass.stepMs) : 0;

  return (
    <Screen edges={[]} background="#1C1A17" statusBarStyle="light">
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 20, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.1)" }}><ArrowLeft size={18} color="#fff" /></Pressable>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Sun size={14} color="rgba(255,255,255,0.6)" />
            <Tx s={12} c="rgba(255,255,255,0.6)">Turn brightness up</Tx>
          </View>
        </View>

        <View style={{ alignItems: "center", marginTop: 24 }}>
          <Pill bg="rgba(232,194,122,0.15)" fg="#E8C27A" icon={BadgeCheck}>Verified driver pass</Pill>
          <Tx head s={26} w="800" c="#fff" style={{ marginTop: 12, textAlign: "center" }}>{pass?.driverName || " "}</Tx>
          <Tx s={13} c="rgba(255,255,255,0.6)" style={{ textAlign: "center" }}>{"Show this to security or your employer's family. They scan it to verify you."}</Tx>
        </View>

        <View style={{ flex: 1, alignItems: "center", marginTop: 28 }}>
          <View style={{ width: BOX, height: BOX, padding: 5 }}>
            <Svg width={BOX} height={BOX} style={{ position: "absolute" }}>
              <Rect x={2.5} y={2.5} width={BOX - 5} height={BOX - 5} rx={27.5} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={5} />
              <Rect x={2.5} y={2.5} width={BOX - 5} height={BOX - 5} rx={27.5} fill="none" stroke="#E8C27A" strokeWidth={5} strokeDasharray={`${RING * progress} ${RING * (1 - progress)}`} strokeDashoffset={-TOP} />
            </Svg>
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center", borderRadius: 26, backgroundColor: "#fff", padding: 16 }}>
              {current ? <SvgXml xml={current.qrSvg} width={250} height={250} /> : <Tx s={13} c="#6B635A" style={{ textAlign: "center" }}>{error || "Loading your pass…"}</Tx>}
            </View>
          </View>

          <Tx s={30} w="600" mono c="#fff" style={{ marginTop: 20, letterSpacing: 1.5 }}>{clock(serverNow)}</Tx>
          <Tx s={12.5} c="rgba(255,255,255,0.6)">New code in {Math.ceil(left / 1000)} s</Tx>
          {error && current ? <Pill bg="rgba(254,154,0,0.15)" fg="#fee685" icon={WifiOff} style={{ marginTop: 16 }}>Offline — showing saved codes</Pill> : null}
          {pass?.onDuty ? <Pill bg="rgba(0,201,80,0.15)" fg="#7bf1a8" style={{ marginTop: 16 }}>On duty</Pill> : null}
        </View>

        <Tx s={11} c="rgba(255,255,255,0.4)" style={{ marginTop: 24, textAlign: "center" }}>Screenshots stop working within a minute. Only the live screen verifies.</Tx>
      </ScrollView>
    </Screen>
  );
}

const Pill = ({ icon: Icon, bg, fg, children, style }) => (
  <View style={[{ flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5, backgroundColor: bg }, style]}>
    {Icon ? <Icon size={14} color={fg} /> : null}
    <Tx s={12} w="600" c={fg}>{children}</Tx>
  </View>
);

const two = (n) => String(n).padStart(2, "0");
function clock(ms) {
  const d = new Date(ms);
  const h = d.getHours();
  return `${two(h % 12 || 12)}:${two(d.getMinutes())}:${two(d.getSeconds())} ${h < 12 ? "AM" : "PM"}`;
}
