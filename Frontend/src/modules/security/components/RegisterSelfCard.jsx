import React, { useState } from "react";
import { toast } from "sonner";
import { Clock, ShieldCheck, UserPlus, XCircle } from "lucide-react";
import { useAuth } from "@core/context/AuthContext";
import { securityApi, errorMessage } from "../services/api";
import { Button, Field, Sheet, T, TextInput } from "./ui";

/**
 * Shown on QR Security home while the user has no personal QR. They fill in
 * their name and address (the mobile is their account's), an admin approves,
 * and the QR is issued. Also shows where an earlier request stands.
 */
export default function RegisterSelfCard({ request, onSent }) {
  const { user } = useAuth() || {};
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: user?.name || "", address: "" });
  const [busy, setBusy] = useState(false);
  const phone = String(user?.phone || "").replace(/\D/g, "").slice(-10);

  const submit = async () => {
    if (form.name.trim().length < 2) return toast.error("Enter your full name");
    if (form.address.trim().length < 5) return toast.error("Enter your address");
    setBusy(true);
    try {
      await securityApi.requestSelf({ name: form.name.trim(), address: form.address.trim() });
      toast.success("Your request has been sent to the admin");
      setOpen(false);
      onSent?.();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const pending = request?.status === "pending";
  const rejected = request?.status === "rejected";

  return (
    <>
      <div
        className="relative overflow-hidden rounded-[26px] p-5 text-white shadow-[0_12px_30px_rgba(28,26,23,0.25)]"
        style={{ background: "linear-gradient(140deg, #24211D 0%, #1C1A17 55%, #2E271C 100%)" }}
      >
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full opacity-25 blur-2xl" style={{ backgroundColor: "#C9A04A" }} />
        <div className="relative">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold" style={{ color: "#E8C27A" }}>
            <ShieldCheck size={13} /> Your personal QR
          </span>
          {pending ? (
            <>
              <p className="mt-3 flex items-center gap-2 text-[19px] font-bold" style={{ fontFamily: T.heading }}>
                <Clock size={19} /> Waiting for approval
              </p>
              <p className="mt-1.5 text-[12.5px] leading-snug text-white/65">
                Request {request.regNo} for {request.name} was sent to the admin. We'll notify you as soon as your QR is approved.
              </p>
            </>
          ) : (
            <>
              <p className="mt-3 text-[20px] font-bold leading-tight" style={{ fontFamily: T.heading }}>
                Register yourself
              </p>
              {rejected ? (
                <p className="mt-1.5 flex items-start gap-1.5 text-[12.5px] leading-snug text-rose-200">
                  <XCircle size={14} className="mt-0.5 shrink-0" />
                  Your last request was not approved{request.reviewNote ? `: ${request.reviewNote}` : "."} You can send a new one.
                </p>
              ) : (
                <p className="mt-1.5 text-[12.5px] leading-snug text-white/65">
                  Get a QR for yourself. In an emergency, anyone who scans it sees your name and address and can call you.
                </p>
              )}
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold text-[#1C1A17] transition active:scale-95"
                style={{ backgroundColor: "#E8C27A" }}
              >
                <UserPlus size={15} /> Register yourself
              </button>
            </>
          )}
        </div>
      </div>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Register yourself"
        footer={
          <Button className="w-full" loading={busy} onClick={submit}>
            Send request
          </Button>
        }
      >
        <div className="space-y-4">
          <p className="text-[13px]" style={{ color: T.inkSoft }}>
            An admin checks every request. These details are shown to anyone who scans your QR.
          </p>
          <Field label="Full name">
            <TextInput value={form.name} maxLength={60} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} autoComplete="name" />
          </Field>
          <Field label="Mobile number" hint="Your account's number. The Call button rings this number.">
            <TextInput value={phone ? `+91 ${phone}` : "Add a number to your profile first"} disabled readOnly />
          </Field>
          <Field label="Address">
            <TextInput
              value={form.address}
              maxLength={300}
              placeholder="House no., street, area, city"
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
            />
          </Field>
        </div>
      </Sheet>
    </>
  );
}
