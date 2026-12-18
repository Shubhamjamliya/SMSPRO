// Dark copper login background: Frontend/src/modules/common/components/auth/BrandLogin.jsx LoginBackdrop.
// The web's blurred circles become radial gradients.
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Stop } from "react-native-svg";

function Glow({ id, size, color, opacity, style }) {
  return (
    <View style={[{ position: "absolute", width: size, height: size }, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id={id} cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={color} stopOpacity={opacity} />
            <Stop offset="0.45" stopColor={color} stopOpacity={opacity * 0.65} />
            <Stop offset="1" stopColor={color} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx="50" cy="50" r="50" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

export default function LoginBackdrop() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Glow id="glow-top" size={740} color="#E8732C" opacity={0.25} style={{ top: -238, left: "50%", marginLeft: -370 }} />
      <Glow id="glow-bottom" size={580} color="#C2541F" opacity={0.3} style={{ bottom: -220, right: -180 }} />
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 400 860" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="login-rib" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#F3A06A" stopOpacity="0.55" />
            <Stop offset="1" stopColor="#7A2E10" stopOpacity="0.1" />
          </LinearGradient>
        </Defs>
        <Path d="M-40 120 C 80 60, 60 260, -20 340" stroke="url(#login-rib)" strokeWidth={38} fill="none" />
        <Path d="M440 520 C 320 560, 360 720, 440 760" stroke="url(#login-rib)" strokeWidth={44} fill="none" />
        <Path d="M-20 780 C 120 700, 280 860, 420 720 L420 900 L-20 900 Z" fill="#2a160c" />
        <Path d="M-20 790 C 120 710, 280 870, 420 730" stroke="#F3A06A" strokeOpacity={0.55} strokeWidth={1.5} fill="none" />
        <Path d="M60 170 Q 200 80 340 170" stroke="#E8732C" strokeOpacity={0.35} strokeDasharray="2 7" fill="none" />
      </Svg>
    </View>
  );
}
