import { useEffect, useState } from "react";
import { toast } from "sonner";
import SupplierShell from "../components/SupplierShell";
import SupplierForm from "../components/SupplierForm";
import SignOutButton from "../components/SignOutButton";
import supplierApi, { errorMessage } from "../supplierApi";
import { saveSupplier } from "../session";

/** What they sell, where, and where to pay them. The phone number is how they sign in, so the office changes that. */
export default function SupplierProfile() {
  const [supplier, setSupplier] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    // Always the server's copy: the office may have changed it since they signed in.
    supplierApi.getMe().then((me) => { saveSupplier(me); setSupplier(me); }).catch((e) => setError(errorMessage(e, "Could not load your profile")));
  }, []);
  return (
    <SupplierShell title="Profile">
      {error ? <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p> : null}
      {supplier ? (
        <>
          <p className="text-sm text-gray-600">Signed in with {supplier.phone}. Call our office to change this number.</p>
          <SupplierForm
            supplier={supplier}
            submitLabel="Save"
            onSubmit={async (body) => {
              saveSupplier(await supplierApi.updateProfile(body));
              toast.success("Saved");
            }}
          />
        </>
      ) : null}
      <SignOutButton />
    </SupplierShell>
  );
}
