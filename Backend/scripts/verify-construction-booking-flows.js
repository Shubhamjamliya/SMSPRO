/**
 * Automated end-to-end verification for the Construction booking flows and
 * post-funding escrow/stage/handover lifecycle.
 *
 * Creates a temporary synthetic customer, runs every booking flow through the
 * real service layer, verifies the fixes (exact advance amount, currency symbol
 * in notifications, dispatch rules, Razorpay signature verification, stage
 * submission/approval/payout, and handover), and deletes all synthetic data in
 * `finally` so the database is restored to its pre-run state.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
import mongoose from 'mongoose';

dotenv.config();

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to run synthetic verification script against NODE_ENV=production');
  process.exit(1);
}

const { FoodUser } = await import('../src/core/users/user.model.js');
const { FoodAdmin } = await import('../src/core/admin/admin.model.js');
const { FoodUserWallet } = await import('../src/modules/food/user/models/userWallet.model.js');
const { FoodNotification } = await import('../src/core/notifications/models/notification.model.js');
const { Payment } = await import('../src/core/payments/models/payment.model.js');
const { WalletHold } = await import('../src/core/wallet/models/walletHold.model.js');
const { addWalletCredit } = await import('../src/core/wallet/centralWallet.service.js');
const { isRazorpayConfigured } = await import('../src/modules/food/orders/helpers/razorpay.helper.js');

const { ConstructionPackage } = await import('../src/modules/construction/models/constructionPackage.model.js');
const { ConstructionBudgetService } = await import('../src/modules/construction/models/constructionBudgetService.model.js');
const { ConstructionMaterial } = await import('../src/modules/construction/models/constructionMaterial.model.js');
const { ContractorProfile } = await import('../src/modules/construction/models/contractorProfile.model.js');
const { PackageRequest } = await import('../src/modules/construction/models/packageRequest.model.js');
const { MaterialRequest } = await import('../src/modules/construction/models/materialRequest.model.js');
const { ConstructionProject } = await import('../src/modules/construction/models/constructionProject.model.js');
const { ProjectStage } = await import('../src/modules/construction/models/projectStage.model.js');
const { StageSubmission } = await import('../src/modules/construction/models/stageSubmission.model.js');
const { ConstructionContractorWallet } = await import('../src/core/payments/models/contractorWallet.model.js');
const { Transaction } = await import('../src/core/payments/models/transaction.model.js');

const {
  createPackageRequest,
  confirmVisitFeePayment,
} = await import('../src/modules/construction/services/packageRequest.service.js');
const {
  acceptOffer,
  assignContractor,
} = await import('../src/modules/construction/services/packageDispatch.service.js');
const {
  startJourney,
  confirmArrival,
  saveVisitReport,
  getCustomerRequest,
  sendContract,
  acceptContract,
  confirmContractByContractor,
} = await import('../src/modules/construction/services/packageVisit.service.js');
const { validateVisitReportDto } = await import('../src/modules/construction/validators/packageVisit.validator.js');
const {
  createMaterialRequest,
  sendMaterialQuotation,
  acceptMaterialQuotation,
} = await import('../src/modules/construction/services/material.service.js');
const {
  fundProject,
  getProjectForCustomer,
} = await import('../src/modules/construction/services/project.service.js');
const {
  submitStage,
  approveStage,
  releaseStagePayout,
} = await import('../src/modules/construction/services/stage.service.js');
const { confirmHandover } = await import('../src/modules/construction/services/handover.service.js');

let passed = 0;
let failed = 0;

async function check(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL  ${name}: ${err?.message || err}`);
  }
}

const createdPkgIds = [];
const createdMatIds = [];
const createdProjectIds = [];
const createdPaymentIds = [];
let tempUserId = null;
let targetContractor = null;
let contractorSnapshot = null;
let contractorWalletBefore = null;
let adminWalletBefore = null;

try {
  await mongoose.connect(process.env.MONGODB_URI);

  const adminWalletDoc = await mongoose.connection.db.collection('food_admin_wallets').findOne({});
  if (adminWalletDoc) {
    adminWalletBefore = { _id: adminWalletDoc._id, balance: adminWalletDoc.balance };
  }

  const [freePkg, paidPkg, commPkg, budgetSvc, material, admin] = await Promise.all([
    ConstructionPackage.findOne({ isDeleted: { $ne: true }, status: 'active', segment: 'residential', $or: [{ visitingFee: 0 }, { visitingFee: null }] }).lean(),
    ConstructionPackage.findOne({ isDeleted: { $ne: true }, status: 'active', segment: 'residential', visitingFee: { $gt: 0 } }).lean(),
    ConstructionPackage.findOne({ isDeleted: { $ne: true }, status: 'active', segment: 'commercial' }).lean(),
    ConstructionBudgetService.findOne({ isDeleted: { $ne: true }, status: 'active' }).lean(),
    ConstructionMaterial.findOne({ isDeleted: { $ne: true }, status: 'active', inStock: true }).lean(),
    FoodAdmin.findOne({ role: 'ADMIN', isActive: true }).lean(),
  ]);

  targetContractor = await ContractorProfile.findOne({
    isDeleted: { $ne: true },
    status: 'approved',
    isActive: { $ne: false },
    serviceAreas: { $elemMatch: { $regex: /indore/i } },
  });

  assert.ok(freePkg, 'Active free residential package required');
  assert.ok(commPkg, 'Active commercial package required');
  assert.ok(budgetSvc, 'Active budget friendly service required');
  assert.ok(material, 'Active in-stock material required');
  assert.ok(targetContractor, 'Active approved Indore contractor required');

  contractorSnapshot = {
    rating: targetContractor.rating,
    totalRatings: targetContractor.totalRatings,
    completedProjects: targetContractor.completedProjects,
  };
  const cw = await ConstructionContractorWallet.findOne({ contractorId: targetContractor._id }).lean();
  contractorWalletBefore = cw ? cw.balance : 0;

  const uniquePhone = `999${String(Date.now()).slice(-7)}`;
  const tempUser = await FoodUser.create({
    name: 'Construction E2E Verify User',
    phone: uniquePhone,
    role: 'USER',
    isActive: true,
  });
  tempUserId = tempUser._id;

  const adminActor = admin
    ? { _id: admin._id, name: admin.name || 'Admin', email: admin.email || '', role: 'ADMIN' }
    : null;

  let freeReqId = null;
  let projectId = null;

  await check('1. Residential free package booking dispatches immediately', async () => {
    const res = await createPackageRequest(tempUserId, {
      packageId: String(freePkg._id),
      contact: { name: tempUser.name, phone: uniquePhone },
      city: 'Indore',
      area: 'Vijay Nagar',
      address: 'Test Plot 1, Indore',
      areaPerFloor: 1200,
      floors: 2,
      startWindow: 'Next 30 Days',
      notes: 'verify-construction-booking-flows',
    });
    freeReqId = res.request.id;
    createdPkgIds.push(new mongoose.Types.ObjectId(freeReqId));

    assert.strictEqual(res.razorpay, null);
    assert.strictEqual(res.request.status, 'new');
    assert.strictEqual(res.request.payment.status, 'not_required');
    assert.strictEqual(res.request.sentToContractors, true);

    const dbDoc = await PackageRequest.findById(freeReqId).lean();
    assert.strictEqual(dbDoc.dispatch.state, 'sent');
    assert.ok(dbDoc.offers.length > 0, 'Expected nearby Indore contractors to receive offers');
  });

  if (paidPkg && isRazorpayConfigured() && process.env.RAZORPAY_KEY_SECRET) {
    await check('2. Paid visiting fee holds dispatch until Razorpay signature verifies', async () => {
      const res = await createPackageRequest(tempUserId, {
        packageId: String(paidPkg._id),
        contact: { name: tempUser.name, phone: uniquePhone },
        city: 'Indore',
        areaPerFloor: 1000,
        floors: 1,
        startWindow: 'Next 30 Days',
        notes: 'verify-paid-visit-fee',
      });
      const paidReqId = res.request.id;
      createdPkgIds.push(new mongoose.Types.ObjectId(paidReqId));

      assert.ok(res.razorpay?.orderId, 'Expected Razorpay orderId');
      assert.strictEqual(res.request.status, 'awaiting_payment');
      assert.strictEqual(res.request.sentToContractors, false);

      const unpaidDoc = await PackageRequest.findById(paidReqId).lean();
      assert.strictEqual(unpaidDoc.dispatch.state, 'not_sent');
      assert.strictEqual(unpaidDoc.offers.length, 0);

      const fakePaymentId = `pay_verify_${Date.now()}`;
      const signature = crypto
        .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
        .update(`${res.razorpay.orderId}|${fakePaymentId}`)
        .digest('hex');

      const verified = await confirmVisitFeePayment(
        paidReqId,
        { orderId: res.razorpay.orderId, paymentId: fakePaymentId, signature },
        { customerId: tempUserId },
      );
      assert.strictEqual(verified.status, 'new');
      assert.strictEqual(verified.payment.status, 'paid');
      assert.strictEqual(verified.sentToContractors, true);

      const paidDoc = await PackageRequest.findById(paidReqId).lean();
      if (paidDoc.payment?.paymentRecordId) createdPaymentIds.push(paidDoc.payment.paymentRecordId);
      assert.strictEqual(paidDoc.dispatch.state, 'sent');
      assert.ok(paidDoc.offers.length > 0);

      // Idempotency check
      const again = await confirmVisitFeePayment(
        paidReqId,
        { orderId: res.razorpay.orderId, paymentId: fakePaymentId, signature },
        { customerId: tempUserId },
      );
      assert.strictEqual(again.payment.status, 'paid');
    });
  }

  await check('3. Commercial booking stays awaiting_admin until admin assigns contractor', async () => {
    const res = await createPackageRequest(tempUserId, {
      packageId: String(commPkg._id),
      contact: { name: tempUser.name, phone: uniquePhone },
      city: 'Indore',
      areaPerFloor: 1500,
      floors: 2,
      startWindow: 'Next 30 Days',
    });
    const commId = res.request.id;
    createdPkgIds.push(new mongoose.Types.ObjectId(commId));

    assert.strictEqual(res.request.awaitingAssignment, true);
    assert.strictEqual(res.request.sentToContractors, false);

    const beforeAssign = await PackageRequest.findById(commId).lean();
    assert.strictEqual(beforeAssign.dispatch.state, 'awaiting_admin');
    assert.strictEqual(beforeAssign.offers.length, 0);

    const assigned = await assignContractor(commId, String(targetContractor._id), adminActor);
    // Assigning sends the contractor the request; it is theirs once they accept.
    await assignContractor(commId, String(targetContractor._id), adminActor);
    await acceptOffer(String(targetContractor._id), commId);
    const assigned = await PackageRequest.findById(commId).lean();
    assert.strictEqual(String(assigned.assignedContractorId), String(targetContractor._id));
    assert.strictEqual(assigned.visit.stage, 'assigned');
  });

  await check('4. Budget friendly service booking links ConstructionBudgetService and dispatches', async () => {
    const res = await createPackageRequest(tempUserId, {
      serviceId: String(budgetSvc._id),
      contact: { name: tempUser.name, phone: uniquePhone },
      city: 'Indore',
      areaPerFloor: 800,
      floors: 1,
      startWindow: 'Immediately',
    });
    createdPkgIds.push(new mongoose.Types.ObjectId(res.request.id));

    const doc = await PackageRequest.findById(res.request.id).lean();
    assert.strictEqual(doc.package.sourceModel, 'ConstructionBudgetService');
    assert.strictEqual(doc.package.segment, 'budget_service');
    assert.strictEqual(doc.dispatch.state, 'sent');
  });

  await check('5. Material request quotation uses ₹ in notifications and customer acceptance works', async () => {
    const qty = Math.max(10, Number(material.minOrderQty) || 1);
    const created = await createMaterialRequest(tempUserId, {
      contact: { name: tempUser.name, phone: uniquePhone },
      delivery: { city: 'Indore', address: 'Plot 5, Indore' },
      notes: 'verify-material-quote',
      items: [{ materialId: String(material._id), quantity: qty }],
    });
    createdMatIds.push(created._id);

    const quoted = await sendMaterialQuotation(
      created._id,
      { transportCharge: 450, otherCharges: 100, otherChargesNote: 'Unloading', notes: 'Next day' },
      adminActor,
    );
    const expectedTotal = Math.round((material.price * qty + 550) * 100) / 100;
    assert.strictEqual(quoted.quotation.grandTotal, expectedTotal);

    let custNotif = null;
    for (let i = 0; i < 20; i += 1) {
      custNotif = await FoodNotification.findOne({
        ownerType: 'USER',
        ownerId: tempUserId,
        'metadata.materialRequestId': String(created._id),
      }).lean();
      if (custNotif) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(custNotif?.message?.includes('₹'), `Expected ₹ in customer notification, got: ${custNotif?.message}`);

    const accepted = await acceptMaterialQuotation(tempUserId, created._id, {});
    assert.strictEqual(accepted.quotation.status, 'accepted');
    assert.strictEqual(accepted.status, 'accepted');
  });

  await check('6. Site visit -> OTP -> report -> contract -> confirm creates exact advance stages', async () => {
    await acceptOffer(String(targetContractor._id), freeReqId);
    await startJourney(String(targetContractor._id), freeReqId, {});
    const detail = await getCustomerRequest(tempUserId, freeReqId);
    assert.match(detail.visit.otp, /^\d{6}$/);

    await assert.rejects(
      () => confirmArrival(String(targetContractor._id), freeReqId, { otp: '000000' }),
      /not right/i,
    );
    await confirmArrival(String(targetContractor._id), freeReqId, { otp: detail.visit.otp });

    assert.throws(
      () => validateVisitReportDto({
        submit: true,
        report: { plotAreaSqft: 1500, builtUpAreaSqft: 2400, measurements: '40x37.5', siteCondition: 'Clear', access: 'easy', photos: [] },
      }),
      /photo/i,
    );

    await saveVisitReport(String(targetContractor._id), freeReqId, {
      submit: true,
      report: {
        plotAreaSqft: 1500,
        builtUpAreaSqft: 2400,
        floorsPlanned: 2,
        measurements: '40ft x 37.5ft',
        siteCondition: 'Clear leveled plot',
        access: 'easy',
        photos: ['/api/v1/uploads/test_e2e_visit.webp'],
      },
    });

    await sendContract(
      freeReqId,
      {
        price: 4680000,
        advanceAmount: 500000,
        durationDays: 270,
        scope: 'Turnkey G+1 build',
        terms: 'Standard milestone escrow schedule and 90-day defect liability.',
        validDays: 7,
      },
      adminActor,
    );

    const custAccepted = await acceptContract(tempUserId, freeReqId, {});
    assert.strictEqual(custAccepted.contract.status, 'accepted');
    const confirmed = await confirmContractByContractor(String(targetContractor._id), freeReqId);
    projectId = confirmed.project._id;
    // The customer sees nothing until the contractor has agreed to the quotation.
    const beforeConfirm = await getCustomerRequest(tempUserId, freeReqId);
    await assert.rejects(() => acceptContract(tempUserId, freeReqId, {}), /no contract/i);

    await confirmContractByContractor(String(targetContractor._id), freeReqId);
    const custAccepted = await acceptContract(tempUserId, freeReqId, {});
    assert.strictEqual(custAccepted.contract.status, 'accepted');
    assert.ok(custAccepted.project, 'Expected the project to be created on acceptance');
    projectId = new mongoose.Types.ObjectId(custAccepted.project.id);
    createdProjectIds.push(projectId);

    assert.strictEqual(stages.length, 2);
    assert.strictEqual(stages[0].name, 'Advance');
    assert.strictEqual(stages[0].amount, 500000, 'Advance amount must preserve exact ₹5,00,000');
    assert.strictEqual(stages[1].name, 'Balance on completion');
    assert.strictEqual(stages[1].amount, 4180000);
  });

  await check('7. Post-funding escrow, stage submission/approval/payout, and handover lifecycle', async () => {
    await addWalletCredit({
      userId: String(tempUserId),
      amount: 4680000,
      source: 'construction',
      reason: 'E2E test wallet funding',
      referenceId: `e2e_credit_${Date.now()}`,
    });

    const funded1 = await fundProject(tempUserId, projectId, 500000);
    assert.strictEqual(funded1.project.status, 'active');
    assert.strictEqual(funded1.project.fundedAmount, 500000);

    let stages = await ProjectStage.find({ projectId }).sort({ sequence: 1 }).lean();
    assert.strictEqual(stages[0].status, 'in_progress');

    await submitStage(String(targetContractor._id), stages[0]._id, {
      progressPercent: 100,
      notes: 'Advance milestone mobilization done',
      photos: ['/api/v1/uploads/test_stage_1.webp'],
    });
    const approved1 = await approveStage(stages[0]._id, {
      actorRole: 'customer',
      actorId: tempUserId,
      reqUser: tempUser,
      via: 'customer',
    });
    assert.strictEqual(approved1.stage.status, 'approved');

    const released1 = await releaseStagePayout(stages[0]._id, {
      reqUser: adminActor,
      method: 'bank_transfer',
      reference: `UTR_E2E_1_${Date.now()}`,
    });
    assert.strictEqual(released1.stage.status, 'payment_released');

    await fundProject(tempUserId, projectId, 4180000);
    stages = await ProjectStage.find({ projectId }).sort({ sequence: 1 }).lean();
    await submitStage(String(targetContractor._id), stages[1]._id, {
      progressPercent: 100,
      notes: 'Final completion',
      photos: ['/api/v1/uploads/test_stage_2.webp'],
    });
    await approveStage(stages[1]._id, {
      actorRole: 'customer',
      actorId: tempUserId,
      reqUser: tempUser,
      via: 'customer',
    });
    await releaseStagePayout(stages[1]._id, {
      reqUser: adminActor,
      method: 'bank_transfer',
      reference: `UTR_E2E_2_${Date.now()}`,
    });

    const beforeHandover = await getProjectForCustomer(tempUserId, projectId);
    assert.strictEqual(beforeHandover.project.status, 'handover_pending');

    const handover = await confirmHandover(tempUserId, projectId, { rating: 5, review: 'Clean build' });
    assert.strictEqual(handover.project.status, 'completed');
    assert.ok(handover.retentionHeld >= 0);
  });

  console.log(`\nSUMMARY: PASSED: ${passed}  FAILED: ${failed}`);
  if (failed > 0) process.exitCode = 1;
} finally {
  // Always clean up every synthetic record created by this run.
  try {
    const idStrings = [
      ...createdPkgIds.map(String),
      ...createdMatIds.map(String),
      ...createdProjectIds.map(String),
    ];
    if (tempUserId) idStrings.push(String(tempUserId));

    const db = mongoose.connection.db;
    if (createdProjectIds.length) {
      await ProjectStage.deleteMany({ projectId: { $in: createdProjectIds } });
      await StageSubmission.deleteMany({ projectId: { $in: createdProjectIds } });
      await db.collection('construction_payment_ledger').deleteMany({ projectId: { $in: createdProjectIds } });
      await ConstructionProject.deleteMany({ _id: { $in: createdProjectIds } });
    }
    if (createdPkgIds.length) await PackageRequest.deleteMany({ _id: { $in: createdPkgIds } });
    if (createdMatIds.length) await MaterialRequest.deleteMany({ _id: { $in: createdMatIds } });
    if (createdPaymentIds.length) await Payment.deleteMany({ _id: { $in: createdPaymentIds } });

    if (tempUserId) {
      const holds = await WalletHold.find({ userId: tempUserId }).select('_id').lean();
      const holdIds = holds.map((h) => h._id);
      if (holdIds.length) {
        await db.collection('wallet_hold_ledger').deleteMany({ holdId: { $in: holdIds } });
        await WalletHold.deleteMany({ _id: { $in: holdIds } });
      }
      await FoodUserWallet.deleteMany({ userId: tempUserId });
      await FoodUser.deleteMany({ _id: tempUserId });
    }

    const notifOr = [
      ...(tempUserId ? [{ ownerId: tempUserId }] : []),
      ...(idStrings.length ? [
        { 'metadata.packageRequestId': { $in: idStrings } },
        { 'metadata.materialRequestId': { $in: idStrings } },
        { 'metadata.projectId': { $in: idStrings } },
      ] : []),
    ];
    if (notifOr.length) {
      await FoodNotification.deleteMany({ $or: notifOr });
    }
    if (idStrings.length) {
      await Transaction.deleteMany({
        $or: [
          { 'metadata.packageRequestId': { $in: idStrings } },
          { 'metadata.projectId': { $in: idStrings } },
        ],
      });
    }
    const entityIds = [...createdPkgIds, ...createdMatIds, ...createdProjectIds];
    if (entityIds.length) {
      await db.collection('platform_audit_logs').deleteMany({ entityId: { $in: entityIds } });
    }

    if (adminWalletBefore) {
      await mongoose.connection.db.collection('food_admin_wallets').updateOne(
        { _id: adminWalletBefore._id },
        { $set: { balance: adminWalletBefore.balance } },
      );
    }

    if (targetContractor && contractorSnapshot) {
      await ContractorProfile.updateOne(
        { _id: targetContractor._id },
        { $set: contractorSnapshot },
      );
      if (contractorWalletBefore !== null) {
        await ConstructionContractorWallet.updateOne(
          { contractorId: targetContractor._id },
          { $set: { balance: contractorWalletBefore } },
        );
      }
    }
  } catch (cleanupErr) {
    console.error('Cleanup error:', cleanupErr.message);
  }
  await mongoose.disconnect();
}

