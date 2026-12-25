import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Truck } from "lucide-react";
import BackToVendorAppsButton from "@common/components/BackToVendorAppsButton";
import { registerWebPushForCurrentModule } from "@/modules/Food/utils/firebaseMessaging";
import supplierApi, { errorMessage } from "../supplierApi";
import { getSupplier, hasSupplierSession, landingPath, startSupplierSession } from "../session";

const box = "w-full rounded-xl border border-gray-300 px-3 py-3 text-[15px] outline-none focus:border-orange-500";
const button = "w-full rounded-xl bg-orange-600 py-3.5 text-[15px] font-semibold text-white disabled:opacity-50";

export default function SupplierLogin() {
  const navigate = useNavigate();
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [testOtp, setTestOtp] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (hasSupplierSession()) navigate(landingPath(getSupplier()), { replace: true });
  }, [navigate]);

  const send = async (event) => {
    event?.preventDefault();
    setBusy(true);
    try {
      const result = await supplierApi.requestOtp(phone);
      setTestOtp(result?.otp || "");
      setSent(true);
      toast.success("OTP sent to your phone");
    } catch (error) {
      toast.error(errorMessage(error, "Could not send the OTP"));
    } finally {
      setBusy(false);
    }
  };

  const verify = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const session = await supplierApi.verifyOtp(phone, otp);
      startSupplierSession(session);
      // Best effort: a supplier who refuses notifications still gets in.
      registerWebPushForCurrentModule("/material-supplier").catch(() => {});
      navigate(landingPath(session.supplier), { replace: true });
    } catch (error) {
      toast.error(errorMessage(error, "Could not sign you in"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-white px-6">
      <BackToVendorAppsButton />
      <div className="w-full max-w-sm">
        <div className="mb-7 text-center">
          <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-orange-600"><Truck className="h-7 w-7" /></span>
          <h1 className="text-xl font-bold text-gray-900">Material supplier sign in</h1>
          <p className="mt-1.5 text-sm text-gray-500">{sent ? `Enter the code sent to ${phone}` : "See your orders, send material and follow your payments."}</p>
        </div>
        {!sent ? (
          <form onSubmit={send} className="space-y-3.5">
            <label className="block text-sm font-medium text-gray-700">
              Mobile number
              <input className={`${box} mt-1.5`} type="tel" inputMode="numeric" autoComplete="tel" placeholder="10-digit number" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(-10))} />
            </label>
            <button type="submit" className={button} disabled={busy || phone.length !== 10}>{busy ? "Sending…" : "Send OTP"}</button>
          </form>
        ) : (
          <form onSubmit={verify} className="space-y-3.5">
            <input aria-label="OTP" className={`${box} text-center text-lg tracking-[0.4em]`} inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} />
            {testOtp ? <p className="rounded-lg bg-amber-50 px-3 py-2 text-center text-xs text-amber-700">Test mode: your code is <b>{testOtp}</b></p> : null}
            <button type="submit" className={button} disabled={busy || otp.length < 4}>{busy ? "Checking…" : "Sign in"}</button>
            <div className="flex justify-between text-sm font-medium text-orange-600">
              <button type="button" onClick={() => { setSent(false); setOtp(""); }}>Change number</button>
              <button type="button" onClick={send} disabled={busy}>Send again</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
