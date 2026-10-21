import mongoose from 'mongoose';

/**
 * Singleton taxi module settings (one document, key = "default").
 */
const taxiSettingsSchema = new mongoose.Schema(
    {
        key: {
            type: String,
            default: 'default',
            unique: true,
            index: true,
        },
        /** Max distance (km) from pickup to offer a ride to a driver */
        searchRadiusKm: {
            type: Number,
            default: 8,
            min: 1,
            max: 100,
        },
        /** Flat ₹ cancellation charges by ride stage (0 = free) */
        cancellation: {
            rider: {
                searching: { type: Number, default: 0, min: 0 },
                arriving: { type: Number, default: 0, min: 0 },
                arrived: { type: Number, default: 0, min: 0 },
            },
            driver: {
                arriving: { type: Number, default: 0, min: 0 },
                arrived: { type: Number, default: 0, min: 0 },
            },
            /** Rider can cancel free for this many seconds after a driver accepts */
            freeCancelSeconds: { type: Number, default: 0, min: 0 },
        },
    },
    {
        collection: 'taxi_settings',
        timestamps: true,
    },
);

export const TaxiSettings = mongoose.models.TaxiSettings
    || mongoose.model('TaxiSettings', taxiSettingsSchema, 'taxi_settings');
