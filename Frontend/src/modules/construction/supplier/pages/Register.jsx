import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import SupplierForm from "../components/SupplierForm";
import SignOutButton from "../components/SignOutButton";
import supplierApi from "../supplierApi";
import { getSupplier, saveSupplier } from "../session";

export default function SupplierRegister() {
  const navigate = useNavigate();
  const supplier = getSupplier();
  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6">
      <div className="mx-auto max-w-lg space-y-4">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Tell us about your shop</h1>
          <p className="mt-1 text-sm text-gray-600">Our office checks every supplier before sending orders.</p>
        </div>
        {supplier.rejectionReason ? <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">Please correct this: {supplier.rejectionReason}</p> : null}
        <SupplierForm
          supplier={supplier}
          withDocuments
          submitLabel="Send for approval"
          onSubmit={async (body) => {
            saveSupplier(await supplierApi.register(body));
            toast.success("Sent to our office");
            navigate("/material-supplier/status", { replace: true });
          }}
        />
        <SignOutButton />
      </div>
    </div>
  );
}
