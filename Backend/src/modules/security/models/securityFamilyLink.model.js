import mongoose from 'mongoose';

/**
 * Family head <-> family member. The head scans the member's personal QR, adds a
 * name, relation and a private note, and the member must accept in their own
 * app before any location is shared.
 *
 * Separate from SecurityDriverLink on purpose: no duty sessions, passes or
 * vehicles - just "this person agreed to share their location with that one".
 */
export const GROUPS = ['family', 'school', 'office'];

// The "relation" is the role of the added person inside their group.
export const RELATIONS_BY_GROUP = {
  family: ['spouse', 'son', 'daughter', 'father', 'mother', 'brother', 'sister', 'grandparent', 'relative', 'friend', 'other'],
  school: ['student', 'teacher'],
  office: ['employee', 'manager', 'colleague', 'boss', 'other'],
};
export const FAMILY_RELATIONS = [...new Set(Object.values(RELATIONS_BY_GROUP).flat())];

const securityFamilyLinkSchema = new mongoose.Schema(
  {
    headId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', required: true, index: true },
    memberUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', required: true, index: true },
    group: { type: String, enum: GROUPS, default: 'family', index: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    relation: { type: String, enum: FAMILY_RELATIONS, default: 'other' },
    privateNote: { type: String, default: '', maxlength: 300 }, // visible to the head only
    photoUrl: { type: String, default: '' },
    status: {
      type: String,
      enum: ['invited', 'active', 'revoked', 'declined', 'left'],
      default: 'invited',
      index: true,
    },
    consent: {
      version: { type: Number, default: null },
      acceptedAt: { type: Date, default: null },
    },
    // The member can pause sharing without leaving the family.
    sharing: { type: Boolean, default: true },
    lastLocation: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
      accuracyM: { type: Number, default: null },
      heading: { type: Number, default: null },
      speed: { type: Number, default: null },
      at: { type: Date, default: null },
    },
    endedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

securityFamilyLinkSchema.index(
  { headId: 1, memberUserId: 1, group: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ['invited', 'active'] } },
    name: 'one_open_link_per_pair_and_group',
  },
);

export const SecurityFamilyLink = mongoose.model(
  'SecurityFamilyLink',
  securityFamilyLinkSchema,
  'security_family_links',
);
