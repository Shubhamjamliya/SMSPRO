/**
 * Checks who-supplies-the-material end to end: settings, site report, quotation, contractor pay,
 * disputes and what each side is shown.
 *
 * Seeds its own data, so it only runs against an EMPTY-able local database and refuses anything else:
 *   MONGODB_URI="mongodb://127.0.0.1:27099/supply_test?directConnection=true" \
 *     node scripts/verify-construction-material-supply.js
 * Run it from a folder without a .env, so no live keys are loaded. The database is dropped at the end.
 */
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

const uri = process.env.MONGODB_URI || '';
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/[a-z_]*test/.test(uri)) {
  console.error('Refusing to run: MONGODB_URI must be a local database whose name contains "test"');
  process.exit(1);
}

const C = '../src/modules/construction';
const { FoodUser } = await import('../src/core/users/user.model.js');
const { addWalletCredit } = await import('../src/core/wallet/centralWallet.service.js');
const { ContractorProfile } = await import(`${C}/models/contractorProfile.model.js`);
const { PackageRequest } = await import(`${C}/models/packageRequest.model.js`);
const { ConstructionProject } = await import(`${C}/models/constructionProject.model.js`);
const { ProjectStage } = await import(`${C}/models/projectStage.model.js`);
const { ConstructionSettings } = await import(`${C}/models/constructionSettings.model.js`);
const quotes = await import(`${C}/services/quotation.service.js`);
const visit = await import(`${C}/services/packageVisit.service.js`);
const projects = await import(`${C}/services/project.service.js`);
const stagesSvc = await import(`${C}/services/stage.service.js`);
const handover = await import(`${C}/services/handover.service.js`);
const disputes = await import(`${C}/services/dispute.service.js`);
const settingsSvc = await import(`${C}/services/settings.service.js`);
const { setSupplySettings } = await import(`${C}/services/materialSupply.service.js`);
const { getContractorEarnings } = await import(`${C}/services/earnings.service.js`);
const { getPaymentControl } = await import(`${C}/services/dashboard.service.js`);
const { renderQuotationPdf } = await import(`${C}/services/quotationDocument.service.js`);
const { splitStageAmounts } = await import(`${C}/utils/supplySplit.js`);
const { stageCommission } = await import(`${C}/services/commission.service.js`);
const settingsDto = await import(`${C}/validators/settings.validator.js`);
const { ConstructionPackage } = await import(`${C}/models/constructionPackage.model.js`);
const { createPackageRequest } = await import(`${C}/services/packageRequest.service.js`);
const { validateRateListDto } = await import(`${C}/validators/quotation.validator.js`);
const { ConstructionQuoteItem } = await import(`${C}/models/constructionQuoteItem.model.js`);
const { validateVisitReportDto } = await import(`${C}/validators/packageVisit.validator.js`);

const round2 = (n) => Math.round(n * 100) / 100;
const sum = (rows, pick) => round2(rows.reduce((s, r) => s + pick(r), 0));
let passed = 0;
let failed = 0;
const check = async (name, fn) => {
  try {
    await fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL  ${name}: ${err?.stack?.split('\n').slice(0, 4).join('\n') || err}`);
  }
};

const limits = { maxDiscountPercent: 50, enforceRateBands: false };
const line = (costType, amount, suppliedBy = 'contractor') => ({
  description: `${costType} by ${suppliedBy}`, costType, suppliedBy, quantity: 1, rate: amount, unit: 'nos',
});
const STAGES = [
  { name: 'Advance', percentage: 30, isAdvance: true },
  { name: 'Finish', percentage: 70 },
];
const MIXED = [line('material', 600000, 'company'), line('labour', 400000)];

try {
  await mongoose.connect(uri);
  await mongoose.connection.db.dropDatabase();
  // Indexes first: a build still running would lock out the money transactions.
  await Promise.all(Object.values(mongoose.models).map((m) => m.createCollection().then(() => m.createIndexes()).catch(() => {})));

  // ---------- the arithmetic, no database ----------
  await check('no company material: no split is stored', () => {
    const q = quotes.computeQuotation({ lineItems: [line('material', 600000), line('labour', 400000)], stages: STAGES }, { limits });
    assert.equal(q.contractorValue, null);
    assert.equal(q.companyMaterialValue, null);
    assert.ok(q.stages.every((s) => s.contractorAmount === undefined));
  });
  await check('odd totals: both sides add up to the paisa', () => {
    for (const total of [1000001, 999999.99, 333333.33, 100000.01]) {
      for (const pct of [[33.33, 33.33, 33.34], [10, 20, 30, 20, 15, 5]]) {
        const q = quotes.computeQuotation({
          lineItems: [line('material', round2(total * 0.61), 'company'), line('labour', round2(total * 0.39))],
          discountPercent: 3, contingencyPercent: 2, gstPercent: 18,
          stages: pct.map((percentage, i) => ({ name: `S${i}`, percentage })),
        }, { limits });
        assert.equal(sum(q.stages, (s) => s.amount), q.total);
        assert.equal(sum(q.stages, (s) => s.contractorAmount), q.contractorValue);
        assert.equal(round2(q.contractorValue + q.companyMaterialValue), q.total);
        assert.ok(q.stages.every((s) => s.contractorAmount >= 0 && s.contractorAmount <= s.amount));
      }
    }
    assert.deepEqual(splitStageAmounts([300000, 700000], 400000, 1000000), [120000, 280000]);
  });
  await check('discount: shared, or carried by the company', () => {
    const base = { lineItems: MIXED, discountPercent: 10, stages: STAGES };
    const shared = quotes.computeQuotation(base, { limits });
    const company = quotes.computeQuotation({ ...base, discountBearer: 'company' }, { limits });
    assert.deepEqual([shared.total, shared.contractorValue, shared.companyMaterialValue], [900000, 360000, 540000]);
    assert.deepEqual([company.total, company.contractorValue, company.companyMaterialValue], [900000, 400000, 500000]);
    assert.throws(() => quotes.computeQuotation({
      lineItems: [line('material', 1000, 'company'), line('labour', 99000)], discountPercent: 10, discountBearer: 'company', stages: STAGES,
    }, { limits }), /discount is more/i);
  });
  await check('only material can be company-supplied, and the contractor must earn something', () => {
    assert.throws(() => quotes.computeQuotation({ lineItems: [line('composite', 10, 'company')], stages: STAGES }, { limits }), /only a material line/i);
    assert.throws(() => quotes.computeQuotation({ lineItems: [line('material', 10, 'company')], stages: STAGES }, { limits }), /nothing to earn/i);
  });
  await check('commission: own part, whole stage, fixed, and old projects', () => {
    const project = { agreedValue: 1000000, contractorValue: 400000, commission: { model: 'percentage', value: 10 } };
    const stage = { amount: 300000, contractorAmount: 120000 };
    assert.equal(stageCommission(project, stage), 12000);
    assert.equal(stageCommission({ ...project, supply: { commissionOnCompanyMaterial: true } }, stage), 30000);
    assert.equal(stageCommission({ ...project, commission: { model: 'fixed', value: 10000 } }, stage), 3000);
    assert.equal(stageCommission({ agreedValue: 1000000, commission: project.commission }, { amount: 300000 }), 30000);
  });

  // ---------- settings ----------
  await check('settings: an old saved row gets defaults, and bad combinations are refused', async () => {
    await ConstructionSettings.create({ key: 'construction' });
    await ConstructionSettings.collection.updateOne({ key: 'construction' }, { $unset: { materialSupply: 1 } });
    const s = await settingsSvc.getSettings({ force: true });
    assert.equal(s.materialSupply.discountBearer, 'shared');
    assert.ok(s.materialSupply.terms.company.length > 10);
    assert.throws(() => settingsDto.validateUpdateSettingsDto({ materialSupply: { rules: [{ segment: 'residential', defaultSupplier: 'company' }] } }), /Switch on/);
    // Money rules cannot slip in through the everyday settings route.
    assert.deepEqual(settingsDto.validateUpdateSettingsDto({ materialSupply: { commissionOnCompanyMaterial: true } }).materialSupply, {});
  });

  // ---------- seed ----------
  const customer = await FoodUser.create({ name: 'Supply Test', phone: '9990000001', role: 'USER', isActive: true });
  const contractor = await ContractorProfile.create({
    userId: customer._id, businessName: 'Test Builders', ownerName: 'Test', phone: '9990000002', status: 'approved',
  });
  const cid = String(contractor._id);
  const uid = String(customer._id);
  const report = (materials) => ({
    plotAreaSqft: 1500, builtUpAreaSqft: 2400, floorsPlanned: 2, measurements: '40x37', siteCondition: 'Clear', access: 'easy', photos: ['/a.webp'], materials,
  });
  const newRequest = async (segment = 'residential', stage = 'report_submitted') => {
    const doc = {
      _id: new mongoose.Types.ObjectId(), customerId: customer._id, status: 'contacted',
      package: { name: 'Gold', segment, packageId: new mongoose.Types.ObjectId() },
      site: { city: 'Indore', area: 'Vijay Nagar', totalBuiltUpArea: 2400, floors: 2 },
      contact: { name: 'Supply Test', phone: '9990000001' }, payment: { status: 'not_required' },
      assignedContractorId: contractor._id, offers: [{ contractorId: contractor._id, status: 'accepted' }],
      visit: { stage }, contract: { status: 'none' }, createdAt: new Date(),
    };
    await PackageRequest.collection.insertOne(doc);
    return String(doc._id);
  };
  const quoteBody = (lineItems, extra = {}) => ({
    lineItems, stages: STAGES, gstPercent: 0, contingencyPercent: 0, discountPercent: 0,
    durationDays: 90, scope: 'Build', terms: 'Terms', validDays: 7, inclusions: [], exclusions: [], ...extra,
  });
  const agree = async (id) => {
    await visit.confirmContractByContractor(cid, id);
    const done = await visit.acceptContract(uid, id, {});
    return done.project.id;
  };
  // Instalments open one after the other, so the advance is paid before the balance.
  const fundAll = async (projectId) => {
    await projects.fundProject(uid, projectId, 300000);
    await projects.fundProject(uid, projectId, 700000);
  };
  const runStage = async (projectId, index) => {
    const stage = (await ProjectStage.find({ projectId }).sort({ sequence: 1 }))[index];
    await stagesSvc.submitStage(cid, stage._id, { progressPercent: 100, photos: ['/p.webp'] });
    const approved = await stagesSvc.approveStage(stage._id, { actorRole: 'customer', actorId: uid });
    const due = (await getPaymentControl()).payoutsDue.find((p) => String(p._id) === String(stage._id));
    const paid = await stagesSvc.releaseStagePayout(stage._id, { method: 'UPI', reference: `R${index}` });
    assert.equal(due.payableAmount, paid.paidAmount, 'the office is told to pay what is recorded as paid');
    return { approved, paid: paid.paidAmount, stage: paid.stage };
  };
  await addWalletCredit({ userId: uid, amount: 9000000, source: 'construction', reason: 'test', referenceId: 'seed' });

  await check('switched off: company and customer supply are refused, nothing else changes', async () => {
    const id = await newRequest();
    await assert.rejects(() => visit.sendContract(id, quoteBody(MIXED)), /switched off/);
    await assert.rejects(() => visit.sendContract(id, quoteBody([line('material', 0, 'customer'), line('labour', 10)])), /switched off/);
    const detail = await visit.getContractorRequestDetail(cid, id);
    assert.deepEqual(detail.reportOptions.suppliers, []);
    assert.deepEqual((await quotes.getQuotationConfig('residential')).supply.allowed, ['contractor']);
  });

  await settingsSvc.updateSettings({
    materialSupply: {
      rules: ['residential', 'commercial', 'budget_service'].map((segment) => ({ segment, companyEnabled: true, customerEnabled: true, defaultSupplier: 'contractor' })),
    },
    commission: { model: 'percentage', value: 10, rules: [] },
    money: { retentionPercent: 5 },
  });

  await check('AMC is never offered another supplier', async () => {
    assert.deepEqual((await quotes.getQuotationConfig('amc')).supply.allowed, ['contractor']);
  });

  await check('site report keeps the suggestion, and drops it when the office switches it off', async () => {
    const material = { description: 'Cement', unit: 'bag', quantity: 10, suggestedSupplier: 'company' };
    const one = await newRequest('residential', 'arrived');
    await visit.saveVisitReport(cid, one, validateVisitReportDto({ submit: true, report: report([material]) }));
    assert.equal((await PackageRequest.findById(one).lean()).visit.report.materials[0].suggestedSupplier, 'company');
    await settingsSvc.updateSettings({ materialSupply: { contractorSuggestions: false } });
    const two = await newRequest('residential', 'arrived');
    await visit.saveVisitReport(cid, two, validateVisitReportDto({ submit: true, report: report([material]) }));
    assert.equal((await PackageRequest.findById(two).lean()).visit.report.materials[0].suggestedSupplier, '');
    await settingsSvc.updateSettings({ materialSupply: { contractorSuggestions: true } });
  });

  let mixedProject;
  await check('mixed quotation: each side sees only its own figures', async () => {
    const id = await newRequest();
    await visit.sendContract(id, quoteBody([...MIXED, { ...line('material', 0, 'customer'), description: 'Tiles', quantity: 50 }]));
    const stored = (await PackageRequest.findById(id).lean()).contract;
    assert.deepEqual([stored.price, stored.contractorValue, stored.companyMaterialValue], [1000000, 400000, 600000]);
    assert.equal(stored.customerMaterials[0].description, 'Tiles');

    const seen = await visit.getContractorRequestDetail(cid, id);
    assert.deepEqual([seen.contract.price, seen.contract.yourPart, seen.contract.advanceAmount], [400000, 400000, 120000]);
    assert.ok(!/1000000|600000|300000|700000/.test(JSON.stringify(seen.contract)), 'a customer figure reached the contractor');

    mixedProject = await agree(id);
    const customerView = await visit.getCustomerRequest(uid, id);
    assert.equal(customerView.contract.price, 1000000);
    assert.equal(customerView.contract.customerMaterials.length, 1);
    assert.match(customerView.contract.supplyTerms, /company/i);
    assert.ok(!/contractorValue|contractorAmount|companyMaterialValue|commissionOn/.test(JSON.stringify(customerView)));
    const pdf = await renderQuotationPdf(await PackageRequest.findById(id).lean(), { businessName: 'Test Builders' });
    assert.ok(pdf.length > 1000);
  });

  await check('a settings change does not touch a quotation or project already made', async () => {
    await setSupplySettings({ commissionOnCompanyMaterial: true, contractorSeesCompanyPrices: true });
    const p = await ConstructionProject.findById(mixedProject).lean();
    assert.equal(p.supply.commissionOnCompanyMaterial, false);
    await setSupplySettings({ commissionOnCompanyMaterial: false, contractorSeesCompanyPrices: false });
  });

  await check('mixed project pays the planned figures through to retention, with nothing left over', async () => {
    await fundAll(mixedProject);
    const first = await runStage(mixedProject, 0);
    assert.deepEqual([first.stage.contractorAmount, first.stage.commissionAmount, first.stage.retainedAmount, first.paid], [120000, 12000, 6000, 102000]);
    assert.equal(first.stage.companyMaterialAmount, 180000);

    const mine = await projects.getProjectForContractor(cid, mixedProject);
    assert.deepEqual([mine.project.agreedValue, mine.project.fundedAmount, mine.project.releasedAmount], [400000, 400000, 114000]);
    assert.ok(!/1000000|600000|300000|294000|180000/.test(JSON.stringify([mine.project, mine.stages])), 'a customer figure reached the contractor');
    const theirs = await projects.getProjectForCustomer(uid, mixedProject);
    assert.ok(!/contractorValue|contractorAmount|companyMaterial|commissionAmount|payoutAmount/.test(JSON.stringify([theirs.project, theirs.stages])));

    const second = await runStage(mixedProject, 1);
    assert.equal(second.paid, 238000);
    await handover.confirmHandover(uid, mixedProject, { rating: 5, review: 'ok' });
    const end = await handover.releaseRetention(mixedProject, { force: true });
    assert.equal(end.releasedAmount, 20000);
    const p = await ConstructionProject.findById(mixedProject).lean();
    assert.equal(round2(p.fundedAmount - p.releasedAmount - p.refundedAmount), 0);
    assert.equal(p.companyMaterialReleased, 600000);
    assert.equal(p.commission.collectedAmount, 40000);
    // 102000 + 238000 + 20000 retention + 40000 commission + 600000 material = the customer's 1000000
    const audit = await projects.reconcileProjectMoney(mixedProject);
    assert.equal(audit.inSync, true, JSON.stringify(audit));
    const earned = await getContractorEarnings(cid);
    assert.equal(earned.summary.totalEarned, 340000);
    assert.equal(earned.summary.heldAgainstYourProjects, 0);
  });

  await check('contractor-supplied project pays exactly as before', async () => {
    const id = await newRequest();
    await visit.sendContract(id, quoteBody([line('material', 600000), line('labour', 400000)]));
    const projectId = await agree(id);
    await fundAll(projectId);
    const first = await runStage(projectId, 0);
    assert.deepEqual([first.stage.contractorAmount, first.stage.commissionAmount, first.stage.retainedAmount, first.paid], [null, 30000, 15000, 255000]);
    const mine = await projects.getProjectForContractor(cid, projectId);
    assert.equal(mine.project.agreedValue, 1000000);
    assert.equal((await projects.reconcileProjectMoney(projectId)).inSync, true);
  });

  const mixedReady = async () => {
    const id = await newRequest();
    await visit.sendContract(id, quoteBody(MIXED));
    const projectId = await agree(id);
    await fundAll(projectId);
    const [stage] = await ProjectStage.find({ projectId }).sort({ sequence: 1 }).lean();
    const raised = await disputes.raiseDispute(projectId, {
      stageId: stage._id, reason: 'work_quality', description: 'The plaster is cracking in several rooms already.',
    }, { contractorId: cid });
    return { projectId, raised };
  };
  const note = 'Decided after looking at the photos.';

  await check('dispute paid to the contractor: only their part, the material stays with the company', async () => {
    const { projectId, raised } = await mixedReady();
    assert.equal(raised.frozenAmount, 120000, 'the contractor sees their part frozen');
    const done = await disputes.resolveDispute(raised._id, { outcome: 'released_to_contractor', resolutionNote: note });
    assert.deepEqual([done.toContractor, done.toCompany, done.toCustomer], [120000, 180000, 0]);
    const p = await ConstructionProject.findById(projectId).lean();
    assert.deepEqual([p.releasedAmount, p.companyMaterialReleased], [300000, 180000]);
    assert.equal((await projects.reconcileProjectMoney(projectId)).inSync, true);
  });
  await check('dispute split: limits hold and the parts add up', async () => {
    const { projectId, raised } = await mixedReady();
    const split = (a, b, c) => disputes.resolveDispute(raised._id, {
      outcome: 'split', resolutionNote: note, amountToContractor: a, amountToCompany: b, amountToCustomer: c,
    });
    await assert.rejects(() => split(150000, 0, 150000), /contractor's part/i);
    await assert.rejects(() => split(100000, 190000, 10000), /cannot keep more/i);
    await assert.rejects(() => split(100000, 100000, 50000), /whole/i);
    await split(100000, 100000, 100000);
    const p = await ConstructionProject.findById(projectId).lean();
    assert.deepEqual([p.releasedAmount, p.refundedAmount, p.companyMaterialReleased], [200000, 100000, 100000]);
    assert.equal((await projects.reconcileProjectMoney(projectId)).inSync, true);
    const seen = await disputes.getDispute(raised._id, { contractorId: cid });
    assert.equal(seen.dispute.amountToCustomer, null);
    assert.equal(seen.dispute.projectId.agreedValue, 400000);
    const theirs = await disputes.getDispute(raised._id, { customerId: uid });
    assert.equal(theirs.dispute.amountToCustomer, 100000);
    assert.ok(!('contractorFrozenAmount' in theirs.dispute));
  });

  // Opening a project recalculates its released total. It must never change a total that is right.
  const plainProject = async () => {
    const id = await newRequest();
    await visit.sendContract(id, quoteBody([line('material', 600000), line('labour', 400000)]));
    const projectId = await agree(id);
    await fundAll(projectId);
    return projectId;
  };
  const totals = async (projectId) => {
    const p = await ConstructionProject.findById(projectId).lean();
    return [p.releasedAmount, p.refundedAmount];
  };
  const openEverywhere = async (projectId) => {
    await projects.getProjectForCustomer(uid, projectId);
    await projects.getProjectForContractor(cid, projectId);
    await projects.getProjectAdmin(projectId);
  };
  await check('opening a closed project keeps the retention counted as released', async () => {
    const projectId = await plainProject();
    await runStage(projectId, 0);
    await runStage(projectId, 1);
    await openEverywhere(projectId);
    assert.deepEqual(await totals(projectId), [950000, 0]);
    await handover.confirmHandover(uid, projectId, { rating: 5, review: 'ok' });
    await handover.releaseRetention(projectId, { force: true });
    await openEverywhere(projectId);
    assert.deepEqual(await totals(projectId), [1000000, 0]);
    assert.equal((await projects.reconcileProjectMoney(projectId)).inSync, true);
  });
  await check('opening a project with a refunded stage changes nothing, and the next stage can still be paid', async () => {
    const projectId = await plainProject();
    const [stage] = await ProjectStage.find({ projectId }).sort({ sequence: 1 }).lean();
    const raised = await disputes.raiseDispute(projectId, {
      stageId: stage._id, reason: 'work_quality', description: 'The plaster is cracking in several rooms already.',
    }, { customerId: uid });
    await disputes.resolveDispute(raised._id, { outcome: 'refunded_to_customer', resolutionNote: note });
    await openEverywhere(projectId);
    assert.deepEqual(await totals(projectId), [0, 300000]);
    const next = await runStage(projectId, 1); // was refused before: too little seemed to be held
    assert.equal(next.paid, 595000);
    await openEverywhere(projectId);
    assert.deepEqual(await totals(projectId), [665000, 300000]);
    assert.equal((await projects.reconcileProjectMoney(projectId)).inSync, true);
  });
  await check('an interrupted payout is still put right, and old stages with no recorded amount count in full', async () => {
    const projectId = await plainProject();
    await runStage(projectId, 0);
    await ConstructionProject.updateOne({ _id: projectId }, { $set: { releasedAmount: 0 } });
    await openEverywhere(projectId);
    assert.deepEqual(await totals(projectId), [285000, 0]);
    await ProjectStage.updateOne({ projectId, sequence: 1 }, { $set: { releasedAmount: 0 } });
    await openEverywhere(projectId);
    assert.deepEqual(await totals(projectId), [300000, 0]);
  });

  await check('contractor changed mid-project: the new one gets the same part', async () => {
    const id = await newRequest();
    await visit.sendContract(id, quoteBody(MIXED));
    const projectId = await agree(id);
    await fundAll(projectId);
    const other = await ContractorProfile.create({ userId: new mongoose.Types.ObjectId(), businessName: 'Second', ownerName: 'S', phone: '9990000003', status: 'approved' });
    await projects.reassignContractor(projectId, { newContractorId: other._id, reason: 'First one left the site' });
    const mine = await projects.getProjectForContractor(String(other._id), projectId);
    assert.deepEqual(mine.stages.map((s) => s.amount), [120000, 280000]);
  });
  await check('cancelled mixed project returns all held money', async () => {
    const id = await newRequest();
    await visit.sendContract(id, quoteBody(MIXED));
    const projectId = await agree(id);
    await fundAll(projectId);
    await runStage(projectId, 0);
    await projects.cancelProject(projectId, 'Customer stopped the work');
    const p = await ConstructionProject.findById(projectId).lean();
    assert.equal(p.refundedAmount, 706000); // 700000 unpaid + 6000 retention
    assert.equal((await projects.reconcileProjectMoney(projectId)).inSync, true);
  });
  await check('revision: the contractor never sees company prices in what changed', async () => {
    const id = await newRequest();
    await visit.sendContract(id, quoteBody(MIXED));
    await visit.confirmContractByContractor(cid, id);
    await visit.sendContract(id, quoteBody([line('material', 610000, 'company'), line('labour', 410000)]));
    const seen = await visit.getContractorRequestDetail(cid, id);
    assert.deepEqual([seen.contract.changes.priceFrom, seen.contract.changes.priceTo], [400000, 410000]);
    assert.ok(!/600000|610000|1000000|1020000/.test(JSON.stringify(seen.contract)));
  });
  await check('with or without material: asked only where allowed, starts the quotation, and the office can still change it', async () => {
    const pkg = await ConstructionPackage.create({ segment: 'residential', name: 'Asked', price: 2000 });
    const book = async (materialChoice) => (await createPackageRequest(uid, {
      packageId: String(pkg._id), contact: { name: 'A', phone: '9990000001' }, city: 'Nowhere', areaPerFloor: 1000, floors: 1, startWindow: 'Immediately', materialChoice,
    })).request;
    const starts = async (id) => {
      const { supply } = await quotes.getQuotationConfig('residential', id);
      return [supply.customerChoice, supply.startSupplier];
    };
    assert.deepEqual((await settingsSvc.getPublicSettings()).materialChoiceFor, ['residential', 'commercial', 'budget_service']);
    const [without, withMaterial, unsure] = [await book('without'), await book('with'), await book('')];
    assert.equal(without.materialChoice, 'without');
    assert.deepEqual(await starts(without.id), ['without', 'customer']);
    assert.deepEqual(await starts(withMaterial.id), ['with', 'company']);
    assert.deepEqual(await starts(unsure.id), ['', '']);

    // The customer asked for "without"; the office quotes with company material all the same.
    await PackageRequest.updateOne({ _id: without.id }, { $set: { assignedContractorId: contractor._id, 'visit.stage': 'report_submitted' } });
    await visit.sendContract(without.id, quoteBody(MIXED));
    assert.equal((await PackageRequest.findById(without.id).lean()).contract.companyMaterialValue, 600000);

    const rules = (patch) => settingsSvc.updateSettings({ materialSupply: { rules: [{ segment: 'residential', companyEnabled: true, customerEnabled: true, defaultSupplier: 'contractor', ...patch }] } });
    await rules({ companyEnabled: false });
    assert.deepEqual(await starts(withMaterial.id), ['with', 'contractor']);
    await rules({ customerEnabled: false });
    assert.equal((await book('without')).materialChoice, '', 'kept an answer to a question nobody was asked');
    assert.deepEqual(await starts(without.id), ['without', '']);
    await rules({});
    await settingsSvc.updateSettings({ materialSupply: { askCustomerAtBooking: false } });
    assert.deepEqual((await settingsSvc.getPublicSettings()).materialChoiceFor, []);
  });

  await check('rate list: both rates load, a second import changes nothing, and a bad row stops all of it', async () => {
    const row = (name, without, withM, group = 'Stage 3') => ({ name, group, unit: 'sq.ft', withoutMin: without[0], withoutMax: without[1], withMin: withM[0], withMax: withM[1] });
    const list = [row('Roof slab', [55, 75], [245, 295]), row('Site survey', [1500, 3000], [1500, 3000], 'Stage 1')];
    const load = (rows) => quotes.importRateList(validateRateListDto({ rows }));
    assert.deepEqual(await load(list), { created: 2, updated: 0, unchanged: 0 });
    const [slab, survey] = await Promise.all(['Roof slab', 'Site survey'].map((name) => ConstructionQuoteItem.findOne({ name }).lean()));
    assert.deepEqual([slab.costType, slab.rate, slab.labourRate, slab.labourMinRate, slab.labourMaxRate], ['composite', 270, 65, 55, 75]);
    assert.deepEqual([survey.costType, survey.rate, survey.labourRate], ['other', 2250, null]);
    await quotes.updateQuoteItem(slab._id, { rate: 280 });
    assert.deepEqual(await load(list), { created: 0, updated: 0, unchanged: 2 });
    assert.equal((await ConstructionQuoteItem.findById(slab._id).lean()).rate, 280, 'the office\'s own rate was lost');
    assert.deepEqual(await load([row('Roof slab', [60, 80], [300, 340])]), { created: 0, updated: 1, unchanged: 0 });
    assert.equal((await ConstructionQuoteItem.findById(slab._id).lean()).rate, 320);
    assert.throws(() => validateRateListDto({ rows: [list[0], row('Wrong', [90, 95], [50, 60])] }), /Row 2 \(Wrong\).*higher/);
    assert.throws(() => validateRateListDto({ rows: [list[0], list[0]] }), /twice/);
    await assert.rejects(() => quotes.updateQuoteItem(slab._id, { labourRate: 500 }), /cannot be more/);
  });
  await check('rate list: each half of a split item is held to its own range, and the contractor earns the labour rate', async () => {
    const slab = await ConstructionQuoteItem.findOne({ name: 'Roof slab' }).lean();
    const half = (costType, suppliedBy, rate) => ({ ...line(costType, rate, suppliedBy), itemId: String(slab._id), quantity: 1000 });
    const id = await newRequest();
    await visit.sendContract(id, quoteBody([half('material', 'company', 250), half('labour', 'contractor', 70)]));
    const { contract } = await PackageRequest.findById(id).lean();
    assert.deepEqual([contract.price, contract.contractorValue, contract.lineItems.map((l) => l.outOfBand)], [320000, 70000, [false, false]]);
    await visit.sendContract(id, quoteBody([half('material', 'company', 290), half('labour', 'contractor', 95)]));
    assert.deepEqual((await PackageRequest.findById(id).lean()).contract.lineItems.map((l) => l.outOfBand), [true, true]);
  });

  await check('a stage that would pay the contractor nothing is refused in the quotation', async () => {
    await setSupplySettings({ commissionOnCompanyMaterial: true });
    const id = await newRequest();
    await assert.rejects(() => visit.sendContract(id, quoteBody([line('material', 950000, 'company'), line('labour', 50000)])), /paid nothing/i);
    await setSupplySettings({ commissionOnCompanyMaterial: false });
  });

  console.log(`\nSUMMARY: PASSED: ${passed}  FAILED: ${failed}`);
  if (failed) process.exitCode = 1;
} finally {
  await new Promise((r) => { setTimeout(r, 500); }); // let best-effort notifications finish
  await mongoose.connection.db?.dropDatabase().catch(() => {});
  await mongoose.disconnect();
}
process.exit(process.exitCode || 0);
