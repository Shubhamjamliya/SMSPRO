// The web keeps the in-progress login in sessionStorage ("deliveryAuthData"). In the app it only
// has to survive the push from Sign in to OTP, so it lives in memory for this launch.
let pending = null;

export const setPendingLogin = (value) => {
  pending = value || null;
};
export const getPendingLogin = () => pending;
export const clearPendingLogin = () => {
  pending = null;
};
