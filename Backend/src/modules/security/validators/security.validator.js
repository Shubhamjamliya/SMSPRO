import mongoose from 'mongoose';
import { z } from 'zod';
import { ValidationError } from '../../../core/auth/errors.js';
import { STICKER_LAYOUTS } from '../services/sticker.service.js';
import { GROUPS, RELATIONS_BY_GROUP, FAMILY_RELATIONS } from '../models/securityFamilyLink.model.js';

const firstIssue = (result) => {
  const issue = result.error.errors[0];
  const where = issue.path.length && typeof issue.path[0] === 'string' ? `${issue.path.join('.')}: ` : '';
  return `${where}${issue.message}`;
};

const parse = (schema, data) => {
  const result = schema.safeParse(data ?? {});
  if (!result.success) throw new ValidationError(firstIssue(result));
  return result.data;
};

export const validateObjectId = (value, label = 'id') => {
  if (!mongoose.Types.ObjectId.isValid(String(value || ''))) throw new ValidationError(`Invalid ${label}`);
  return String(value);
};

/** Only https (or our own relative upload paths) — photo URLs end up in <img> tags. */
const photoUrl = z
  .string()
  .trim()
  .max(1000)
  .refine(
    (v) =>
      v === '' ||
      /^https:\/\//i.test(v) ||
      /^http:\/\/localhost[:/]/i.test(v) ||
      // Local storage mode returns our own relative path.
      /^\/(api\/v1\/)?uploads\/[A-Za-z0-9._-]+$/.test(v),
    'That photo link is not valid',
  )
  .optional();

// Free text is stored and shown back as text only; this strips control chars and angle brackets.
const cleanText = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v.replace(/[\u0000-\u001F\u007F<>]/g, ''));

const label = cleanText(40).pipe(z.string().min(1, 'Give it a name people will see when they scan'));

const alertPrefs = z
  .object({
    push: z.boolean().optional(),
    sms: z.boolean().optional(),
    whatsapp: z.boolean().optional(),
    notifyOnDutyDriver: z.boolean().optional(),
  })
  .optional();

const vehicle = z.object({
  kind: z.enum(['car', 'bike', 'scooter', 'other']).default('car'),
  plateNo: z
    .string()
    .trim()
    .toUpperCase()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .pipe(z.string().regex(/^[A-Z0-9]{4,12}$/, 'Enter a valid number plate'))
    .optional()
    .or(z.literal('')),
  make: cleanText(40).optional(),
  model: cleanText(40).optional(),
  color: cleanText(24).optional(),
});

const person = z.object({
  firstName: cleanText(40).pipe(z.string().min(1, 'First name is required')),
  relation: cleanText(30).optional(),
  notes: cleanText(200).optional(),
});

const item = z.object({
  category: z.enum(['pet', 'bag', 'keys', 'wallet', 'gadget', 'other']).default('other'),
  description: cleanText(120).optional(),
});

const mobile = z
  .string()
  .trim()
  .transform((v) => v.replace(/\D/g, '').slice(-10))
  .pipe(z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number'));
const personName = (msg) => cleanText(60).pipe(z.string().min(2, msg));
const address = cleanText(300).pipe(z.string().min(5, 'Enter the address'));
// Owner Recovery Login for the anti-theft radar (no OTP).
const email = z.string().trim().toLowerCase().max(120).email('Enter a valid email');
const password = z
  .string()
  .min(8, 'The password needs at least 8 characters')
  .max(72, 'The password can be at most 72 characters')
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), 'Use letters and at least one number in the password');

/** What the person who scans sees. Each kind of QR asks for what it will show. */
const contact = z.object({
  name: cleanText(60).optional(),
  phone: mobile.optional().or(z.literal('')),
  address: cleanText(300).optional(),
  fatherName: cleanText(60).optional(),
  motherName: cleanText(60).optional(),
});
const itemContact = contact.extend({ name: personName("Enter the owner's name"), phone: mobile, address });
const vehicleContact = contact.extend({ name: personName("Enter the owner's name"), phone: mobile });
const personContact = contact
  .extend({ phone: mobile, address })
  .refine((c) => (c.fatherName || '').length >= 2 || (c.motherName || '').length >= 2, {
    message: "Enter the father's or mother's name",
    path: ['fatherName'],
  });

/** The 12-character code of the printed QR being linked, as scanned or typed. */
const qrCode = z
  .string({ required_error: 'Scan the QR first' })
  .trim()
  .transform((v) => {
    // A scanned QR is the whole link (…/scan/CODE, or …/s/CODE on older stickers); a typed one is just the code.
    const m = v.match(/\/(?:scan|s)\/([0-9A-Za-z-]+)\/?(?:[?#].*)?$/);
    return (m ? m[1] : v).toUpperCase().replace(/[^0-9A-Z]/g, '');
  })
  .pipe(z.string().length(12, 'That QR code is not valid'));

const createAssetSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('vehicle'),
    code: qrCode,
    label,
    photoUrl,
    alertPrefs,
    vehicle: vehicle.extend({
      plateNo: z
        .string()
        .trim()
        .toUpperCase()
        .transform((v) => v.replace(/[\s-]/g, ''))
        .pipe(z.string().regex(/^[A-Z0-9]{4,12}$/, 'Enter a valid vehicle number')),
    }),
    contact: vehicleContact,
  }),
  z.object({
    type: z.literal('person'),
    code: qrCode,
    label,
    photoUrl,
    alertPrefs,
    person,
    contact: personContact,
    guardianConsent: z.literal(true, { errorMap: () => ({ message: 'Please confirm you are the parent or guardian' }) }),
  }),
  z.object({ type: z.literal('item'), code: qrCode, label, photoUrl, alertPrefs, item, contact: itemContact }),
]);

export const validateCreateAsset = (body) => parse(createAssetSchema, body);

export const validateClaimCode = (value) => parse(z.object({ code: qrCode }), { code: value }).code;

/** Personal QR request from the app (the phone is the account's own). */
export const validateSelfRequest = (body) =>
  parse(
    z.object({
      name: personName('Enter your full name'),
      address,
      // Required in the app's form; optional here so older app builds can still send a request.
      trustedPhone: mobile.optional(),
      // Recovery login: both or neither (older app builds send neither).
      email: email.optional(),
      password: password.optional(),
      code: qrCode.optional(),
    }).refine((b) => Boolean(b.email) === Boolean(b.password), {
      message: 'Enter both the email and the password',
      path: ['password'],
    }),
    body,
  );

/** Personal QR request from the public scan page. */
export const validateScanOtp = (body) => parse(z.object({ phone: mobile }), body);
export const validateScanRegister = (body) =>
  parse(
    z
      .object({
        name: personName('Enter your full name'),
        phone: mobile,
        address,
        // Someone they trust: an SOS also goes to this number.
        trustedPhone: mobile,
        email,
        password,
        // Where the address pin was dropped on the map; optional when the map could not load.
        lat: z.coerce.number().min(-90).max(90).optional().nullable(),
        lng: z.coerce.number().min(-180).max(180).optional().nullable(),
        otp: z.string().trim().regex(/^\d{4,6}$/, 'Enter the OTP').optional(),
        firebaseToken: z.string().max(4000).optional(),
      })
      .refine((b) => b.trustedPhone !== b.phone, {
        message: 'The trusted person needs a different number from yours',
        path: ['trustedPhone'],
      }),
    body,
  );

export const validateRecoveryCredential = (body) => parse(z.object({ email, password }), body);

export const validateOwnerLogin = (body) =>
  parse(
    z.object({
      email: z.string().trim().toLowerCase().max(120).email('Enter your email'),
      password: z.string().min(1, 'Enter your password').max(72),
    }),
    body,
  );

export const validateLostMode = (body) => parse(z.object({ on: z.boolean() }), body);

export const validateTelemetry = (body) =>
  parse(
    z.object({
      deviceId: z.string().trim().min(8).max(80),
      platform: z.enum(['android', 'ios', 'web', 'unknown']).default('unknown'),
      model: z.string().trim().max(80).optional(),
      battery: z.coerce.number().min(0).max(100).optional().nullable(),
      charging: z.boolean().optional().nullable(),
      network: z.string().trim().max(20).optional(),
      lat: z.coerce.number().min(-90).max(90).optional().nullable(),
      lng: z.coerce.number().min(-180).max(180).optional().nullable(),
      accuracy: z.coerce.number().min(0).max(100000).optional().nullable(),
      source: z.enum(['gps', 'network', 'unknown']).optional(),
      at: z.coerce.date().optional(),
    }),
    body,
  );

export const validateScanLocation = (body) =>
  parse(
    z.discriminatedUnion('status', [
      z.object({
        status: z.literal('shared'),
        lat: z.coerce.number().min(-90).max(90),
        lng: z.coerce.number().min(-180).max(180),
        accuracy: z.coerce.number().min(0).max(100000).optional().nullable(),
      }),
      z.object({ status: z.enum(['denied', 'unavailable']) }),
    ]),
    body,
  );

const medical = z.object({
  bloodGroup: z.enum(['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']).optional(),
  allergies: cleanText(200).optional(),
  conditions: cleanText(200).optional(),
  medications: cleanText(200).optional(),
});

export const validateLost = (body) =>
  parse(z.object({ on: z.boolean(), message: cleanText(200).optional(), reward: cleanText(80).optional() }), body);

export const validateUpdateAsset = (body) =>
  parse(
    z.object({
      medical: medical.partial().optional(),
      label: label.optional(),
      photoUrl,
      alertPrefs,
      vehicle: vehicle.partial().optional(),
      person: person.partial().optional(),
      item: item.partial().optional(),
      contact: contact.partial().optional(),
      // Personal QR only: the trusted person an SOS also goes to.
      trustedPhone: mobile.optional(),
      // The address pin; null clears it.
      location: z
        .object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180) })
        .nullable()
        .optional(),
    }),
    body,
  );

export const validateTagStatus = (body) => parse(z.object({ status: z.enum(['active', 'paused']) }), body).status;

export const validateStickerLayout = (value) => (STICKER_LAYOUTS.includes(value) ? value : 'vehicle');

export const validateAlertStatus = (body) =>
  parse(z.object({ status: z.enum(['seen', 'resolved', 'spam', 'new']) }), body).status;

const objectId = z.string().refine((v) => mongoose.Types.ObjectId.isValid(v), 'Invalid id');

export const validateInviteDriver = (body) =>
  parse(
    z.object({
      driverName: cleanText(60).pipe(z.string().min(2, "Enter the driver's name")),
      photoUrl,
      vehicleAssetIds: z.array(objectId).max(20).default([]),
    }),
    body,
  );

export const validateDriverCode = (body) => parse(z.object({ code: z.string().trim().min(4).max(40) }), body);

export const validateDriverRequest = (body) =>
  parse(z.object({ code: z.string().trim().min(4).max(40), vehicleAssetIds: z.array(objectId).max(20).default([]) }), body);

export const validateUpdateDriver = (body) =>
  parse(
    z.object({
      driverName: cleanText(60).pipe(z.string().min(2)).optional(),
      photoUrl,
      vehicleAssetIds: z.array(objectId).max(20).optional(),
      status: z.enum(['active', 'suspended']).optional(),
    }),
    body,
  );

export const validateInviteCode = (body) =>
  parse(z.object({ code: z.string().trim().min(4).max(20), consentVersion: z.coerce.number().int().optional() }), body);

export const validateAccept = (body) => parse(z.object({ consentVersion: z.coerce.number().int() }), body);

export const validateStartDuty = (body) =>
  parse(z.object({ linkId: objectId, vehicleAssetId: objectId.optional().nullable() }), body);

const point = z.object({
  lat: z.coerce.number(),
  lng: z.coerce.number(),
  accuracy: z.coerce.number().nullable().optional(),
  speed: z.coerce.number().nullable().optional(),
  heading: z.coerce.number().nullable().optional(),
  at: z.union([z.string(), z.number()]).optional(),
});

export const validateLocationBatch = (body) =>
  parse(z.object({ points: z.array(point).min(1).max(500) }), body).points;

/** A photo from the scan page, as a data URL (compressed on the phone first). */
const scanPhoto = z.string().max(2_100_000, 'The photo is too large').optional();
const optLat = z.coerce.number().min(-90).max(90).optional().nullable();
const optLng = z.coerce.number().min(-180).max(180).optional().nullable();
const optAccuracy = z.coerce.number().min(0).max(100000).optional().nullable();

export const validateEmergency = (body) =>
  parse(
    z.object({
      lat: optLat,
      lng: optLng,
      accuracy: optAccuracy,
      note: cleanText(200).optional(),
      photo: scanPhoto,
      scanId: objectId.optional(),
      website: z.string().max(200).optional(),
    }),
    body,
  );

export const validateTrailPoint = (body) =>
  parse(z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180), accuracy: optAccuracy }), body);

// `target` picks who an ID-card QR rings: the school / office, or the parent.
export const validateCallRequest = (body) =>
  parse(z.object({ phone: mobile, scanId: objectId.optional(), target: z.enum(['owner', 'school', 'parent']).default('owner') }), body);

export const validatePublicAlert = (body) =>
  parse(
    z.object({
      reasonKey: z.string().trim().min(1).max(40),
      note: cleanText(280).optional(),
      photo: scanPhoto,
      lat: optLat,
      lng: optLng,
      accuracy: optAccuracy,
      idemKey: z.string().trim().regex(/^[A-Za-z0-9_-]{8,64}$/).optional(),
      website: z.string().max(200).optional(), // honeypot
    }),
    body,
  );

// ---------- Admin ----------

const reasonBody = z.object({
  key: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{2,40}$/, 'Key: lower-case letters, numbers and _ only'),
  label: cleanText(80).pipe(z.string().min(2)),
  hint: cleanText(120).optional(),
  emoji: z.string().max(8).optional(),
  assetTypes: z.array(z.enum(['self', 'vehicle', 'person', 'item'])).min(1, 'Pick at least one type'),
  severity: z.enum(['low', 'high', 'critical']),
  noteRequired: z.boolean().optional(),
  active: z.boolean().optional(),
  order: z.coerce.number().int().min(0).max(999).optional(),
});

export const validateCreateReason = (body) => parse(reasonBody, body);
export const validateUpdateReason = (body) => parse(reasonBody.partial(), body);

export const validateAdminTagStatus = (body) =>
  parse(z.object({ status: z.enum(['active', 'paused', 'revoked']) }), body).status;

export const validateBatch = (body) =>
  parse(
    z.object({
      count: z.coerce.number().int().min(1, 'At least 1 QR').max(500, 'Up to 500 QRs at a time'),
      note: cleanText(120).optional(),
    }),
    body,
  );

export const validateBatchFormat = (value) => (value === 'zip' ? 'zip' : 'pdf');

// ---------- Schools & offices ----------

/** A school or reception number: mobile or landline with STD code. */
const orgPhone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[^\d]/g, '').replace(/^(91|0)(?=\d{10}$)/, ''))
  .pipe(z.string().regex(/^\d{10,11}$/, 'Enter a valid phone number'));

const orgStaff = z.object({
  phone: mobile,
  name: cleanText(60).optional(),
  role: z.enum(['manager', 'gate', 'driver']).default('manager'),
});

const orgBody = z.object({
  type: z.enum(['school', 'office']),
  name: cleanText(120).pipe(z.string().min(2, 'Enter the name')),
  address: cleanText(300).optional(),
  phone: orgPhone.optional().or(z.literal('')),
  logoUrl: photoUrl,
  staff: z.array(orgStaff).max(50).optional(),
});

export const validateCreateOrg = (body) => parse(orgBody, body);
export const validateUpdateOrg = (body) =>
  parse(orgBody.omit({ type: true }).partial().extend({ status: z.enum(['active', 'inactive']).optional() }), body);

const orgPerson = z.object({
  name: cleanText(60).pipe(z.string().min(2, 'Enter the name')),
  phone: mobile,
  relation: cleanText(30).optional(),
});

const memberSchema = z.object({
  kind: z.enum(['student', 'teacher', 'employee']),
  name: cleanText(80).pipe(z.string().min(2, 'Name is required')),
  idNo: cleanText(30).optional(),
  group: cleanText(40).optional(),
  subGroup: cleanText(40).optional(),
  phone: mobile.optional().or(z.literal('')),
  photoUrl,
  address: cleanText(300).optional(),
  bloodGroup: z
    .string()
    .trim()
    .toUpperCase()
    // Sheets say "B+", "B +ve" or "B Positive".
    .transform((v) => v.replace(/\s+/g, '').replace(/(POSITIVE|POS|\+VE)$/, '+').replace(/(NEGATIVE|NEG|-VE)$/, '-'))
    .pipe(z.enum(['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'], { errorMap: () => ({ message: 'Blood group is not valid' }) }))
    .optional(),
  medicalNotes: cleanText(200).optional(),
  guardians: z.array(orgPerson).max(4).optional(),
  pickupPersons: z.array(orgPerson).max(6).optional(),
});

/** Students need a parent to reach; staff need at least their own number or an emergency contact. */
const memberRules = (m, ctx) => {
  if (m.kind === 'student' && !m.guardians?.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['guardians'], message: "Add the parent's name and mobile number" });
  }
};

export const validateMember = (body) => parse(memberSchema.superRefine(memberRules), body);
export const validateMemberUpdate = (body) =>
  parse(memberSchema.omit({ kind: true }).partial().extend({ status: z.enum(['active', 'inactive']).optional() }), body);

/** One row of a bulk upload. Returns instead of throwing so every bad row can be listed. */
export const parseMemberRow = (row) => {
  const result = memberSchema.superRefine(memberRules).safeParse(row ?? {});
  return result.success ? { ok: true, data: result.data } : { ok: false, error: firstIssue(result) };
};

export const validateImport = (body) =>
  parse(z.object({ rows: z.array(z.record(z.any())).min(1, 'The file has no rows').max(2000, 'Up to 2000 rows at a time — split the file') }), body).rows;

export const validateIssueQrs = (body) =>
  parse(
    z.object({
      batchId: objectId.optional(),
      group: cleanText(40).optional(),
      memberIds: z.array(objectId).max(2000).optional(),
    }),
    body,
  );

/** ?group=5&ids=a,b,c on the card download. */
export const validateCardsQuery = (query) =>
  parse(
    z.object({
      group: cleanText(40).optional(),
      memberIds: z.array(objectId).max(1000).optional(),
    }),
    { group: query?.group || undefined, memberIds: query?.ids ? String(query.ids).split(',').filter(Boolean) : undefined },
  );

export const validateRegistrationReview = (body) =>
  parse(z.object({ decision: z.enum(['approve', 'reject']), note: cleanText(200).optional() }), body);

export const validateTagReview = (body) =>
  parse(z.object({ decision: z.enum(['approve', 'reject']), note: cleanText(200).optional() }), body);

export const validateSettings = (body) =>
  parse(
    z.object({
      limits: z
        .object({
          maxAssetsPerUser: z.coerce.number().int().min(1).max(500),
          maxDriversPerOwner: z.coerce.number().int().min(0).max(50),
          maxAlertsPerTagPerHour: z.coerce.number().int().min(1).max(100),
          maxSmsPerOwnerPerDay: z.coerce.number().int().min(0).max(200),
        })
        .partial()
        .optional(),
      channels: z.object({ sms: z.boolean(), whatsapp: z.boolean() }).partial().optional(),
      publicPage: z.object({ brandName: cleanText(60), supportText: cleanText(200) }).partial().optional(),
      masking: z.object({ enabled: z.boolean() }).partial().optional(),
    }),
    body,
  );

export const validateGroup = (value) =>
  parse(z.object({ group: z.enum(GROUPS).default('family') }), { group: value || undefined }).group;

export const validateFamilyRequest = (body) => {
  const data = parse(
    z.object({
      code: z.string().trim().min(4).max(40),
      group: z.enum(GROUPS).default('family'),
      name: cleanText(60).pipe(z.string().min(2, 'Enter their name')),
      relation: z.enum(FAMILY_RELATIONS),
      privateNote: cleanText(300).optional().default(''),
    }),
    body,
  );
  if (!RELATIONS_BY_GROUP[data.group].includes(data.relation)) throw new ValidationError('Choose a valid role');
  return data;
};

export const validateFamilyUpdate = (body) =>
  parse(
    z.object({
      name: cleanText(60).pipe(z.string().min(2)).optional(),
      relation: z.enum(FAMILY_RELATIONS).optional(),
      privateNote: cleanText(300).optional(),
    }),
    body,
  );

export const validateSharing = (body) => parse(z.object({ on: z.boolean() }), body).on;

// ---------- SOS ----------

export const validateSosTrigger = (body) =>
  parse(
    z.object({
      lat: z.coerce.number().min(-90).max(90).optional().nullable(),
      lng: z.coerce.number().min(-180).max(180).optional().nullable(),
      accuracy: z.coerce.number().min(0).optional().nullable(),
      trigger: z.enum(['volume_keys', 'button']).default('button'),
    }),
    body,
  );

export const validateSosLocations = (body) =>
  parse(z.object({ sosId: objectId, points: z.array(point).min(1).max(500) }), body);

export const validateSosId = (body) => parse(z.object({ sosId: objectId }), body).sosId;
