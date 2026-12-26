import mongoose from 'mongoose';
import { actionPerformerSchema } from '../../../core/models/actionPerformer.schema.js';

/**
 * ConstructionSettings — one document, admin-managed.
 *
 * This is what converts most of the BRD's open questions from build-blockers into
 * settings SMS Pro Venture controls. Every default below matches the recommendation
 * in the Decision Register, so shipping unchanged means shipping our advice; each
 * one can be overruled without a release.
 *
 *   Q13 who confirms a stage is done     → stages.stageApprovalMode + escalation
 *   Q16 what documents to store          → documentTypes
 *   commission                           → commission.*
 *
 * Only settings something actually reads live here. The old stage-plan guardrails,
 * site-visit charge, variation orders, cancellation terms and tiered commission were
 * removed with the enquiry pipeline — nothing enforced them.
 */

const UNITS = ['sqft', 'sqm', 'rft', 'rmt', 'cuft', 'cum', 'nos', 'lumpsum', 'day'];

const constructionSettingsSchema = new mongoose.Schema(
  {
    /** Guards the singleton — only one document may ever exist. */
    key: { type: String, default: 'construction', unique: true, immutable: true },

    // ---------- Stages and approval (BRD C17, W12, W16 · Q13) ----------
    stages: {
      /**
       * Q13 — the single most important fairness setting in the module.
       * customer_only lets a difficult customer withhold a contractor's payment
       * indefinitely, which is how a contractor network dies. The default lets the
       * customer approve first and escalates to a supervisor if they go quiet.
       */
      stageApprovalMode: {
        type: String,
        enum: ['customer_only', 'customer_or_supervisor', 'supervisor_required'],
        default: 'customer_or_supervisor',
      },
      /** Remind the customer once after this many days without an answer. 0 = never. */
      approvalReminderDays: { type: Number, default: 2, min: 0, max: 90 },
      approvalEscalationDays: { type: Number, default: 7, min: 1, max: 90 },
      /** 0 = never auto-approve. A last-resort backstop, off by default. */
      autoApproveAfterDays: { type: Number, default: 0, min: 0, max: 365 },
      /** BRD C18 — alert both sides once a stage passes its target date. */
      delayAlertAfterDays: { type: Number, default: 1, min: 0, max: 90 },
    },

    // ---------- Site visit dispatch (BRD W6, W7) ----------
    notifications: {
      /** A Monday summary to every customer with work under way. */
      weeklyDigestEnabled: { type: Boolean, default: true },
    },

    /** The contractor's daily photos and note from site. Off until a kind of project is listed. */
    dailyUpdates: {
      segments: { type: [{ type: String, enum: ['residential', 'commercial', 'budget_service'] }], default: [] },
      minPhotos: { type: Number, default: 1, min: 0, max: 10 },
      /** Must the office check each update before the customer sees it? */
      officeChecksFirst: { type: Boolean, default: false },
      remind: { type: Boolean, default: true },
      /** Hour of the day in India, 24-hour clock. */
      reminderHour: { type: Number, default: 18, min: 6, max: 22 },
      /** Weekdays with no reminder. 0 = Sunday. */
      offDays: { type: [Number], default: [0] },
      problemReasons: {
        type: [String],
        default: ['Rain', 'Material is late', 'Not enough workers', 'Waiting for a decision', 'Machine broke down'],
      },
    },

    /** Video calls between the customer and the contractor of a running project. Off until a kind of project is listed. */
    videoCalls: {
      segments: { type: [{ type: String, enum: ['residential', 'commercial', 'budget_service'] }], default: [] },
      /** Calls can be started from `fromHour` until `toHour`, India time, 24-hour clock. */
      fromHour: { type: Number, default: 9, min: 0, max: 23 },
      toHour: { type: Number, default: 19, min: 1, max: 24 },
      maxMinutes: { type: Number, default: 30, min: 5, max: 90 },
    },

    /** The tap-to-pick choices on the contractor's site visit report. Contractors may still type their own. */
    siteReport: {
      siteConditionOptions: {
        type: [String],
        default: ['Levelled', 'Sloping', 'Existing structure', 'Rocky soil', 'Waterlogged', 'Trees to clear'],
      },
      /** Days. Shown as "1 week", "1 month"... */
      durationOptions: { type: [Number], default: [7, 14, 30, 60, 90, 180] },
    },

    /** How long each step may wait before it is flagged overdue. */
    slas: {
      visitWithinHours: { type: Number, default: 48, min: 1, max: 720 },
      quoteWithinHours: { type: Number, default: 48, min: 1, max: 720 },
      payoutWithinHours: { type: Number, default: 24, min: 1, max: 720 },
    },

    matching: {
      /** How many nearby contractors a paid site visit request is offered to at once. */
      shortlistSize: { type: Number, default: 5, min: 1, max: 20 },
      /** BRD W7 — a fast decline beats a slow non-answer; offer to the next batch after this. */
      leadResponseHours: { type: Number, default: 24, min: 1, max: 336 },
      /** A request goes to approved contractors whose base location is within this many km of the customer's pin. */
      dispatchRadiusKm: { type: Number, default: 10, min: 1, max: 500 },
      /** How many batches are offered automatically before the request goes to the office. 1 = one batch only. */
      maxDispatchWaves: { type: Number, default: 3, min: 1, max: 10 },
      /** The last batch searches this many times the radius above (a contractor's own travel limit still applies). */
      lastWaveRadiusMultiplier: { type: Number, default: 1.5, min: 1, max: 5 },
      /** Hours the office has to place a request nobody accepted before it is flagged overdue. */
      assignSlaHours: { type: Number, default: 4, min: 1, max: 168 },
    },

    // ---------- AMC quotation defaults ----------
    amc: {
      /**
       * An AMC booking is offered to EVERY approved contractor within the dispatch radius at once. If nobody
       * accepts within this many hours (or all of them decline), it goes to the office to assign by hand —
       * there is no automatic "next batch" for AMC.
       */
      dispatchWaitHours: { type: Number, default: 6, min: 1, max: 168 },
      /**
       * Instant booking: a technician reaches within this many hours, so bookable slots start after
       * it. `instantCharge` is paid on top by the customer; `instantContractorShare` of it goes to
       * the contractor and the rest stays with the platform.
       */
      instantWindowHours: { type: Number, default: 4, min: 0, max: 12 },
      instantCharge: { type: Number, default: 0, min: 0 },
      instantContractorShare: { type: Number, default: 0, min: 0 },
      /** Length of one bookable slot. */
      slotMinutes: { type: Number, default: 60, min: 15, max: 240 },
      /** Slots are offered between these times of day ('HH:MM', Indian time). */
      slotOpenTime: { type: String, default: '09:00' },
      slotCloseTime: { type: String, default: '20:00' },
      /** May an AMC customer pay in cash (to the contractor, confirmed by OTP)? Switch off to allow online payment only. */
      cashEnabled: { type: Boolean, default: true },
      /**
       * What the contractor is paid (all frozen onto each contract when it starts):
       * tax and the office's share come off the contract total first; of the advance the customer pays,
       * `advanceSharePercent` goes to the contractor at once; the rest of what is left is split over the
       * visits and paid after each one ('per_visit') or only after the last ('after_all').
       */
      taxPercent: { type: Number, default: 0, min: 0, max: 50 },
      /** Every GST rate and the day it started, so the finance report taxes old sales at their own rate. */
      gstHistory: { type: [{ percent: Number, from: Date, _id: false }], default: [] },
      adminCommissionPercent: { type: Number, default: 10, min: 0, max: 60 },
      advanceSharePercent: { type: Number, default: 0, min: 0, max: 100 },
      payoutMode: { type: String, enum: ['per_visit', 'after_all'], default: 'per_visit' },
      /** The share of a new AMC quotation the customer pays up front; the office can change it per quotation. */
      defaultAdvancePercent: { type: Number, default: 50, min: 0, max: 100 },
      /** How long an approved quotation stays open for the customer to accept. */
      quoteValidDays: { type: Number, default: 7, min: 1, max: 90 },
      /** The contract terms prefilled on every quotation. Empty = the built-in text. */
      defaultTerms: { type: String, default: '', trim: true, maxlength: 3000 },
      /**
       * The wording on the customer's AMC screens: banner, trust badges, the
       * "how it works" steps and the footer note. Stored sparsely — anything the
       * office has not set falls back to the built-in copy (see amcContent.service.js),
       * so improving a default reaches platforms that never customised it.
       */
      content: {
        type: new mongoose.Schema(
          {
            homeSubtitle: { type: String, trim: true, maxlength: 160 },
            bannerImage: { type: String, trim: true, maxlength: 1000 },
            bannerLink: { type: String, trim: true, maxlength: 300 },
            bannerEyebrow: { type: String, trim: true, maxlength: 40 },
            bannerTitle: { type: String, trim: true, maxlength: 160 },
            bannerSubtitle: { type: String, trim: true, maxlength: 300 },
            badges: { type: [String], default: undefined },
            stepsTitle: { type: String, trim: true, maxlength: 80 },
            steps: {
              type: [new mongoose.Schema(
                {
                  icon: { type: String, trim: true, maxlength: 40, default: 'wrench' },
                  title: { type: String, trim: true, maxlength: 80 },
                  text: { type: String, trim: true, maxlength: 240 },
                },
                { _id: false },
              )],
              default: undefined,
            },
            serviceFooterNote: { type: String, trim: true, maxlength: 400 },
          },
          { _id: false },
        ),
        default: undefined,
      },
    },

    // ---------- Commission (BRD §13 · the platform's revenue model) ----------
    commission: {
      model: {
        type: String,
        enum: ['percentage', 'fixed', 'none'],
        default: 'percentage',
      },
      value: { type: Number, default: 5, min: 0 },
      /**
       * Commission taken from the contractor, per kind of project. `model`/`value` above is
       * the default for any project type without its own rule here.
       */
      rules: {
        type: [{
          segment: { type: String, enum: ['residential', 'commercial', 'budget_service', 'amc'], required: true },
          model: { type: String, enum: ['percentage', 'fixed', 'none'], default: 'percentage' },
          value: { type: Number, default: 0, min: 0 },
          _id: false,
        }],
        default: [],
      },
      chargedAt: {
        type: String,
        enum: ['on_acceptance', 'per_stage', 'on_completion'],
        default: 'per_stage',
      },
      chargedTo: {
        type: String,
        enum: ['contractor', 'customer', 'split'],
        default: 'contractor',
      },
    },

    // ---------- Money handling (BRD §13 · Q8) ----------
    money: {
      /** BRD §13 step 7 — a final portion held back after handover for defects. */
      retentionPercent: { type: Number, default: 5, min: 0, max: 25 },
      defectLiabilityDays: { type: Number, default: 90, min: 0, max: 1095 },

      /**
       * A separate, CONTRACTOR-side fee — the minimum amount taken from their
       * wallet the moment they accept a site visit request (package flow).
       * A contractor with too little balance is not blocked: the wallet goes
       * negative and it nets out automatically against their next payout.
       */
      siteVisitAcceptanceFeeEnabled: { type: Boolean, default: false },
      siteVisitAcceptanceFee: { type: Number, default: 0, min: 0 },
    },

    // ---------- Quotation (admin-managed defaults for the quotation builder) ----------
    quotation: {
      /** Applied to every itemised quotation; the office may override per quotation within the limits below. */
      gstPercent: { type: Number, default: 18, min: 0, max: 28 },
      /** A buffer on top of the item total for rate drift; 0 = none. */
      contingencyPercent: { type: Number, default: 0, min: 0, max: 25 },
      /** The most the office may knock off a quotation's item total. */
      maxDiscountPercent: { type: Number, default: 10, min: 0, max: 100 },
      /** How long a quotation stays open for the customer when the office does not say otherwise. */
      defaultValidDays: { type: Number, default: 7, min: 1, max: 90 },
      /** Refuse (rather than just flag) a line priced outside its rate-card min/max. */
      enforceRateBands: { type: Boolean, default: false },
      /** "Not included" lines every new quotation starts with. */
      defaultExclusions: {
        type: [String],
        default: [
          'Government approvals, permits and fees',
          'Water and electricity used on site',
          'Anything not listed under the included items or scope of work',
        ],
      },
      defaultTerms: {
        type: String,
        default:
          '1. The price above is for the scope of work described and is fixed unless the scope changes in writing.\n'
          + '2. The advance is due before work starts; the balance is paid in stages as work is completed.\n'
          + '3. Any change to the scope is agreed in writing before it is carried out.\n'
          + '4. The contractor is responsible for materials and labour unless stated otherwise.',
        maxlength: 5000,
      },
      /**
       * The payment stages a quotation starts with, per kind of project. Percentages
       * sum to 100. A stage flagged `isAdvance` is what the customer pays to start work.
       * The office can still edit the stages on an individual quotation.
       */
      stageTemplates: {
        type: [{
          segment: { type: String, enum: ['residential', 'commercial', 'budget_service', 'amc'], required: true },
          stages: {
            type: [{
              name: { type: String, required: true, trim: true, maxlength: 120 },
              percentage: { type: Number, required: true, min: 0, max: 100 },
              description: { type: String, default: '', trim: true, maxlength: 300 },
              isAdvance: { type: Boolean, default: false },
              _id: false,
            }],
            default: [],
          },
          _id: false,
        }],
        default: () => ([
          {
            segment: 'residential',
            stages: [
              { name: 'Advance', percentage: 10, description: 'Booking advance', isAdvance: true },
              { name: 'Foundation & plinth', percentage: 20, description: '', isAdvance: false },
              { name: 'Structure', percentage: 30, description: '', isAdvance: false },
              { name: 'Services & plastering', percentage: 20, description: '', isAdvance: false },
              { name: 'Finishing', percentage: 15, description: '', isAdvance: false },
              { name: 'Handover', percentage: 5, description: '', isAdvance: false },
            ],
          },
          {
            segment: 'commercial',
            stages: [
              { name: 'Advance', percentage: 10, description: 'Mobilisation advance', isAdvance: true },
              { name: 'Foundation & plinth', percentage: 20, description: '', isAdvance: false },
              { name: 'Structure', percentage: 30, description: '', isAdvance: false },
              { name: 'Services & plastering', percentage: 20, description: '', isAdvance: false },
              { name: 'Finishing', percentage: 15, description: '', isAdvance: false },
              { name: 'Handover', percentage: 5, description: '', isAdvance: false },
            ],
          },
          { segment: 'budget_service', stages: [{ name: 'Completion', percentage: 100, description: '', isAdvance: false }] },
          { segment: 'amc', stages: [{ name: 'Completion', percentage: 100, description: '', isAdvance: false }] },
        ]),
      },
    },

    // ---------- Material supply (who buys the material: contractor, company or customer) ----------
    materialSupply: {
      /** Per kind of project. A project type with no rule is contractor-supplied, as every job was before. */
      rules: {
        type: [{
          segment: { type: String, enum: ['residential', 'commercial', 'budget_service'], required: true },
          companyEnabled: { type: Boolean, default: false },
          customerEnabled: { type: Boolean, default: false },
          defaultSupplier: { type: String, enum: ['contractor', 'company', 'customer'], default: 'contractor' },
          _id: false,
        }],
        default: [],
      },
      /** Ask the customer "with or without material" while booking? Only where the customer may supply it. */
      askCustomerAtBooking: { type: Boolean, default: true },
      /** May the contractor suggest who supplies each material in the site report? */
      contractorSuggestions: { type: Boolean, default: true },
      /** Money: who carries the discount on a job with company material. 'shared' = in proportion. */
      discountBearer: { type: String, enum: ['shared', 'company'], default: 'shared' },
      /** Money: does the contractor see what the customer pays for company material? */
      contractorSeesCompanyPrices: { type: Boolean, default: false },
      /** Money: is the contractor's commission also counted on company material? */
      commissionOnCompanyMaterial: { type: Boolean, default: false },
      /** Money: warn when the customer has paid in less than this share of the supplier orders. 0 = never. */
      fundedWarningPercent: { type: Number, default: 100, min: 0, max: 100 },
      /** Money: warn when an order leaves less than this margin. */
      minMarginPercent: { type: Number, default: 0, min: 0, max: 100 },
      /** Added to every material worked out from a recipe, for cutting, breakage and spillage. */
      recipeWastagePercent: { type: Number, default: 5, min: 0, max: 50 },
      /** Must the contractor photograph what arrives? The office may always record a delivery without one. */
      deliveryPhotoRequired: { type: Boolean, default: true },
      deliveryIssueReasons: {
        type: [String],
        default: ['Less than ordered', 'Damaged on arrival', 'Wrong item', 'Poor quality'],
      },
      /** May a shop the office has not added register itself in the supplier app? The office still approves everyone. */
      selfRegistration: { type: Boolean, default: false },
      /** May suppliers keep a price list? The office approves every price before it is used. */
      supplierPriceList: { type: Boolean, default: false },
      /** Changes up to this much from the last price a person approved need nobody. 0 = check everything. */
      supplierPriceAutoPercent: { type: Number, default: 0, min: 0, max: 20 },
      /** Not used after this many days until the supplier confirms it. 0 = never too old. */
      supplierPriceValidDays: { type: Number, default: 7, min: 0, max: 365 },
      /** Ask nearby suppliers for prices as soon as a customer books material? The office always quotes the customer. */
      sendBookingsToSuppliers: { type: Boolean, default: false },
      supplierSearchKm: { type: Number, default: 10, min: 1, max: 500 },
      /** Suppliers asked for each item, per round. */
      suppliersPerRound: { type: Number, default: 5, min: 1, max: 20 },
      supplierRounds: { type: Number, default: 2, min: 1, max: 10 },
      supplierReplyHours: { type: Number, default: 2, min: 1, max: 72 },
      /**
       * Book at the listed price (with GST and delivery) and give it to the first nearby supplier who accepts.
       * Needs `supplierPriceList`. Off = every booking is quoted by the office.
       */
      firstAccept: { type: Boolean, default: false },
      firstAcceptMinutes: { type: Number, default: 15, min: 2, max: 240 },
      /** Bookings above this are quoted by the office. 0 = no limit. */
      firstAcceptMaxTotal: { type: Number, default: 0, min: 0 },
      supplierReplySort: { type: String, enum: ['price', 'distance', 'date'], default: 'price' },
      /** Money: what a customer pays on a booking before the chosen suppliers get their orders. 0 = nothing. */
      bookingAdvancePercent: { type: Number, default: 0, min: 0, max: 100 },
      /** A customer's material order is delivered only against a code the customer reads out. */
      deliveryOtp: { type: Boolean, default: false },
      /** Money: pay suppliers into a wallet for deliveries confirmed that way. */
      supplierWallet: { type: Boolean, default: false },
      /** Money: hours after delivery before wallet money can be taken out. Also the time to complain. */
      walletHoldHours: { type: Number, default: 24, min: 0, max: 720 },
      /** What a supplier must upload to register. */
      supplierDocuments: { type: [String], default: ['GST certificate'] },
      orderTerms: {
        type: String,
        default:
          '1. Please confirm this order and the delivery date.\n'
          + '2. Goods are checked at the site. Short, damaged or wrong items are not paid for.\n'
          + '3. Send the bill with the goods and write the order number on it.',
        trim: true,
        maxlength: 3000,
      },
      /** The WhatsApp message. {words} are filled in per order (see orderMessage). */
      orderMessage: {
        type: String,
        default:
          'Hello {supplierName},\n\nPlease supply for order {orderNumber}:\n{items}\n\n'
          + 'Deliver to: {deliveryAddress}\nDeliver by: {deliveryDate}\nContact at site: {siteContact}\n'
          + 'Order total: {total}\n\nPlease reply to confirm.',
        trim: true,
        maxlength: 2000,
      },
      /** Printed after a quotation's own terms, for each kind of supply the quotation uses. Empty = nothing added. */
      terms: {
        contractor: { type: String, default: '', trim: true, maxlength: 2000 },
        company: {
          type: String,
          default:
            'Materials marked as supplied by the company are bought and delivered by the company. '
            + 'The contractor checks them on arrival and is responsible for waste or damage on site.',
          trim: true,
          maxlength: 2000,
        },
        customer: {
          type: String,
          default:
            'Materials listed as bought by the customer are not part of this price. '
            + 'The customer has them on site when they are needed; a delay may move the completion date.',
          trim: true,
          maxlength: 2000,
        },
      },
    },

    // ---------- Documents (BRD C19 · Q16) ----------
    documentTypes: {
      type: [String],
      default: [
        'Agreement / contract',
        'Approved drawings',
        'Government approvals & permits',
        'Structural certificates',
        'Material bills',
        'Completion certificate',
        'Warranty documents',
        'Site photographs',
      ],
    },

    updatedBy: { type: actionPerformerSchema, default: null },
  },
  {
    collection: 'construction_settings',
    timestamps: true,
    minimize: false,
  },
);

/** A switched-on fee must have an amount. */
constructionSettingsSchema.pre('validate', function checkCoherence(next) {
  const m = this.money || {};
  if (m.siteVisitAcceptanceFeeEnabled && !(Number(m.siteVisitAcceptanceFee) > 0)) {
    return next(new Error('Set a site visit acceptance fee greater than 0, or switch the charge off'));
  }
  next();
});

export const ConstructionSettings = mongoose.models.ConstructionSettings
  || mongoose.model(
    'ConstructionSettings',
    constructionSettingsSchema,
    'construction_settings',
  );

export const CONSTRUCTION_UNITS = UNITS;
