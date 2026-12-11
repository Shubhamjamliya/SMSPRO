import mongoose from 'mongoose';
import { actionPerformerSchema } from '../../../core/models/actionPerformer.schema.js';

/**
 * ServiceZone — one serviceable area, shared by Construction and AMC.
 *
 * Deliberately NOT the Home Service `Zone` collection. The same office draws both,
 * but a Doormeets zone is edited to change where cleaners work; if contractor routing
 * read the same documents, that edit would silently move construction jobs too. One
 * collection per concern, even where the shapes look alike.
 *
 * A zone answers two questions:
 *
 *   1. What may a customer standing here buy?  `amcCategories` / `constructionCategories`
 *      are the categories listed in this zone. A category in no zone is sold nowhere.
 *   2. Who can be sent the job?  A contractor lists the zones they cover, and dispatch
 *      intersects that with their professions (see profession.model.js).
 *
 * Shape: a drawn polygon, optionally WIDENED by a centre and radius — a point counts as
 * inside when it is in the polygon OR within `radiusKm` of `center`. That mirrors the
 * Home Service zone editor, so staff who already draw zones there need nothing new.
 */

const pointSchema = new mongoose.Schema(
  {
    lat: { type: Number, default: null, min: -90, max: 90 },
    lng: { type: Number, default: null, min: -180, max: 180 },
  },
  { _id: false },
);

const polygonSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['Polygon'], default: 'Polygon' },
    coordinates: { type: [[[Number]]], required: true },
  },
  { _id: false },
);

const serviceZoneSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    /** Stable handle for imports and support ("IND-CENTRAL"). Unique among live zones. */
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
    description: { type: String, default: '', trim: true, maxlength: 600 },
    city: { type: String, default: '', trim: true, maxlength: 80 },
    state: { type: String, default: '', trim: true, maxlength: 80 },

    /**
     * GeoJSON Polygon, [[[lng, lat], ...]] with the first point repeated last.
     * Left unset when the zone is defined by a centre and radius alone, which is why
     * it is a sub-schema with `default: undefined` — an empty object here would be
     * stored as an invalid geometry and make every $geoIntersects query throw.
     */
    geometry: { type: polygonSchema, default: undefined },

    /** Widens the zone beyond the drawn polygon; also lets a zone exist without one. */
    radiusEnabled: { type: Boolean, default: false },
    radiusKm: { type: Number, default: null, min: 0, max: 500 },
    center: { type: pointSchema, default: () => ({}) },

    /**
     * What is listed here. Empty means this zone sells nothing from that module —
     * which is a real state (a zone opened for AMC before construction launches),
     * so it is never read as "everything".
     */
    amcCategories: [{ type: mongoose.Schema.Types.ObjectId, ref: 'AmcCategory' }],
    constructionCategories: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ConstructionCategory' }],

    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
    displayOrder: { type: Number, default: 0 },

    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: actionPerformerSchema, default: null },
    createdBy: { type: actionPerformerSchema, default: null },
    updatedBy: { type: actionPerformerSchema, default: null },
  },
  { collection: 'service_zones', timestamps: true },
);

/** Point-in-zone lookups go through this; without it every booking scans the collection. */
serviceZoneSchema.index({ geometry: '2dsphere' });
serviceZoneSchema.index({ isDeleted: 1, status: 1, displayOrder: 1 });
/** Partial, so deleting a zone frees its code for reuse. */
serviceZoneSchema.index({ code: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });
serviceZoneSchema.index({ amcCategories: 1 });
serviceZoneSchema.index({ constructionCategories: 1 });

/** A zone has to be locatable: it needs a polygon, or a centre with a radius. */
serviceZoneSchema.pre('validate', function requireShape(next) {
  const hasPolygon = Array.isArray(this.geometry?.coordinates) && this.geometry.coordinates.length > 0;
  const hasCircle = this.radiusEnabled && Number(this.radiusKm) > 0
    && this.center?.lat != null && this.center?.lng != null;
  if (!hasPolygon && !hasCircle) {
    return next(new Error('Draw the zone on the map, or set a centre point and a radius'));
  }
  if (this.radiusEnabled && !(Number(this.radiusKm) > 0)) {
    return next(new Error('Set a radius greater than 0, or switch the radius off'));
  }
  next();
});

export const ServiceZone = mongoose.models.ServiceZone
  || mongoose.model('ServiceZone', serviceZoneSchema, 'service_zones');
