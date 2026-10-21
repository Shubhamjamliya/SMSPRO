import cron from 'node-cron';
import { TaxiRide } from '../models/taxiRide.model.js';
import { TaxiRideEvent } from '../models/taxiRideEvent.model.js';
import { tryAssignRide } from '../services/rideDispatch.service.js';
import { getSearchRadiusKm } from '../services/settings.service.js';
import { releaseCouponRedemption } from '../services/coupon.service.js';
import { logger } from '../../../utils/logger.js';
import { getIO, rooms } from '../../../config/socket.js';

const MAX_ATTEMPTS = 5;
/** Driver modal accept window (NewOrderModal OFFER_SECONDS) */
const DRIVER_OFFER_SECONDS = 30;
/** Pause after offer expires before next dispatch attempt */
const RETRY_GAP_SECONDS = 20;
/** Total wait between attempts: 30s offer + 20s gap */
const WAIT_SECONDS = DRIVER_OFFER_SECONDS + RETRY_GAP_SECONDS; // 50
const RADIUS_EXPAND_KM = 2;

/** Retry driver earnings that failed to credit at completion (never lose a payout). */
async function retryMissedEarnings() {
    const missed = await TaxiRide.find({
        status: 'completed',
        isDeleted: { $ne: true },
        earningsCreditedAt: null,
        completedAt: { $lte: new Date(Date.now() - 60 * 1000) },
    }).limit(20);
    if (!missed.length) return;
    const { creditDriverEarnings } = await import('../services/ridePayment.service.js');
    for (const ride of missed) {
        await creditDriverEarnings(ride);
        if (ride.earningsCreditedAt) await ride.save();
    }
}

// Run every 10 seconds
export function startRideDispatchCron() {
    cron.schedule('*/10 * * * * *', async () => {
        try {
            await retryMissedEarnings().catch((e) => logger.warn(`[TaxiDispatchCron] earnings retry: ${e?.message || e}`));
            const cutoffTime = new Date(Date.now() - WAIT_SECONDS * 1000);
            
            // Find rides that are searching and haven't been pinged in 30 seconds
            const stalledRides = await TaxiRide.find({
                status: 'searching',
                isDeleted: { $ne: true },
                'dispatch.status': 'unassigned',
                $or: [
                    { 'dispatch.lastAttemptAt': { $lte: cutoffTime } },
                    { 'dispatch.lastAttemptAt': null }
                ]
            });

            for (const ride of stalledRides) {
                const currentAttempt = ride.dispatch?.currentAttempt || 1; // It was incremented once on create
                
                if (currentAttempt >= MAX_ATTEMPTS) {
                    // Timeout! Cancel the ride
                    // Atomic: a driver accepting between the find() above and now must win
                    const cancelled = await TaxiRide.findOneAndUpdate(
                        {
                            _id: ride._id,
                            status: 'searching',
                            'dispatch.status': 'unassigned',
                        },
                        {
                            $set: {
                                status: 'cancelled_by_system',
                                cancelReason: 'No drivers accepted the ride within the timeout period.',
                                cancelledAt: new Date(),
                                'dispatch.status': 'cancelled',
                            },
                        },
                        { new: true },
                    );
                    if (!cancelled) continue;
                    ride.cancelReason = cancelled.cancelReason;

                    if (cancelled.coupon?.couponId) {
                        await releaseCouponRedemption(
                            cancelled.coupon.couponId,
                            cancelled.coupon.discountAmount,
                        ).catch(() => {});
                    }

                    await TaxiRideEvent.create({
                        rideId: ride._id,
                        eventType: 'SYSTEM_CANCELLED',
                        metadata: { reason: 'max_attempts_reached', attempts: currentAttempt }
                    });

                    logger.info(`[TaxiDispatchCron] Ride ${ride._id} timed out after ${currentAttempt} attempts.`);
                    
                    // Notify user via socket (rider listens to ride_status_update)
                    const io = getIO();
                    if (io && ride.userId) {
                        const payload = {
                            module: 'taxi',
                            jobType: 'ride',
                            rideId: String(ride._id),
                            rideNumber: ride.rideNumber,
                            status: 'cancelled_by_system',
                            cancelReason: ride.cancelReason,
                        };
                        io.to(rooms.user(ride.userId)).emit('ride_status_update', payload);
                        io.to(rooms.user(ride.userId)).emit('ride_cancelled', payload);
                        io.to(rooms.user(ride.userId)).emit('ride_update', payload);
                    }
                    // Stop any still-ringing offer on drivers' phones
                    if (io) {
                        const driverIds = new Set((ride.dispatch?.offeredTo || []).map((o) => String(o.partnerId)));
                        for (const pid of driverIds) {
                            io.to(rooms.delivery(pid)).emit('ride_cancelled', {
                                module: 'taxi',
                                jobType: 'ride',
                                rideId: String(ride._id),
                                rideNumber: ride.rideNumber,
                                orderId: ride.rideNumber,
                                status: 'cancelled',
                            });
                        }
                    }
                } else {
                    // Try assigning again with expanded radius
                    const baseRadius = await getSearchRadiusKm();
                    // After attempt N, next radius = base + N*2 (attempt 2 → +2, attempt 3 → +4, …)
                    const newRadius = baseRadius + (currentAttempt * RADIUS_EXPAND_KM);
                    
                    logger.info(`[TaxiDispatchCron] Ride ${ride._id} stalled. Triggering attempt ${currentAttempt + 1} with radius ${newRadius}km`);
                    
                    await tryAssignRide(String(ride._id), newRadius);
                }
            }
        } catch (error) {
            logger.error(`[TaxiDispatchCron] Error executing loop: ${error.message}`);
        }
    });
}
