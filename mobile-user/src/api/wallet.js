// Wallet and referrals. Web: userAPI.getWallet/createWalletTopupOrder/verifyWalletTopupPayment/
// getReferralStats/getReferralDetails.
import { api } from "./client";
import { createInFlightCache, stableStringify } from "./cache";

const walletCache = createInFlightCache({ ttlMs: 3000 });

// data.wallet: {balance, referralEarnings, transactions}. 3 s cache per query, like web.
// `source` (PORTER, TAXI, ...) limits the history to one module; `force` skips the cache.
export function getWallet({ force = false, ...params } = {}) {
  const key = stableStringify(params);
  if (force) walletCache.invalidate(key);
  return walletCache.getOrCreate(key, () => api.get("/food/user/wallet", { params }));
}
getWallet.invalidate = () => walletCache.invalidate();

// amount in rupees (> 0, <= 50000). data.razorpay: {key, orderId, amount (paise), currency}
export function createWalletTopupOrder(amount) {
  return api.post("/food/user/wallet/topup/order", { amount: Number(amount) });
}

// Body: {razorpayOrderId, razorpayPaymentId, razorpaySignature, amount (rupees, required)} -> data.wallet
export async function verifyWalletTopupPayment(body) {
  const res = await api.post("/food/user/wallet/topup/verify", body ?? {});
  getWallet.invalidate();
  return res;
}

// data.stats: {referralCount, totalReferralEarnings, rewardAmount}
export function getReferralStats() {
  return api.get("/food/user/referrals/stats");
}

// data: {stats, invitedFriends}
export function getReferralDetails() {
  return api.get("/food/user/referrals/details");
}
