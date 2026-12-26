import axiosInstance from "@core/api/axios";

const unwrap = (response) => response?.data?.data ?? response?.data ?? response;
const BASE = "/construction/material-supplier";

const supplierApi = {
  requestOtp: async (phone) => unwrap(await axiosInstance.post(`${BASE}/auth/request-otp`, { phone })),
  verifyOtp: async (phone, otp) => unwrap(await axiosInstance.post(`${BASE}/auth/verify-otp`, { phone, otp })),
  logout: async (refreshToken) => axiosInstance.post(`${BASE}/auth/logout`, { refreshToken }),
  getMe: async () => unwrap(await axiosInstance.get(`${BASE}/me`))?.supplier,
  getOptions: async () => unwrap(await axiosInstance.get(`${BASE}/options`)),
  register: async (body) => unwrap(await axiosInstance.post(`${BASE}/registration`, body))?.supplier,
  updateProfile: async (body) => unwrap(await axiosInstance.patch(`${BASE}/profile`, body))?.supplier,

  /** { on, validDays, deliveryKm, items }: their own prices, never what a customer pays. */
  getPrices: async () => unwrap(await axiosInstance.get(`${BASE}/prices`)),
  savePrices: async (items) => unwrap(await axiosInstance.put(`${BASE}/prices`, { items })),
  confirmPrices: async () => unwrap(await axiosInstance.post(`${BASE}/prices/confirm`)),

  /** Fixed-price bookings nearby; the first to accept gets it. */
  listOffers: async () => unwrap(await axiosInstance.get(`${BASE}/offers`))?.offers || [],
  acceptOffer: async (id, lines) => unwrap(await axiosInstance.post(`${BASE}/offers/${id}/accept`, { lines })),
  declineOffer: async (id) => unwrap(await axiosInstance.post(`${BASE}/offers/${id}/decline`)),

  listEnquiries: async () => unwrap(await axiosInstance.get(`${BASE}/enquiries`))?.enquiries || [],
  getEnquiry: async (id) => unwrap(await axiosInstance.get(`${BASE}/enquiries/${id}`))?.enquiry,
  replyEnquiry: async (id, body) => unwrap(await axiosInstance.post(`${BASE}/enquiries/${id}/reply`, body))?.enquiry,

  listOrders: async () => unwrap(await axiosInstance.get(`${BASE}/orders`))?.orders || [],
  getOrder: async (id) => unwrap(await axiosInstance.get(`${BASE}/orders/${id}`))?.order,
  accept: async (id) => unwrap(await axiosInstance.post(`${BASE}/orders/${id}/accept`))?.order,
  reject: async (id, reason) => unwrap(await axiosInstance.post(`${BASE}/orders/${id}/reject`, { reason }))?.order,
  dispatch: async (id, note) => unwrap(await axiosInstance.post(`${BASE}/orders/${id}/dispatch`, { note }))?.order,
  deliver: async (id, body) => unwrap(await axiosInstance.post(`${BASE}/orders/${id}/deliver`, body))?.order,
  /** { on, available, held, reserved, paidOut, hasBank, withdrawals } */
  getWallet: async () => unwrap(await axiosInstance.get(`${BASE}/wallet`)),
  withdraw: async (amount) => unwrap(await axiosInstance.post(`${BASE}/wallet/withdrawals`, { amount })),
  addBill: async (id, url) => unwrap(await axiosInstance.post(`${BASE}/orders/${id}/bills`, { url }))?.order,
  downloadPdf: async (id) => (await axiosInstance.get(`${BASE}/orders/${id}/order.pdf`, { responseType: "blob" })).data,

  // Same names as the contractor's API: the notification panel is shared.
  getNotifications: async () => unwrap(await axiosInstance.get(`${BASE}/notifications`)),
  markNotificationsRead: async (id) => unwrap(await axiosInstance.post(`${BASE}/notifications/read`, id ? { id } : {})),
  clearNotifications: async () => unwrap(await axiosInstance.delete(`${BASE}/notifications`)),
};

export const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

export default supplierApi;
