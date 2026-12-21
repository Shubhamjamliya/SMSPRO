// Taxi and porter partner endpoints used by the delivery app (web modules/taxi/services/api.js
// taxiPartnerApi and modules/porter/user/services/api.js porterPartnerApi).
import { api } from "./client";

const unwrap = (res) => res?.data ?? res ?? {};
const one = (key) => (res) => unwrap(res)[key] || unwrap(res);

export const taxiPartnerApi = {
  getActiveRide: async () => unwrap(await api.get("/taxi/partner/rides/active"))?.ride || null,
  listRides: async (params = {}) => unwrap(await api.get("/taxi/partner/rides", { params })).rides || [],
  acceptRide: async (id) => one("ride")(await api.post(`/taxi/partner/rides/${id}/accept`)),
  markArrived: async (id) => one("ride")(await api.post(`/taxi/partner/rides/${id}/arrived`)),
  startRide: async (id, otp) => one("ride")(await api.post(`/taxi/partner/rides/${id}/start`, { otp })),
  reachDrop: async (id, body = {}) => one("ride")(await api.post(`/taxi/partner/rides/${id}/reach-drop`, body)),
  createCollectQr: async (id) => unwrap(await api.post(`/taxi/partner/rides/${id}/collect/qr`)),
  collectCash: async (id) => one("ride")(await api.post(`/taxi/partner/rides/${id}/collect/cash`)),
  getPaymentStatus: async (id) => one("ride")(await api.get(`/taxi/partner/rides/${id}/payment-status`)),
  completeRide: async (id, body = {}) => one("ride")(await api.post(`/taxi/partner/rides/${id}/complete`, body)),
};

export const porterPartnerApi = {
  getActiveTrip: async () => unwrap(await api.get("/porter/partner/trips/active")).trip || null,
  listTrips: async (params = {}) => unwrap(await api.get("/porter/partner/trips", { params })).trips || [],
  acceptTrip: async (id) => one("trip")(await api.post(`/porter/partner/trips/${id}/accept`)),
  markArrived: async (id) => one("trip")(await api.post(`/porter/partner/trips/${id}/arrived`)),
  startTrip: async (id, otp) => one("trip")(await api.post(`/porter/partner/trips/${id}/start`, { otp })),
  markLoaded: async (id) => one("trip")(await api.post(`/porter/partner/trips/${id}/loaded`)),
  markAtDrop: async (id, body = {}) => one("trip")(await api.post(`/porter/partner/trips/${id}/at-drop`, body)),
  collectCash: async (id, body = {}) => one("trip")(await api.post(`/porter/partner/trips/${id}/collect/cash`, body)),
  createCollectQr: async (id, body = {}) => unwrap(await api.post(`/porter/partner/trips/${id}/collect/qr`, body)),
  getPaymentStatus: async (id) => one("trip")(await api.get(`/porter/partner/trips/${id}/payment-status`)),
  completeTrip: async (id, body = {}) => one("trip")(await api.post(`/porter/partner/trips/${id}/complete`, body)),
};
