// Where a grocery order goes: the app's chosen location, with the contact of the saved address it
// matches (web utils/deliveryAddressLabel.js and CheckoutPage's buildAddressForOrder).
import { useEffect, useState } from "react";
import { getWallet } from "../../api/wallet";
import { useAuth } from "../../context/AuthContext";
import { useAppLocation } from "../../context/LocationContext";
import { addressToLocation, useProfile } from "../../context/ProfileContext";

const plain = (text) => String(text || "").trim().toLowerCase();
const textOf = (loc) => loc?.formattedAddress || loc?.address || "";
export const labelText = (label) => (label === "Office" ? "Work" : label);

export function useDelivery() {
  const { user } = useAuth();
  const { location } = useAppLocation();
  const { userProfile, addresses } = useProfile();
  const text = textOf(location);
  const saved = text ? addresses.find((a) => plain(textOf(addressToLocation(a))) === plain(text)) : null;
  const label = saved ? saved.label || "Other" : "Current";
  const name = saved?.name || userProfile?.name || user?.name || "";
  const phone = saved?.phone || userProfile?.phone || user?.phone || "";
  const lat = Number(location?.latitude);
  const lng = Number(location?.longitude);

  /** Body the order API expects; null when no address has been chosen. */
  const forOrder = () => {
    if (!text) return null;
    const parts = text.split(",").map((p) => p.trim()).filter(Boolean);
    const street = saved?.street || parts[0] || text;
    const details = saved ? saved.additionalDetails || "" : parts.slice(1, -1).join(", ");
    const city = saved?.city || location.city || parts.at(-1) || "";
    const type = saved && ["Home", "Office"].includes(label) ? label : "Other";
    return {
      type, label: type, name, phone, street, address: street, additionalDetails: details, landmark: details, city,
      state: saved?.state || location.state || city,
      zipCode: String(saved?.zipCode || location.postalCode || location.pincode || ""),
      ...(Number.isFinite(lat) && Number.isFinite(lng) ? { location: { lat, lng } } : {}),
    };
  };
  return { text, label, saved, addresses, name: name || "Customer", phone, codAllowed: userProfile?.isCodAllowed !== false, forOrder };
}

export function useWalletBalance() {
  const { userProfile } = useProfile();
  const [balance, setBalance] = useState(null);
  useEffect(() => {
    let active = true;
    getWallet().then((res) => active && setBalance(Number(res?.data?.wallet?.balance) || 0), () => {});
    return () => {
      active = false;
    };
  }, []);
  return balance ?? (Number(userProfile?.walletBalance) || 0);
}
