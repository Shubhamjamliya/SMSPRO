import mongoose from 'mongoose';

/**
 * A student (school) or an employee (office). Most students have no phone, so
 * a member is a record, not an account; their QR is on the ID card.
 *
 * `guardians` are a student's parents, or an employee's emergency contact.
 * A guardian who has an account (same phone) gets attendance, bus and pickup
 * notifications and sees the child under "My children".
 */
const personSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, required: true },
    phone: { type: String, trim: true, required: true }, // last 10 digits
    relation: { type: String, trim: true, default: '' },
  },
  { _id: false },
);

const securityOrgMemberSchema = new mongoose.Schema(
  {
    orgId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityOrg', required: true, index: true },
    kind: { type: String, enum: ['student', 'teacher', 'employee'], required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    idNo: { type: String, trim: true, default: '' }, // roll no. / employee ID
    group: { type: String, trim: true, default: '' }, // class / department
    subGroup: { type: String, trim: true, default: '' }, // section / designation
    phone: { type: String, trim: true, default: '' }, // their own (teachers, employees)
    photoUrl: { type: String, default: '' },
    address: { type: String, trim: true, default: '' },
    bloodGroup: { type: String, trim: true, default: '' },
    medicalNotes: { type: String, trim: true, default: '' }, // allergies, conditions — emergency only
    guardians: { type: [personSchema], default: [] },
    // Who may collect this student from school (checked at the gate).
    pickupPersons: { type: [personSchema], default: [] },
    busId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityOrgBus', default: null, index: true },
    tagId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityTag', default: null },
    status: { type: String, enum: ['active', 'inactive'], default: 'active', index: true },
  },
  { timestamps: true },
);

securityOrgMemberSchema.index({ orgId: 1, status: 1, group: 1, name: 1 });
securityOrgMemberSchema.index({ 'guardians.phone': 1 });
securityOrgMemberSchema.index({ orgId: 1, idNo: 1 });

export const SecurityOrgMember = mongoose.model('SecurityOrgMember', securityOrgMemberSchema, 'security_org_members');
