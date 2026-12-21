// Port of DeliveryV2 components/modals/DeliveryVerificationModal.jsx: step 1 handover OTP
// (verify-drop-otp), step 2 collect payment for COD (Razorpay QR or cash, polled every 5s), then
// slide to complete. Return pickups only need the seller OTP.
import { Image } from "expo-image";
import { CheckCircle2, IndianRupee, Package, QrCode, RefreshCw, ShieldCheck, X } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { createCollectQr, getPaymentStatus, verifyDropOtp } from "../../api/delivery";
import { isReturnPickupTrip } from "../../lib/delivery/orderRouting";
import { SLATE, Text, errorMessage, toast } from "../kit";
import ActionSlider from "./ActionSlider";
import { OtpBoxes } from "./TripParts";

const PAID = ["paid", "captured", "authorized"];

function Frame({ onClose, children }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      {/* Lift the sheet over the keyboard so the OTP boxes and slider stay visible while typing. */}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.4)" }]} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 32 }]}>
          <View style={styles.handle} />
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Header({ icon: Icon, tone, title, step, onClose }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 20 }}>
      <View style={{ width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: tone.bg }}>
        <Icon size={28} color={tone.fg} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 20, fontWeight: "700" }}>{title}</Text>
        <Text style={{ fontSize: 10, fontWeight: "700", color: SLATE[400], letterSpacing: 1.2 }}>{step}</Text>
      </View>
      {onClose ? (
        <Pressable onPress={onClose} style={{ padding: 8, borderRadius: 999, backgroundColor: SLATE[50] }} accessibilityLabel="Close">
          <X size={20} color={SLATE[400]} />
        </Pressable>
      ) : null}
    </View>
  );
}

function Instructions({ note }) {
  const text = String(note || "").trim();
  if (!text) return null;
  return (
    <View style={{ borderRadius: 24, overflow: "hidden", borderWidth: 1, borderColor: "#FEE2E2", marginBottom: 20 }}>
      <View style={{ backgroundColor: "#EF4444", paddingHorizontal: 18, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View style={{ width: 34, height: 34, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center" }}>
          <Package size={18} color="#fff" />
        </View>
        <View>
          <Text style={{ fontSize: 10, fontWeight: "900", color: "#fff", letterSpacing: 2 }}>DELIVERY INSTRUCTION</Text>
          <Text style={{ fontSize: 11, fontWeight: "600", color: "rgba(255,255,255,0.9)" }}>Read before handover</Text>
        </View>
      </View>
      <Text style={{ backgroundColor: "#FEF2F2", paddingHorizontal: 18, paddingVertical: 14, fontSize: 14, fontWeight: "700", lineHeight: 20 }}>{`“${text}”`}</Text>
    </View>
  );
}

function OtpStep({ order, onVerified, onClose }) {
  const saved = String(order?.deliveryVerification?.dropOtp?.code || "");
  const [otp, setOtp] = useState(saved.length === 4 ? saved : "");
  const [verified, setVerified] = useState(false);
  const already = Boolean(order?.deliveryVerification?.dropOtp?.verified);
  const orderId = order.orderId || order._id;

  const verify = async () => {
    if (otp.length < 4) return;
    try {
      await verifyDropOtp(orderId, otp);
      setVerified(true);
      setTimeout(() => onVerified(otp), 600);
    } catch (err) {
      toast.error(errorMessage(err, "Invalid OTP entered"));
      throw err;
    }
  };

  return (
    <Frame onClose={onClose}>
      <Header icon={ShieldCheck} tone={verified ? { bg: "#DCFCE7", fg: "#16A34A" } : { bg: SLATE[100], fg: SLATE[500] }} title="Handover Code" step="STEP 1 OF VERIFICATION" onClose={onClose} />
      <Instructions note={order?.note} />
      <View style={{ marginBottom: 28 }}>
        <OtpBoxes value={otp} onChange={verified ? () => {} : setOtp} length={4} color="#16A34A" border={verified ? "#22C55E" : SLATE[200]} />
      </View>
      <ActionSlider label={already ? "Code already verified ✓" : "Slide to Verify OTP"} successLabel="Verified!" disabled={otp.length < 4 || verified || already} onConfirm={verify} />
    </Frame>
  );
}

function PaymentStep({ order, otp, onComplete, onClose }) {
  const orderId = order.orderId || order._id;
  const amount = Number(order.payment?.amountDue || order.pricing?.total || order.amountToCollect || 0);
  const [status, setStatus] = useState(PAID.includes(String(order.payment?.status || "").toLowerCase()) ? "paid" : "idle");
  const [mode, setMode] = useState(null);
  const [qrLink, setQrLink] = useState(null);
  const [showQr, setShowQr] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [reOtp, setReOtp] = useState("");
  const poll = useRef(null);
  const paid = status === "paid";
  const reVerified = reOtp.length === 4 && reOtp === otp;

  const check = useCallback(async () => {
    try {
      const d = await getPaymentStatus(orderId);
      if (PAID.includes(String(d?.payment?.status || "").toLowerCase())) {
        setStatus("paid");
        setShowQr(false);
        clearInterval(poll.current);
      }
    } catch {
      // Keep polling.
    }
  }, [orderId]);

  useEffect(() => {
    if (status === "pending" || (amount > 0 && status !== "paid")) poll.current = setInterval(check, 5000);
    return () => clearInterval(poll.current);
  }, [status, amount, check]);

  const generateQr = async () => {
    setGenerating(true);
    setMode("qr");
    try {
      const d = await createCollectQr(orderId, { name: order.userName || "Customer", phone: order.userPhone || "" });
      const link = d?.shortUrl || null;
      if (!link) throw new Error("Could not generate QR code");
      setQrLink(link);
      setStatus("pending");
      setShowQr(true);
    } catch (err) {
      toast.error(errorMessage(err, "QR Generation failed"));
    } finally {
      setGenerating(false);
    }
  };

  const modeBtn = (key) => [styles.modeBtn, mode === key ? { backgroundColor: "#D97706", borderColor: "#D97706" } : null];

  return (
    <Frame onClose={onClose}>
      <Header icon={IndianRupee} tone={paid ? { bg: "#DCFCE7", fg: "#16A34A" } : { bg: "#FEF3C7", fg: "#D97706" }} title="Collect Payment" step="STEP 2 OF VERIFICATION" onClose={onClose} />
      <Instructions note={order?.note} />
      <View style={{ backgroundColor: "#FFFBEB", borderRadius: 24, borderWidth: 1, borderColor: "#FEF3C7", padding: 20, marginBottom: 24 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
          <View>
            <Text style={{ fontSize: 10, fontWeight: "700", color: "#B45309", letterSpacing: 1.2 }}>{paid ? "AMOUNT PAID ONLINE" : "CASH TO COLLECT"}</Text>
            <Text style={{ fontSize: 34, fontWeight: "700", color: "#451A03" }}>₹{amount.toFixed(2)}</Text>
          </View>
          {paid ? <Text style={{ backgroundColor: "#22C55E", color: "#fff", paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, overflow: "hidden", fontSize: 10, fontWeight: "700" }}>PAID ✓</Text> : null}
        </View>
        {!paid ? (
          <View style={{ gap: 10 }}>
            <Pressable onPress={generateQr} disabled={generating} style={modeBtn("qr")}>
              {generating ? <ActivityIndicator size="small" color={mode === "qr" ? "#fff" : "#92400E"} /> : <QrCode size={20} color={mode === "qr" ? "#fff" : "#92400E"} />}
              <Text style={[styles.modeText, mode === "qr" && { color: "#fff" }]}>SHOW PAYMENT QR</Text>
            </Pressable>
            <Pressable onPress={() => setMode("cash")} style={modeBtn("cash")}>
              <IndianRupee size={20} color={mode === "cash" ? "#fff" : "#92400E"} />
              <Text style={[styles.modeText, mode === "cash" && { color: "#fff" }]}>CASH IN HAND</Text>
            </Pressable>
          </View>
        ) : (
          <View style={{ gap: 12, marginTop: 6 }}>
            <Text style={{ fontSize: 14, fontWeight: "700", textAlign: "center" }}>Re-enter Handover Code to Complete</Text>
            <OtpBoxes value={reOtp} onChange={setReOtp} length={4} color="#16A34A" border={reVerified ? "#22C55E" : SLATE[200]} />
          </View>
        )}
      </View>
      <ActionSlider
        label={!paid && !mode ? "Select Payment Mode Above" : paid && !reVerified ? "Enter OTP to Complete Order" : "Slide to Complete Order"}
        lockedLabel={!paid && !mode ? "Select Payment Mode Above" : paid ? "Enter OTP to Complete Order" : "Waiting for QR payment"}
        successLabel="Delivered! ✓"
        disabled={(!paid && !mode) || (!paid && mode === "qr" && status === "pending") || (paid && !reVerified)}
        onConfirm={() => onComplete(otp, { paymentMode: mode })}
      />

      <Modal visible={showQr} transparent animationType="fade" onRequestClose={() => setShowQr(false)}>
        <Pressable style={styles.qrBackdrop} onPress={() => setShowQr(false)}>
          <Pressable style={styles.qrCard} onPress={() => {}}>
            <Text style={{ fontSize: 20, fontWeight: "700", marginBottom: 6 }}>Scan to Pay</Text>
            <Text style={{ fontSize: 14, color: SLATE[500], marginBottom: 24 }}>Order Total: ₹{amount.toFixed(2)}</Text>
            <View style={{ padding: 20, backgroundColor: SLATE[50], borderRadius: 24, borderWidth: 2, borderColor: SLATE[100], marginBottom: 24 }}>
              {qrLink ? <Image source={{ uri: `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(qrLink)}` }} style={{ width: 220, height: 220 }} /> : null}
              <Pressable
                onPress={async () => {
                  setSyncing(true);
                  await check();
                  setTimeout(() => setSyncing(false), 800);
                }}
                disabled={syncing}
                style={styles.checkBtn}
              >
                {syncing ? <ActivityIndicator size="small" color="#fff" /> : <RefreshCw size={12} color="#fff" />}
                <Text style={{ color: "#fff", fontSize: 9, fontWeight: "900", letterSpacing: 1 }}>CHECK STATUS</Text>
              </Pressable>
            </View>
            <Pressable onPress={() => setShowQr(false)} style={{ alignSelf: "stretch", paddingVertical: 16, backgroundColor: SLATE[100], borderRadius: 16, alignItems: "center" }}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: SLATE[500], letterSpacing: 1.2 }}>CLOSE QR</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </Frame>
  );
}

function ReturnSellerStep({ onComplete, onClose }) {
  const [otp, setOtp] = useState("");
  return (
    <Frame onClose={onClose}>
      <View style={{ marginBottom: 20 }}>
        <Text style={{ fontSize: 10, fontWeight: "700", color: "#DC2626", letterSpacing: 1.2 }}>RETURN PICKUP</Text>
        <Text style={{ fontSize: 20, fontWeight: "700" }}>Seller OTP</Text>
        <Text style={{ fontSize: 14, color: SLATE[500], marginTop: 4 }}>Ask the seller for their handover code to complete the return drop.</Text>
      </View>
      <View style={{ marginBottom: 28 }}>
        <OtpBoxes value={otp} onChange={setOtp} length={4} />
      </View>
      <ActionSlider label="Slide to Complete Return" lockedLabel="Enter seller OTP to unlock" successLabel="Completed!" disabled={otp.length < 4} onConfirm={() => onComplete(otp, { paymentMode: "prepaid" })} />
    </Frame>
  );
}

function ForwardVerification({ order, onComplete, onClose }) {
  const already = Boolean(order?.deliveryVerification?.dropOtp?.verified);
  const method = String(order?.paymentMethod || order?.payment?.method || order?.transaction?.payment?.method || order?.transaction?.paymentMethod || "cod").toLowerCase();
  const isCod = ["cash", "cod", "cash_on_delivery", "razorpay_qr"].includes(method);
  const [step, setStep] = useState(already ? (isCod ? "payment" : "complete") : "otp");
  const [otp, setOtp] = useState(already ? order.deliveryVerification.dropOtp.code || "" : "");

  if (step === "otp") {
    return (
      <OtpStep
        order={order}
        onClose={onClose}
        onVerified={(code) => {
          setOtp(code);
          setStep(isCod ? "payment" : "complete");
        }}
      />
    );
  }
  if (step === "payment") return <PaymentStep order={order} otp={otp} onComplete={onComplete} onClose={onClose} />;
  return (
    <Frame onClose={onClose}>
      <Header icon={CheckCircle2} tone={{ bg: "#DCFCE7", fg: "#16A34A" }} title="OTP Verified" step="PAYMENT RECEIVED ONLINE" />
      <ActionSlider label="Slide to Complete Delivery" successLabel="Delivered! ✓" onConfirm={() => onComplete(otp)} />
    </Frame>
  );
}

export default function DeliveryVerificationSheet({ order, onComplete, onClose }) {
  if (!order) return null;
  return isReturnPickupTrip(order) ? <ReturnSellerStep onComplete={onComplete} onClose={onClose} /> : <ForwardVerification order={order} onComplete={onComplete} onClose={onClose} />;
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: "#fff", borderTopLeftRadius: 40, borderTopRightRadius: 40, padding: 24 },
  handle: { width: 48, height: 6, borderRadius: 3, backgroundColor: SLATE[200], alignSelf: "center", marginBottom: 20 },
  modeBtn: { paddingVertical: 16, borderRadius: 16, borderWidth: 2, borderColor: "#FDE68A", backgroundColor: "#fff", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  modeText: { fontSize: 12, fontWeight: "700", letterSpacing: 1.2, color: "#92400E" },
  qrBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.8)", alignItems: "center", justifyContent: "center", padding: 24 },
  qrCard: { width: "100%", maxWidth: 384, backgroundColor: "#fff", borderRadius: 24, padding: 28, alignItems: "center" },
  checkBtn: { position: "absolute", top: 8, right: 8, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#22C55E", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
});
