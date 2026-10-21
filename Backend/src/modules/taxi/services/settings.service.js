import { TaxiSettings } from '../models/taxiSettings.model.js';
import { ValidationError } from '../../../core/auth/errors.js';

const DEFAULTS = {
    searchRadiusKm: 8,
};

const num0 = (v) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
};

export function mapCancellation(c = {}) {
    return {
        rider: {
            searching: num0(c?.rider?.searching),
            arriving: num0(c?.rider?.arriving),
            arrived: num0(c?.rider?.arrived),
        },
        driver: {
            arriving: num0(c?.driver?.arriving),
            arrived: num0(c?.driver?.arrived),
        },
        freeCancelSeconds: Math.round(num0(c?.freeCancelSeconds)),
    };
}

function mapSettings(doc) {
    return {
        searchRadiusKm: Number(doc?.searchRadiusKm ?? DEFAULTS.searchRadiusKm),
        cancellation: mapCancellation(doc?.cancellation),
        updatedAt: doc?.updatedAt || null,
    };
}

export async function getOrCreateSettings() {
    let doc = await TaxiSettings.findOne({ key: 'default' });
    if (!doc) {
        doc = await TaxiSettings.create({
            key: 'default',
            ...DEFAULTS,
        });
    }
    return doc;
}

export async function getSettings() {
    const doc = await getOrCreateSettings();
    return mapSettings(doc);
}

/**
 * Used by dispatch — always returns a safe number.
 */
export async function getSearchRadiusKm() {
    try {
        const doc = await getOrCreateSettings();
        const km = Number(doc.searchRadiusKm);
        if (!Number.isFinite(km) || km < 1) return DEFAULTS.searchRadiusKm;
        return Math.min(100, Math.max(1, km));
    } catch {
        return DEFAULTS.searchRadiusKm;
    }
}

export async function updateSettings(body = {}) {
    const next = {};

    if (body.searchRadiusKm !== undefined) {
        const km = Number(body.searchRadiusKm);
        if (!Number.isFinite(km) || km < 1 || km > 100) {
            throw new ValidationError('searchRadiusKm must be between 1 and 100');
        }
        next.searchRadiusKm = Math.round(km * 10) / 10;
    }

    if (body.cancellation !== undefined) {
        const c = body.cancellation || {};
        const values = [
            c?.rider?.searching, c?.rider?.arriving, c?.rider?.arrived,
            c?.driver?.arriving, c?.driver?.arrived, c?.freeCancelSeconds,
        ];
        if (values.some((v) => v !== undefined && !(Number(v) >= 0))) {
            throw new ValidationError('Cancellation amounts must be zero or more');
        }
        next.cancellation = mapCancellation(c);
    }

    if (!Object.keys(next).length) {
        throw new ValidationError('No valid settings fields to update');
    }

    const doc = await TaxiSettings.findOneAndUpdate(
        { key: 'default' },
        { $set: next, $setOnInsert: { key: 'default' } },
        { new: true, upsert: true },
    );

    return mapSettings(doc);
}
