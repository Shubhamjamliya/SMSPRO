// Prefills name and phone from the account and the site address from the chosen app location
// (web construction/user/useCustomerAutofill.js). Runs once per source, so edits are never overwritten.
import { useEffect, useRef } from "react";
import { useAuth } from "../../context/AuthContext";
import { useAppLocation } from "../../context/LocationContext";

const real = (value) => {
  const v = String(value || "").trim().toLowerCase();
  return Boolean(v && v !== "select location" && v !== "current location" && !/^-?\d+\.\d+,\s*-?\d+\.\d+$/.test(v));
};
const text = (v) => (real(v) ? String(v).trim() : "");

export const EMPTY_SITE = { name: "", phone: "", city: "", area: "", address: "", lat: null, lng: null, state: "", pincode: "", landmark: "" };
export const hasPin = (p) => p?.lat != null && p?.lng != null && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng));

export function useCustomerAutofill(setInfo) {
  const { user } = useAuth();
  const { location } = useAppLocation();
  const didUserRef = useRef(false);
  const didPlaceRef = useRef(false);

  useEffect(() => {
    if (didUserRef.current || !user) return;
    const name = String(user.name || user.fullName || "").trim();
    const phone = String(user.phone || user.mobile || "").trim();
    if (!name && !phone) return;
    didUserRef.current = true;
    setInfo((prev) => ({ ...prev, name: prev.name.trim() ? prev.name : name, phone: prev.phone.trim() ? prev.phone : phone }));
  }, [setInfo, user]);

  useEffect(() => {
    if (didPlaceRef.current || !location) return;
    const lat = Number(location.latitude ?? location.lat);
    const lng = Number(location.longitude ?? location.lng);
    const coords = Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);
    const address = text(location.formattedAddress) || text(location.address);
    if (!coords && !address) return;
    didPlaceRef.current = true;
    setInfo((prev) => ({
      ...prev,
      address: prev.address.trim() || address,
      ...(hasPin(prev) || !coords ? {} : { lat, lng }),
      city: prev.city.trim() || text(location.city),
      area: prev.area?.trim() || text(location.area),
      state: prev.state.trim() || text(location.state),
      pincode: prev.pincode.trim() || text(location.pincode || location.postalCode),
    }));
  }, [location, setInfo]);
}

/** A place from the map or search: fills what it knows, keeps what was typed otherwise. */
export const mergePlace = (place) => (c) => ({
  ...c,
  address: place.address || c.address,
  lat: place.lat,
  lng: place.lng,
  city: place.city || c.city,
  area: place.area || c.area,
  state: place.state || c.state,
  pincode: place.pincode || c.pincode,
});
