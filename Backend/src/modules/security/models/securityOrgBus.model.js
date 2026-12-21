import mongoose from 'mongoose';

/**
 * A school bus. The driver (an org staff member with role 'driver', matched by
 * phone) starts a trip in the app; parents of students on this bus watch it live.
 */
const securityOrgBusSchema = new mongoose.Schema(
  {
    orgId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityOrg', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 60 }, // "Route 4 — Vijay Nagar"
    plateNo: { type: String, trim: true, uppercase: true, default: '' },
    driverName: { type: String, trim: true, default: '' },
    driverPhone: { type: String, trim: true, default: '', index: true },
    trip: {
      active: { type: Boolean, default: false },
      startedAt: { type: Date, default: null },
      endedAt: { type: Date, default: null },
      last: { lat: Number, lng: Number, speed: Number, heading: Number, at: Date },
      trail: { type: [{ lat: Number, lng: Number, at: Date, _id: false }], default: [] },
    },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  },
  { timestamps: true },
);

export const SecurityOrgBus = mongoose.model('SecurityOrgBus', securityOrgBusSchema, 'security_org_buses');
