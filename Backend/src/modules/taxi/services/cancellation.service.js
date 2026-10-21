import { getOrCreateSettings, mapCancellation } from './settings.service.js';
import { TaxiRide } from '../models/taxiRide.model.js';
import { logger } from '../../../utils/logger.js';

export async function getCancellationPolicy() {
    const doc = await getOrCreateSettings();
    return mapCancellation(doc?.cancellation);
}

/** searching → no driver yet; arriving → driver accepted / on the way; arrived → at pickup */
export function cancellationStage(status) {
    if (status === 'arrived') return 'arrived';
    if (['assigned', 'arriving'].includes(status)) return 'arriving';
    return 'searching';
}

export async function previewRiderCancellation(ride) {
    const policy = await getCancellationPolicy();
    const stage = cancellationStage(ride.status);
    let fee = policy.rider[stage] || 0;
    let waived = false;
    if (fee > 0 && stage !== 'searching' && policy.freeCancelSeconds > 0) {
        const acceptedAt = ride.dispatch?.acceptedAt ? new Date(ride.dispatch.acceptedAt).getTime() : 0;
        if (acceptedAt && Date.now() - acceptedAt <= policy.freeCancelSeconds * 1000) {
            fee = 0;
            waived = true;
        }
    }
    return { stage, fee, waived, freeCancelSeconds: policy.freeCancelSeconds };
}

export async function previewDriverCancellation(ride) {
    const policy = await getCancellationPolicy();
    const stage = cancellationStage(ride.status);
    return { stage, penalty: stage === 'searching' ? 0 : policy.driver[stage] || 0 };
}

/** Charge the rider's wallet; fee goes to the assigned driver as compensation. */
export async function chargeRiderCancellation(ride, { stage, fee }) {
    if (!(fee > 0)) return { riderFee: 0, riderFeeStatus: 'none' };
    let status = 'paid';
    try {
        const { deductWalletBalance } = await import('../../food/user/services/userWallet.service.js');
        await deductWalletBalance(ride.userId, fee, `Taxi cancellation fee ${ride.rideNumber}`, {
            orderId: `${ride._id}:cancel`,
            module: 'taxi',
            rideNumber: ride.rideNumber,
        });
    } catch (err) {
        status = 'unpaid';
        logger.warn(`[TaxiCancel] rider fee not collected ride=${ride._id}: ${err?.message || err}`);
    }
    const driverId = ride.dispatch?.deliveryPartnerId;
    if (status === 'paid' && driverId && stage !== 'searching') {
        try {
            const { creditWallet } = await import('../../../core/payments/wallet.service.js');
            await creditWallet({
                entityType: 'deliveryBoy',
                entityId: driverId,
                amount: fee,
                description: `Taxi ${ride.rideNumber} cancellation compensation`,
                category: 'delivery_earning',
                orderId: String(ride._id),
                module: 'taxi',
                metadata: { module: 'taxi', kind: 'cancellation_compensation', rideId: String(ride._id) },
            });
        } catch (err) {
            logger.warn(`[TaxiCancel] driver compensation failed ride=${ride._id}: ${err?.message || err}`);
        }
    }
    return { riderFee: fee, riderFeeStatus: status };
}

/** Unpaid cancellation fees this rider still owes (wallet was short at cancel time). */
export async function getPendingRiderDues(userId) {
    const rides = await TaxiRide.find({
        userId,
        'cancellation.riderFeeStatus': 'unpaid',
        'cancellation.riderFee': { $gt: 0 },
    })
        .select('rideNumber userId status dispatch cancellation')
        .lean();
    const total = rides.reduce((sum, r) => sum + Number(r.cancellation?.riderFee || 0), 0);
    return { rides, total: Math.round(total * 100) / 100 };
}

/** Try to collect every unpaid fee from the rider's wallet; returns what is still owed. */
export async function settlePendingRiderDues(userId) {
    const { rides } = await getPendingRiderDues(userId);
    for (const ride of rides) {
        const res = await chargeRiderCancellation(ride, {
            stage: ride.cancellation?.stage || 'searching',
            fee: Number(ride.cancellation?.riderFee || 0),
        });
        if (res.riderFeeStatus === 'paid') {
            await TaxiRide.updateOne(
                { _id: ride._id },
                { $set: { 'cancellation.riderFeeStatus': 'paid' } },
            );
        }
    }
    return getPendingRiderDues(userId);
}

/** Settle all unpaid dues when a subsequent ride with cancellation dues attached has been paid. */
export async function settlePendingRiderDuesFromPaidRide(userId, rideId) {
    if (!userId) return { rides: [], total: 0 };
    const { rides } = await getPendingRiderDues(userId);
    for (const ride of rides) {
        await TaxiRide.updateOne(
            { _id: ride._id },
            {
                $set: {
                    'cancellation.riderFeeStatus': 'paid',
                    'cancellation.settledInRideId': rideId,
                    'cancellation.settledAt': new Date(),
                },
            },
        );
        const driverId = ride.dispatch?.deliveryPartnerId;
        const fee = Number(ride.cancellation?.riderFee || 0);
        const stage = ride.cancellation?.stage || 'arriving';
        if (driverId && stage !== 'searching' && fee > 0) {
            try {
                const { creditWallet } = await import('../../../core/payments/wallet.service.js');
                await creditWallet({
                    entityType: 'deliveryBoy',
                    entityId: driverId,
                    amount: fee,
                    description: `Taxi ${ride.rideNumber} cancellation compensation (settled in ride)`,
                    category: 'delivery_earning',
                    orderId: String(ride._id),
                    module: 'taxi',
                    metadata: {
                        module: 'taxi',
                        kind: 'cancellation_compensation',
                        rideId: String(ride._id),
                        settledInRideId: String(rideId),
                    },
                });
            } catch (err) {
                logger.warn(`[TaxiCancel] driver compensation failed for settled ride=${ride._id}: ${err?.message || err}`);
            }
        }
    }
    return getPendingRiderDues(userId);
}

/** Debit the driver's wallet (may go negative so it is recovered from future earnings). */
export async function chargeDriverCancellation(ride, { penalty }) {
    if (!(penalty > 0)) return { driverPenalty: 0 };
    try {
        const { debitWallet } = await import('../../../core/payments/wallet.service.js');
        await debitWallet({
            entityType: 'deliveryBoy',
            entityId: ride.dispatch.deliveryPartnerId,
            amount: penalty,
            description: `Taxi ${ride.rideNumber} cancellation penalty`,
            category: 'adjustment',
            orderId: String(ride._id),
            module: 'taxi',
            metadata: { module: 'taxi', kind: 'cancellation_penalty', rideId: String(ride._id) },
            allowNegative: true,
        });
    } catch (err) {
        logger.warn(`[TaxiCancel] driver penalty failed ride=${ride._id}: ${err?.message || err}`);
    }
    return { driverPenalty: penalty };
}
