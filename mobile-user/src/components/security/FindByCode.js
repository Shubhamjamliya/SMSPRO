// Finding a person by their personal QR: scan it with the camera or type the 12-character code
// (web security/components/QrScanner.jsx and the first step of the Add sheets).
import { CameraView, useCameraPermissions } from "expo-camera";
import { CameraOff, ScanLine } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Linking, StyleSheet, View } from "react-native";
import { codeFromQrText, formatCodeInput } from "../../api/security";
import { useAction } from "../kit";
import { toast } from "../ui";
import { Button, Field, Input, T, Tx } from "./ui";

/** Live camera QR reader. Calls onCode once, with the first readable tag code. */
export function QrScanner({ onCode, prompt = "Point the camera at their personal QR" }) {
  const [permission, request] = useCameraPermissions();
  const [failed, setFailed] = useState(false);
  const [wrong, setWrong] = useState(false);
  const doneRef = useRef(false);
  const askedRef = useRef(false);

  useEffect(() => {
    if (askedRef.current || !permission || permission.granted) return;
    askedRef.current = true;
    request().catch(() => setFailed(true));
  }, [permission, request]);

  const onScanned = ({ data }) => {
    if (doneRef.current) return;
    const code = codeFromQrText(data);
    if (!code) {
      setWrong(true);
      return;
    }
    doneRef.current = true;
    onCode(code);
  };

  if (failed || (permission && !permission.granted && !permission.canAskAgain)) {
    return (
      <View style={styles.failed}>
        <CameraOff size={26} color={T.soft} />
        <Tx s={13} c={T.soft} style={{ marginTop: 8, textAlign: "center" }}>
          {failed ? "Couldn't open the camera on this device. Type the code instead." : "Camera permission was denied. Allow camera access, or type the code instead."}
        </Tx>
        {failed ? null : <Button size="sm" variant="outline" style={{ marginTop: 12 }} onPress={() => Linking.openSettings()}>Open settings</Button>}
      </View>
    );
  }
  return (
    <View>
      <View style={styles.camera}>
        {permission?.granted ? (
          <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ["qr"] }} onBarcodeScanned={onScanned} onMountError={() => setFailed(true)} />
        ) : (
          <ActivityIndicator color="#fff" />
        )}
        <View pointerEvents="none" style={styles.frame} />
      </View>
      <Tx s={12.5} c={wrong ? "#B45309" : T.soft} style={{ marginTop: 8, textAlign: "center" }}>
        {wrong ? "That QR isn't a QR Security code." : prompt}
      </Tx>
    </View>
  );
}

/** Code, scanner and the person it belongs to. `search(code)` asks the server. */
export function useFindByCode({ search, invalid, onFound }) {
  const [code, setCode] = useState("");
  const [scanning, setScanning] = useState(false);
  const [found, setFound] = useState(null);
  const [checking, run] = useAction();

  const lookup = (value) => {
    const raw = codeFromQrText(value);
    if (!raw) {
      toast.error(invalid);
      return;
    }
    run(async () => {
      const person = await search(raw);
      setCode(formatCodeInput(raw));
      setFound(person);
      onFound?.(person);
    });
  };
  const reset = useCallback(() => {
    setCode("");
    setScanning(false);
    setFound(null);
  }, []);
  return { code, setCode, scanning, setScanning, found, checking, lookup, reset };
}

export function FindByCode({ finder, scanLabel, scanVariant = "outline", divider, label }) {
  if (finder.scanning) {
    return (
      <QrScanner
        onCode={(code) => {
          finder.setScanning(false);
          finder.lookup(code);
        }}
      />
    );
  }
  const line = <View style={{ flex: 1, height: 1, backgroundColor: T.line }} />;
  return (
    <View style={{ gap: 16 }}>
      <Button variant={scanVariant} icon={ScanLine} onPress={() => finder.setScanning(true)}>{scanLabel}</Button>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {line}
        <Tx s={12} c={T.soft}>{divider}</Tx>
        {line}
      </View>
      <Field label={label} hint="The 12 letters and numbers printed under their personal QR">
        <Input
          mono
          spacing={2.2}
          value={finder.code}
          onChangeText={(v) => finder.setCode(formatCodeInput(v))}
          onSubmitEditing={() => finder.lookup(finder.code)}
          placeholder="7K2M-9XPA-Q3TD"
          accessibilityLabel={label}
          autoComplete="off"
          autoCorrect={false}
          autoCapitalize="characters"
          returnKeyType="search"
        />
      </Field>
    </View>
  );
}

const styles = StyleSheet.create({
  failed: { alignItems: "center", borderRadius: 20, borderWidth: 1, borderStyle: "dashed", borderColor: T.line, backgroundColor: "#fff", padding: 24 },
  camera: { alignSelf: "center", width: "100%", maxWidth: 320, aspectRatio: 1, borderRadius: 22, overflow: "hidden", backgroundColor: "#000", alignItems: "center", justifyContent: "center" },
  frame: { position: "absolute", left: "14%", right: "14%", top: "14%", bottom: "14%", borderRadius: 24, borderWidth: 3, borderColor: "rgba(255,255,255,0.8)", boxShadow: "0px 0px 0px 400px rgba(0,0,0,0.35)" },
});
