import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Clock3, XCircle } from "lucide-react";
import SignOutButton from "../components/SignOutButton";
import supplierApi from "../supplierApi";
import { getSupplier, saveSupplier } from "../session";

/** Waiting for the office, or turned down with a reason. Moves on by itself once approved. */
export default function SupplierStatus() {
  const navigate = useNavigate();
  const [supplier, setSupplier] = useState(getSupplier());

  useEffect(() => {
    const check = () => supplierApi.getMe().then((me) => {
      saveSupplier(me);
      setSupplier(me);
      if (me.status === "approved") navigate("/material-supplier/orders", { replace: true });
    }).catch(() => {});
    check();
    const timer = setInterval(() => document.visibilityState === "visible" && check(), 30000);
    return () => clearInterval(timer);
  }, [navigate]);

  const rejected = supplier?.status === "rejected";
  const Icon = rejected ? XCircle : Clock3;
  return (
    <div className="flex min-h-screen items-center justify-center bg-white px-6">
      <div className="w-full max-w-sm space-y-4 text-center">
        <Icon className={`mx-auto h-12 w-12 ${rejected ? "text-red-500" : "text-orange-500"}`} />
        <h1 className="text-xl font-bold text-gray-900">{rejected ? "Your registration needs a change" : "Our office is checking your details"}</h1>
        <p className="text-sm text-gray-600">{rejected ? supplier.rejectionReason || "Please check your details and send them again." : "You will be told here as soon as you are approved."}</p>
        {rejected ? <button type="button" onClick={() => navigate("/material-supplier/register")} className="w-full rounded-xl bg-orange-600 py-3.5 text-[15px] font-semibold text-white">Correct and send again</button> : null}
        <SignOutButton />
      </div>
    </div>
  );
}
