import { useEffect } from "react";
import { userAPI } from "@food/api";

/** "+91 98765 43210" and "919876543210" both become the ten digits the form expects. */
const localPhone = (value) => {
  const digits = String(value || "").replace(/\D/g, "");
  return digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
};

/**
 * Fill a booking form's name and mobile number from the customer's profile.
 * Only empty fields are filled, so whatever they have typed (booking for someone else) stays.
 */
export default function useProfileContact(setInfo) {
  useEffect(() => {
    let cancelled = false;
    userAPI.getProfile()
      .then((response) => {
        const user = response?.data?.data?.user;
        if (cancelled || !user) return;
        setInfo((current) => ({
          ...current,
          name: current.name || user.name || user.fullName || "",
          phone: current.phone || localPhone(user.phone),
        }));
      })
      // No profile (offline, expired session): the customer simply types the two fields.
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [setInfo]);
}
