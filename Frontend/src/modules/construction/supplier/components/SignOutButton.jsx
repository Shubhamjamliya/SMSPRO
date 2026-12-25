import { useNavigate } from "react-router-dom";
import supplierApi from "../supplierApi";
import { endSupplierSession, getSupplierRefreshToken } from "../session";

export default function SignOutButton() {
  const navigate = useNavigate();
  const signOut = async () => {
    // Told to the server first, while the token is still here. Being offline must not trap them signed in.
    await supplierApi.logout(getSupplierRefreshToken()).catch(() => {});
    endSupplierSession();
    navigate("/all/vendorapps", { replace: true });
  };
  return <button type="button" onClick={signOut} className="w-full rounded-xl border border-gray-300 bg-white py-3 text-sm font-semibold text-gray-700">Sign out</button>;
}
