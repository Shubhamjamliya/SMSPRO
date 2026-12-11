import mongoose from 'mongoose';

/**
 * A part or extra work that can be added after an inspection (RO membrane, gas refill…).
 * Listed once per service by the office, with what the customer pays and what the contractor gets.
 */
const amcAddonSchema = new mongoose.Schema(
  {
    subcategoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'AmcSubcategory', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    price: { type: Number, required: true, min: 0 },
    /** Never sent to customers. */
    contractorPrice: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
    isDeleted: { type: Boolean, default: false },
  },
  { collection: 'amc_addons', timestamps: true },
);

export const AmcAddon = mongoose.models.AmcAddon || mongoose.model('AmcAddon', amcAddonSchema, 'amc_addons');

/** An add-on as it was picked, with its prices frozen at that moment. */
export const pickedAddonSchema = new mongoose.Schema(
  {
    addonId: { type: mongoose.Schema.Types.ObjectId, required: true },
    serviceName: { type: String, default: '' },
    name: { type: String, required: true },
    qty: { type: Number, required: true, min: 1 },
    price: { type: Number, required: true, min: 0 },
    contractorPrice: { type: Number, default: 0, min: 0 },
  },
  { _id: false },
);
