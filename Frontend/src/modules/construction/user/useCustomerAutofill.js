import { useEffect, useRef } from "react";
import { useAuth } from "@core/context/AuthContext";
import { useLocation as useAppLocation } from "@food/hooks/useLocation";

const isMeaningfulAddress = (value) => {
  const normalized = String(value || "").trim().toLowerCase();
  return Boolean(
    normalized &&
      normalized !== "select location" &&
      normalized !== "current location" &&
      !/^-?\d+\.\d+,\s*-?\d+\.\d+$/.test(normalized),
  );
};

/**
 * Prefills contact details (name, phone) from the logged-in user and
 * site/delivery address fields from the selected header location. Runs once
 * per source so user edits or cleared fields are never overwritten.
 */
export function useCustomerAutofill(setInfo) {
  const { user } = useAuth();
  const { location } = useAppLocation();

  const didUserRef = useRef(false);
  const didCityRef = useRef(false);
  const didLocationRef = useRef(false);

  useEffect(() => {
    if (didUserRef.current || !user) return;
    const name = String(user.name || user.fullName || "").trim();
    const phone = String(user.phone || user.mobile || "").trim();
    if (!name && !phone) return;

    didUserRef.current = true;
    setInfo((prev) => ({
      ...prev,
      name: prev.name?.trim() ? prev.name : name,
      phone: prev.phone?.trim() ? prev.phone : phone,
    }));
  }, [setInfo, user]);

  useEffect(() => {
    if (!location) return;

    const city = String(location.city || "").trim();
    if (!didCityRef.current && city) {
      didCityRef.current = true;
      setInfo((prev) => (prev.city?.trim() ? prev : { ...prev, city }));
    }

    if (didLocationRef.current) return;
    const lat = Number(location.latitude ?? location.lat);
    const lng = Number(location.longitude ?? location.lng);
    const hasCoords =
      Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);
    const rawAddress = location.formattedAddress || location.address || "";
    const address = isMeaningfulAddress(rawAddress) ? String(rawAddress).trim() : "";

    if (!hasCoords && !address) return;
    didLocationRef.current = true;

    const area = String(location.area || "").trim();
    const state = String(location.state || "").trim();
    const pincode = String(location.pincode || location.postalCode || "").trim();

    setInfo((prev) => {
      const prevHasPin = Number.isFinite(prev.lat) && Number.isFinite(prev.lng);
      const next = { ...prev };
      if (!prev.address?.trim() && address) next.address = address;
      if (!prevHasPin && hasCoords) {
        next.lat = lat;
        next.lng = lng;
      }
      if ("area" in prev && !prev.area?.trim() && area) next.area = area;
      if (!prev.state?.trim() && state) next.state = state;
      if (!prev.pincode?.trim() && pincode) next.pincode = pincode;
      if (!prev.city?.trim() && city) next.city = city;
      return next;
    });
  }, [location, setInfo]);
}
