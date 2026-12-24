import mongoose from 'mongoose';

/**
 * Anything an owner protects with a QR: themselves, a vehicle, a family member,
 * or an item. Drivers are not assets — they are people with their own login and
 * live in SecurityDriverLink.
 *
 * A stranger who scans the tag sees `type`, `label`, `contact` and, for a
 * vehicle, its kind and plate (see public.service). Everything else is private
 * to the owner. The contact phone is shown as-is for now; number masking is
 * planned to replace it.
 */
export const ASSET_TYPES = ['self', 'vehicle', 'person', 'item'];

const securityAssetSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', required: true, index: true },
    type: { type: String, enum: ASSET_TYPES, required: true },
    assetNo: { type: String, required: true, unique: true },
    label: { type: String, required: true, trim: true, maxlength: 40 },
    photoUrl: { type: String, default: '' },

    // What the person who scans sees, with a Call button on `phone`.
    contact: {
      name: { type: String, trim: true, default: '' }, // owner's name (item, vehicle, self)
      phone: { type: String, trim: true, default: '' },
      address: { type: String, trim: true, default: '' },
      fatherName: { type: String, trim: true, default: '' }, // family member
      motherName: { type: String, trim: true, default: '' },
    },

    /**
     * Self asset only: a trusted person's number (last 10 digits). Private to the
     * owner — never shown on the scan page. An SOS also goes to this number.
     */
    trustedPhone: { type: String, trim: true, default: '' },

    /** Where the address was pinned on the map (registration or edit). Null when typed without the map. */
    location: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
    },

    vehicle: {
      kind: { type: String, enum: ['car', 'bike', 'scooter', 'other'], default: undefined },
      plateNo: { type: String, trim: true, uppercase: true, default: undefined },
      make: { type: String, trim: true, default: undefined },
      model: { type: String, trim: true, default: undefined },
      color: { type: String, trim: true, default: undefined },
    },
    person: {
      firstName: { type: String, trim: true, default: undefined },
      relation: { type: String, trim: true, default: undefined },
      notes: { type: String, trim: true, default: undefined },
      // DPDP Act: a parent adding a child's data records explicit consent.
      guardianConsentAt: { type: Date, default: undefined },
    },
    item: {
      category: { type: String, enum: ['pet', 'bag', 'keys', 'wallet', 'gadget', 'other'], default: undefined },
      description: { type: String, trim: true, default: undefined },
    },

    /** Lost mode: the scan page leads with "this is lost" and the owner's message. */
    lost: {
      on: { type: Boolean, default: false },
      message: { type: String, trim: true, default: '' },
      reward: { type: String, trim: true, default: '' },
      since: { type: Date, default: null },
    },

    /**
     * Shown only after someone presses the emergency button on the scan page
     * (a child found alone, a medical emergency) — never on a normal scan.
     */
    medical: {
      bloodGroup: { type: String, trim: true, default: '' },
      allergies: { type: String, trim: true, default: '' },
      conditions: { type: String, trim: true, default: '' },
      medications: { type: String, trim: true, default: '' },
    },

    alertPrefs: {
      push: { type: Boolean, default: true },
      sms: { type: Boolean, default: true },
      whatsapp: { type: Boolean, default: true },
      // Vehicles only: also tell the driver currently on duty with this car.
      notifyOnDutyDriver: { type: Boolean, default: true },
    },

    status: { type: String, enum: ['active', 'archived'], default: 'active', index: true },
  },
  { timestamps: true },
);

securityAssetSchema.index({ ownerId: 1, type: 1, status: 1 });
// One self asset per owner, created on first visit.
securityAssetSchema.index(
  { ownerId: 1 },
  { unique: true, partialFilterExpression: { type: 'self' }, name: 'one_self_per_owner' },
);

export const SecurityAsset = mongoose.model('SecurityAsset', securityAssetSchema, 'security_assets');
