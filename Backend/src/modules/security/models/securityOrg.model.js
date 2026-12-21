import mongoose from 'mongoose';

/**
 * A school or an office using QR Security for its people.
 *
 * Created by a platform admin. Its staff are ordinary customer accounts, matched
 * by phone, so there is no separate login: a staff member opens QR Security and
 * finds the organisation there.
 *
 *  - manager: everything (members, ID cards, buses, visitors, reports)
 *  - gate:    the gate scanner (attendance, pickup) and visitor passes
 *  - driver:  only the school bus they are assigned to
 */
export const ORG_TYPES = ['school', 'office'];
export const ORG_ROLES = ['manager', 'gate', 'driver'];

const staffSchema = new mongoose.Schema(
  {
    phone: { type: String, required: true }, // last 10 digits
    name: { type: String, trim: true, default: '' },
    role: { type: String, enum: ORG_ROLES, default: 'manager' },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', default: null }, // filled on first visit
  },
  { _id: true },
);

const securityOrgSchema = new mongoose.Schema(
  {
    orgNo: { type: String, required: true, unique: true },
    type: { type: String, enum: ORG_TYPES, required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    address: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' }, // the school / reception number for the Call button
    logoUrl: { type: String, default: '' },
    staff: { type: [staffSchema], default: [] },
    status: { type: String, enum: ['active', 'inactive'], default: 'active', index: true },
  },
  { timestamps: true },
);

securityOrgSchema.index({ 'staff.phone': 1 });
securityOrgSchema.index({ 'staff.userId': 1 });

export const SecurityOrg = mongoose.model('SecurityOrg', securityOrgSchema, 'security_orgs');
