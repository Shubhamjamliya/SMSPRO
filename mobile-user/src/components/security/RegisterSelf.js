// Web modules/security/components/RegisterSelfCard.jsx: shown on the home page until the customer has
// a personal QR. They send their name and address, an admin approves, and the QR is issued.
import { Clock, CircleX, UserPlus } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { securityApi, tenDigits } from "../../api/security";
import { useAuth } from "../../context/AuthContext";
import { useAction } from "../kit";
import { refreshSecurity } from "../shell/securityStore";
import { toast } from "../ui";
import { Button, Field, Hero, HeroBadge, Input, Sheet, T, Tx } from "./ui";

export default function RegisterSelf({ request }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(user?.name || "");
  const [address, setAddress] = useState("");
  const [busy, run] = useAction();
  const phone = tenDigits(user?.phone);

  const send = () => {
    if (name.trim().length < 2 || address.trim().length < 5) {
      toast.error(name.trim().length < 2 ? "Enter your full name" : "Enter your address");
      return;
    }
    run(async () => {
      await securityApi.requestSelf({ name: name.trim(), address: address.trim() });
      setOpen(false);
      refreshSecurity();
    }, { success: "Your request has been sent to the admin" });
  };

  return (
    <>
      <Hero>
        <View style={{ flex: 1 }}>
          <HeroBadge />
          {request?.status === "pending" ? (
            <>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 }}>
                <Clock size={19} color="#fff" />
                <Tx s={19} w="700" head c="#fff">Waiting for approval</Tx>
              </View>
              <Tx s={12.5} lh={1.375} c="rgba(255,255,255,0.65)" style={{ marginTop: 6 }}>
                Request {request.regNo} for {request.name} was sent to the admin. {"We'll notify you as soon as your QR is approved."}
              </Tx>
            </>
          ) : (
            <>
              <Tx s={20} w="700" lh={1.25} head c="#fff" style={{ marginTop: 12 }}>Register yourself</Tx>
              {request?.status === "rejected" ? (
                <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6, marginTop: 6 }}>
                  <CircleX size={14} color="#ffccd3" style={{ marginTop: 2 }} />
                  <Tx s={12.5} lh={1.375} c="#ffccd3" style={{ flex: 1 }}>Your last request was not approved{request.reviewNote ? `: ${request.reviewNote}` : "."} You can send a new one.</Tx>
                </View>
              ) : (
                <Tx s={12.5} lh={1.375} c="rgba(255,255,255,0.65)" style={{ marginTop: 6 }}>Get a QR for yourself. In an emergency, anyone who scans it sees your name and address and can call you.</Tx>
              )}
              <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={{ alignSelf: "flex-start", height: 40, flexDirection: "row", alignItems: "center", gap: 6, marginTop: 16, paddingHorizontal: 16, borderRadius: 999, backgroundColor: "#E8C27A" }}>
                <UserPlus size={15} color={T.ink} />
                <Tx s={13} w="600">Register yourself</Tx>
              </Pressable>
            </>
          )}
        </View>
      </Hero>
      <Sheet open={open} onClose={() => setOpen(false)} title="Register yourself" footer={<Button loading={busy} onPress={send}>Send request</Button>}>
        <View style={{ gap: 16 }}>
          <Tx s={13} c={T.soft}>An admin checks every request. These details are shown to anyone who scans your QR.</Tx>
          <Field label="Full name"><Input value={name} onChangeText={setName} accessibilityLabel="Full name" autoComplete="name" maxLength={60} /></Field>
          <Field label="Mobile number" hint="Your account's number. The Call button rings this number."><Input value={phone ? `+91 ${phone}` : "Add a number to your profile first"} editable={false} accessibilityLabel="Mobile number" /></Field>
          <Field label="Address"><Input value={address} onChangeText={setAddress} placeholder="House no., street, area, city" accessibilityLabel="Address" maxLength={300} /></Field>
        </View>
      </Sheet>
    </>
  );
}
