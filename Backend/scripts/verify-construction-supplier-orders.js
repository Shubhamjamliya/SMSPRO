/**
 * Checks material suppliers and the company's orders to them: ordering, short delivery, reordering,
 * payments, profit, what the contractor sees, and cancelling a project after material was bought.
 *
 * Seeds its own data, so it refuses anything but a local test database, which it drops at the end:
 *   MONGODB_URI="mongodb://127.0.0.1:27099/orders_test?directConnection=true" \
 *     node scripts/verify-construction-supplier-orders.js
 * Run it from a folder without a .env, so no live keys are loaded.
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
const { MaterialRequest } = await import(`${C}/models/materialRequest.model.js`);
const { ConstructionProject } = await import(`${C}/models/constructionProject.model.js`);
const { ProjectStage } = await import(`${C}/models/projectStage.model.js`);
const { SupplierOrder } = await import(`${C}/models/supplierOrder.model.js`);
const visit = await import(`${C}/services/packageVisit.service.js`);
const projects = await import(`${C}/services/project.service.js`);
const stagesSvc = await import(`${C}/services/stage.service.js`);
const settingsSvc = await import(`${C}/services/settings.service.js`);
const { setSupplySettings } = await import(`${C}/services/materialSupply.service.js`);
const suppliers = await import(`${C}/services/supplier.service.js`);
const orders = await import(`${C}/services/supplierOrder.service.js`);
const { orderPdfFor } = await import(`${C}/services/supplierOrderDocument.service.js`);
const dto = await import(`${C}/validators/supplier.validator.js`);
const settingsDto = await import(`${C}/validators/settings.validator.js`);

const round2 = (n) => Math.round(n * 100) / 100;
let passed = 0;
let failed = 0;
const check = async (name, fn) => {
  try {
    await fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL  ${name}: ${err?.stack?.split('\n').slice(0, 5).join('\n') || err}`);
  }
};

try {
  await mongoose.connect(uri);
  await mongoose.connection.db.dropDatabase();
  // Indexes first: a build still running would lock out the money transactions.
  await Promise.all(Object.values(mongoose.models).map((m) => m.createCollection().then(() => m.createIndexes()).catch(() => {})));

  await settingsSvc.updateSettings({
    materialSupply: { rules: [{ segment: 'residential', companyEnabled: true, customerEnabled: false, defaultSupplier: 'company' }] },
    commission: { model: 'percentage', value: 10, rules: [] },
    money: { retentionPercent: 5 },
  });
  const customer = await FoodUser.create({ name: 'Orders Test', phone: '9990000001', role: 'USER', isActive: true });
  const contractor = await ContractorProfile.create({
    userId: customer._id, businessName: 'Test Builders', ownerName: 'T', phone: '9990000002', status: 'approved',
  });
  const uid = String(customer._id);
  const cid = String(contractor._id);
  await addWalletCredit({ userId: uid, amount: 9000000, source: 'construction', reason: 'test', referenceId: 'seed' });

  /** Cement 500 bags and steel 5 tonnes supplied by the company, plus labour, at 18% GST. */
  const newProject = async ({ fund = true } = {}) => {
    const _id = new mongoose.Types.ObjectId();
    await PackageRequest.collection.insertOne({
      _id, customerId: customer._id, status: 'contacted', package: { name: 'Gold', segment: 'residential', packageId: new mongoose.Types.ObjectId() },
      site: { address: 'Plot 1', city: 'Indore', area: 'Vijay Nagar', totalBuiltUpArea: 2400, floors: 2, location: { type: 'Point', coordinates: [75.8577, 22.7196] } },
      contact: { name: 'Orders Test', phone: '9990000001' }, payment: { status: 'not_required' }, assignedContractorId: contractor._id,
      offers: [{ contractorId: contractor._id, status: 'accepted' }], visit: { stage: 'report_submitted' }, contract: { status: 'none' }, createdAt: new Date(),
    });
    const line = (description, costType, quantity, rate, unit, suppliedBy) => ({ description, costType, quantity, rate, unit, suppliedBy });
    await visit.sendContract(String(_id), {
      lineItems: [line('Labour', 'labour', 1, 400000, 'job', 'contractor'), line('Cement', 'material', 500, 400, 'bag', 'company'), line('Steel', 'material', 5, 60000, 'tonne', 'company')],
      stages: [{ name: 'Advance', percentage: 30, isAdvance: true }, { name: 'Finish', percentage: 70 }],
      gstPercent: 18, contingencyPercent: 0, discountPercent: 0, durationDays: 90, scope: '', terms: 'T', validDays: 7,
    });
    await visit.confirmContractByContractor(cid, String(_id));
    const done = await visit.acceptContract(uid, String(_id), {});
    const projectId = done.project.id;
    if (fund) {
      const [first, second] = await ProjectStage.find({ projectId }).sort({ sequence: 1 }).lean();
      await projects.fundProject(uid, projectId, first.amount);
      await projects.fundProject(uid, projectId, second.amount);
    }
    return projectId;
  };
  const CEMENT = 1;
  const STEEL = 2;

  let near;
  let far;
  await check('suppliers: phone is required and unique, and the list finds them by area', async () => {
    assert.throws(() => dto.validateCreateSupplierDto({ businessName: 'X', phone: '12' }), /10-digit/);
    assert.throws(() => dto.validateCreateSupplierDto({ phone: '9990001111' }), /business name/i);
    const at = (lat, lng, area) => ({ address: area, city: 'Indore', area, lat, lng });
    far = await suppliers.createSupplier(dto.validateCreateSupplierDto({ businessName: 'Far Steel', phone: '9990001112', baseLocation: at(23.2599, 77.4126, 'Bhopal Rd'), deliveryRadiusKm: 20 }));
    near = await suppliers.createSupplier(dto.validateCreateSupplierDto({ businessName: 'Near Cement', phone: '+91 99900 01111', categories: ['Cement'], baseLocation: at(22.73, 75.86, 'Palasia') }));
    assert.equal(near.phoneLast10, '9990001111');
    await assert.rejects(() => suppliers.createSupplier(dto.validateCreateSupplierDto({ businessName: 'Copy', phone: '09990001111' })), /already uses/);
    assert.equal((await suppliers.listSuppliers({ search: 'palasia' })).length, 1);
  });

  const order = (supplier, items, extra = {}) => dto.validateOrderDto({ supplierId: String(supplier._id), items, gstPercent: 18, ...extra });
  const item = (line, quantity, buyRate) => ({ line, quantity, buyRate });
  const receipt = (items, extra = {}) => dto.validateReceiptDto({ items, photos: ['/d.webp'], ...extra });
  let main;

  await check('board lists only company material, nearest supplier first', async () => {
    main = await newProject();
    const board = await orders.getSupplyBoard('project', main);
    assert.deepEqual(board.lines.map((l) => [l.line, l.quantity, l.remaining, l.sell]), [[CEMENT, 500, 500, 200000], [STEEL, 5, 5, 300000]]);
    const choices = await orders.listSupplierChoices('project', main);
    assert.deepEqual(choices.map((c) => [c.name, c.tooFar]), [['Near Cement', false], ['Far Steel', true]]);
  });

  let cementOrder;
  let steelOrder;
  await check('ordering: totals, the over-order guard, and a line cannot be someone else\'s', async () => {
    await assert.rejects(() => orders.createOrder('project', main, order(near, [item(0, 1, 10)])), /not company-supplied/);
    await assert.rejects(() => orders.createOrder('project', main, order(near, [item(CEMENT, 600, 360)])), /more than the job needs/);
    cementOrder = await orders.createOrder('project', main, order(near, [item(CEMENT, 500, 360)], { transportCharge: 2000 }));
    assert.deepEqual([cementOrder.subtotal, cementOrder.gstAmount, cementOrder.total], [180000, 32760, 214760]);
    assert.match(cementOrder.number, /^SO\d{6}$/);
    steelOrder = await orders.createOrder('project', main, order(far, [item(STEEL, 5, 55000)]));
    await assert.rejects(() => orders.createOrder('project', main, order(near, [item(CEMENT, 1, 360)])), /more than the job needs/);
    const edited = await orders.updateOrder(cementOrder._id, order(near, [item(CEMENT, 500, 350)], { transportCharge: 2000 }));
    assert.equal(edited.subtotal, 175000);
  });

  await check('message and PDF carry the order, never the customer\'s price', async () => {
    const { message, whatsappPhone } = await orders.getOrder(cementOrder._id);
    assert.equal(whatsappPhone, '919990001111');
    assert.match(message, /Cement: 500 bag/);
    assert.match(message, /Plot 1/);
    assert.ok(!/\{\w+\}|200000|2,00,000/.test(message));
    assert.ok((await orderPdfFor(cementOrder._id)).buffer.length > 1000);
  });

  await check('contractor sees placed orders only, with no price anywhere', async () => {
    assert.equal((await orders.getContractorMaterials(cid, main)).orders.length, 0);
    await orders.markSent(cementOrder._id);
    await orders.markSent(steelOrder._id);
    await assert.rejects(() => orders.updateOrder(cementOrder._id, order(near, [item(CEMENT, 10, 1)])), /Only a draft/);
    const seen = await orders.getContractorMaterials(cid, main);
    assert.equal(seen.orders.length, 2);
    assert.ok(!/buyRate|amount|sell|total|payments|350|55000|60000/.test(JSON.stringify(seen)));
    await assert.rejects(() => orders.getContractorMaterials(String(new mongoose.Types.ObjectId()), main), /not found/);
  });

  await check('short delivery: needs a reason and photo, frees the balance, and is not paid for', async () => {
    await orders.markConfirmed(cementOrder._id);
    await orders.markDispatched(cementOrder._id, { note: 'MP09 1234' });
    const short = [{ line: CEMENT, received: 450, damaged: 20 }];
    await assert.rejects(() => orders.receiveByContractor(cid, main, cementOrder._id, receipt(short)), /why/i);
    await assert.rejects(() => orders.receiveByContractor(cid, main, cementOrder._id, receipt(short, { reason: 'Damaged on arrival', photos: [] })), /photo/i);
    await assert.rejects(() => orders.receiveByContractor(cid, main, cementOrder._id, receipt([{ line: CEMENT, received: 490, damaged: 20 }], { reason: 'x' })), /only 500/);
    await orders.receiveByContractor(cid, main, cementOrder._id, receipt(short, { reason: 'Damaged on arrival' }));
    await assert.rejects(() => orders.receiveByContractor(cid, main, cementOrder._id, receipt(short, { reason: 'again' })), /not waiting/);
    const board = await orders.getSupplyBoard('project', main);
    const cement = board.lines.find((l) => l.line === CEMENT);
    assert.deepEqual([cement.received, cement.remaining], [450, 50]);
    // (450 x 350 + 2000 transport) + 18%
    assert.equal(board.orders.find((o) => o.number === cementOrder.number).money.payable, 188210);
  });

  await check('payments: capped at what is owed, struck out not deleted, and never in the project ledger', async () => {
    await assert.rejects(() => orders.addPayment(cementOrder._id, dto.validatePaymentDto({ amount: 188211 })), /still owed/);
    const one = await orders.addPayment(cementOrder._id, dto.validatePaymentDto({ amount: 100000, method: 'UPI', reference: 'A1' }));
    assert.deepEqual([one.money.state, one.money.due], ['part_paid', 88210]);
    const undone = await orders.voidPayment(cementOrder._id, one.payments[0]._id, 'Wrong supplier');
    assert.deepEqual([undone.money.state, undone.payments.length], ['unpaid', 1]);
    const results = await Promise.allSettled([1, 2].map(() => orders.addPayment(cementOrder._id, dto.validatePaymentDto({ amount: 188210 }))));
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1, 'the same money was recorded twice');
    assert.equal(await mongoose.connection.db.collection('construction_payment_ledger').countDocuments({ category: { $ne: 'funded' } }), 0);
  });

  await check('reorder the balance from another supplier, and the profit is right', async () => {
    const rest = await orders.createOrder('project', main, order(far, [item(CEMENT, 50, 380)]));
    await orders.markSent(rest._id);
    await orders.receiveByOffice(rest._id, receipt([{ line: CEMENT, received: 50 }], { photos: [] }));
    await orders.receiveByOffice(steelOrder._id, receipt([{ line: STEEL, received: 5 }], { photos: [] }));
    const board = await orders.getSupplyBoard('project', main);
    assert.ok(board.lines.every((l) => l.remaining === 0));
    // charged 500000; bought 450x350 + 2000 + 50x380 + 5x55000 = 453500
    assert.deepEqual([board.profit.charged, board.profit.bought, board.profit.margin, board.profit.complete], [500000, 453500, 46500, true]);
    const [advance] = await ProjectStage.find({ projectId: main }).sort({ sequence: 1 }).lean();
    await stagesSvc.submitStage(cid, advance._id, { progressPercent: 100, photos: ['/p.webp'] });
    await stagesSvc.approveStage(advance._id, { actorRole: 'customer', actorId: uid });
    await stagesSvc.releaseStagePayout(advance._id, { method: 'UPI' });
    // 10% of the contractor's 30% of 400000, without GST. The commission rounds its tax share, so allow one paisa.
    const { profit } = await orders.getSupplyBoard('project', main);
    assert.ok(Math.abs(profit.commission - 12000) < 0.011 && Math.abs(profit.profit - 58500) < 0.011, JSON.stringify(profit));
  });

  await check('two people ordering the same material at once: only one order is made', async () => {
    const id = await newProject();
    const results = await Promise.allSettled([near, far].map((s) => orders.createOrder('project', id, order(s, [item(CEMENT, 500, 350)]))));
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1, results.map((r) => r.reason?.message).join(' | '));
    assert.equal(await SupplierOrder.countDocuments({ sourceId: id }), 1);
  });

  await check('warnings: unpaid customer, thin margin, and both can be tuned', async () => {
    const id = await newProject({ fund: false });
    await orders.createOrder('project', id, order(near, [item(CEMENT, 500, 390)]));
    assert.match((await orders.getSupplyBoard('project', id)).warnings.join(), /has paid ₹0/);
    await setSupplySettings(settingsDto.validateMaterialSupplyMoneyDto({ fundedWarningPercent: 0, minMarginPercent: 10 }));
    const { warnings } = await orders.getSupplyBoard('project', id);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /2.5% margin/);
    await setSupplySettings({ fundedWarningPercent: 100, minMarginPercent: 0 });
    assert.throws(() => settingsDto.validateUpdateSettingsDto({ materialSupply: { orderMessage: 'Hello' } }), /\{items\}/);
  });

  await check('cancelling: open orders block it, delivered material must be settled, the rest is refunded', async () => {
    const id = await newProject();
    const o = await orders.createOrder('project', id, order(near, [item(CEMENT, 500, 350)]));
    await orders.createOrder('project', id, order(far, [item(STEEL, 5, 55000)])); // stays a draft
    await orders.markSent(o._id);
    await assert.rejects(() => projects.cancelProject(id, 'Customer stopped'), /must be cancelled or received/);
    await orders.receiveByOffice(o._id, receipt([{ line: CEMENT, received: 250 }], { reason: 'Less than ordered' }));
    const material = await orders.cancellationMaterial(id);
    assert.equal(material.delivered, 118000); // 250 x 400 + 18%
    await assert.rejects(() => projects.cancelProject(id, 'Customer stopped'), /already on site/);
    await assert.rejects(() => projects.cancelProject(id, 'Customer stopped', null, { materialKept: 118001 }), /Keep between/);
    await projects.cancelProject(id, 'Customer stopped', null, { materialKept: 118000 });
    const p = await ConstructionProject.findById(id).lean();
    assert.deepEqual([p.status, p.releasedAmount, p.refundedAmount, round2(p.fundedAmount - p.releasedAmount - p.refundedAmount)], ['cancelled', 118000, 944000, 0]);
    assert.equal((await projects.reconcileProjectMoney(id)).inSync, true);
    // Opening the project afterwards recalculates its totals from the stages: the kept money must survive that.
    await projects.getProjectForCustomer(uid, id);
    assert.equal((await projects.reconcileProjectMoney(id)).inSync, true);
    assert.equal(await SupplierOrder.countDocuments({ sourceId: id, status: 'cancelled' }), 1);
    await assert.rejects(() => orders.createOrder('project', id, order(near, [item(CEMENT, 1, 350)])), /under way/);
  });

  await check('a customer\'s material booking can be ordered from suppliers too', async () => {
    const booking = await MaterialRequest.create({
      customerId: customer._id, contact: { name: 'Orders Test', phone: '9990000001' }, delivery: { city: 'Indore', address: 'Home' },
      items: [{ materialId: new mongoose.Types.ObjectId(), name: 'OPC 53', brand: 'ACC', category: 'Cement', unit: 'bag', price: 420, quantity: 100, lineTotal: 42000 }],
      estimatedTotal: 42000, status: 'quoted',
    });
    const id = String(booking._id);
    await assert.rejects(() => orders.createOrder('material_request', id, order(near, [item(0, 100, 390)])), /under way/);
    await MaterialRequest.updateOne({ _id: id }, { status: 'accepted' });
    assert.equal((await orders.listSupplierChoices('material_request', id))[0].sells, 1);
    await orders.createOrder('material_request', id, order(near, [item(0, 100, 390)]));
    // The customer's 42000 is all-in, so the supplier's GST counts as cost: 39000 + 18% = 46020.
    assert.equal((await orders.getSupplyBoard('material_request', id)).profit.margin, -4020);
  });

  await check('recipes: a draft changes nothing; a checked one turns the work into cement and steel, on both sides', async () => {
    const quotes = await import(`${C}/services/quotation.service.js`);
    const { validateRecipeListDto } = await import(`${C}/validators/quotation.validator.js`);
    const { ConstructionQuoteItem } = await import(`${C}/models/constructionQuoteItem.model.js`);
    const base = { group: 'S', costType: 'composite', unit: 'sq.ft', status: 'active', segments: [] };
    const slab = await quotes.createQuoteItem({ ...base, name: 'Slab', rate: 270, labourRate: 65 });
    const wall = await quotes.createQuoteItem({ ...base, name: 'Wall', rate: 100, labourRate: 20 });
    const row = (item, name, unit, quantity, rate) => ({ item, name, unit, quantity, rate, category: name });
    const list = [row('Slab', 'Cement', 'bag', 0.1, 400), row('slab', 'Steel', 'kg', 1, 60), row('Wall', 'Cement', 'bag', 0.02, 400), row('Wall', 'Brick', 'nos', 5, 9)];
    const load = (rows) => quotes.importRecipes(validateRecipeListDto({ rows }));
    await assert.rejects(() => load([...list, row('Rooof', 'Cement', 'bag', 1, 1)]), /Not on the rate card.*Rooof/);
    assert.throws(() => validateRecipeListDto({ rows: [list[0], list[0]] }), /twice/);
    assert.deepEqual(await load(list), { saved: 2, kept: 0 });

    const build = async (by) => {
      const _id = new mongoose.Types.ObjectId();
      await PackageRequest.collection.insertOne({
        _id, customerId: customer._id, status: 'contacted', package: { name: 'G', segment: 'residential', packageId: new mongoose.Types.ObjectId() }, site: { address: 'P', city: 'Indore', area: 'V', totalBuiltUpArea: 1, floors: 1 },
        contact: { name: 'O', phone: '9990000001' }, payment: { status: 'not_required' }, assignedContractorId: contractor._id, offers: [{ contractorId: contractor._id, status: 'accepted' }], visit: { stage: 'report_submitted' }, contract: { status: 'none' }, createdAt: new Date(),
      });
      const half = (card, costType, rate, suppliedBy, quantity) => ({ itemId: String(card._id), description: `${card.name} – ${costType}`, costType, rate, suppliedBy, quantity, unit: 'sq.ft' });
      await visit.sendContract(String(_id), {
        lineItems: [half(slab, 'material', 205, by, 1000), half(slab, 'labour', 65, 'contractor', 1000), half(wall, 'material', 80, by, 500), half(wall, 'labour', 20, 'contractor', 500)],
        stages: [{ name: 'All', percentage: 100, isAdvance: true }], gstPercent: 18, contingencyPercent: 0, discountPercent: 0, durationDays: 9, scope: '', terms: 'T', validDays: 7,
      });
      await visit.confirmContractByContractor(cid, String(_id));
      return { id: String(_id), project: (await visit.acceptContract(uid, String(_id), {})).project.id };
    };
    const names = (rows) => rows.map((l) => `${l.quantity} ${l.unit} ${l.name || l.description}`);
    const draft = await build('company');
    assert.deepEqual(names((await orders.getSupplyBoard('project', draft.project)).lines), ['1000 sq.ft Slab – material', '500 sq.ft Wall – material']);

    await quotes.updateQuoteItem(slab._id, { recipeChecked: true });
    await quotes.updateQuoteItem(wall._id, { recipeChecked: true });
    // The draft project keeps what it was sold with.
    assert.equal((await orders.getSupplyBoard('project', draft.project)).lines.length, 2);

    await settingsSvc.updateSettings({ materialSupply: { recipeWastagePercent: 5, rules: [{ segment: 'residential', companyEnabled: true, customerEnabled: true, defaultSupplier: 'company' }] } });
    const { project } = await build('company');
    const board = await orders.getSupplyBoard('project', project);
    // Cement: (1000 x 0.1 + 500 x 0.02) + 5% = 115.5, and bags are whole.
    assert.deepEqual(names(board.lines), ['116 bag Cement', '1050 kg Steel', '2625 nos Brick']);
    assert.ok(Math.abs(board.lines.reduce((s, l) => s + l.sell, 0) - 245000) < 0.05, 'the material money was not fully shared out');
    const cement = await suppliers.createSupplier(dto.validateCreateSupplierDto({ businessName: 'Only Cement', phone: '9990007001', categories: ['Cement'] }));
    // Both cement shops are matched on the recipe's cement, so both come before the shops that sell none of it.
    const choices = await orders.listSupplierChoices('project', project);
    const sells = (name) => choices.find((c) => c.name === name).sells;
    assert.deepEqual([sells('Near Cement'), sells('Only Cement')], [1, 1]);
    assert.ok(choices.every((c, i) => !i || choices[i - 1].sells >= c.sells), 'best match first');
    const made = await orders.createOrder('project', project, order(cement, [item(board.lines[0].line, 100, 390)]));
    assert.match((await orders.getOrder(made._id)).message, /Cement: 100 bag/);
    await orders.markSent(made._id);
    await orders.receiveByOffice(made._id, receipt([{ line: board.lines[0].line, received: 100 }]));
    assert.deepEqual((await orders.getContractorMaterials(cid, project)).lines.map((l) => l.received), [100, 0, 0]);
    const settle = (await orders.cancellationMaterial(project)).delivered;
    assert.equal(settle, 0, 'nothing was funded, so nothing can be kept');

    const own = await build('customer');
    const view = await visit.getCustomerRequest(uid, own.id);
    assert.deepEqual(names(view.contract.customerMaterials), ['116 bag Cement', '1050 kg Steel', '2625 nos Brick']);
    for (const seen of [view.contract, (await visit.getContractorRequestDetail(cid, own.id)).contract]) assert.ok(!/"needs"|"sell"/.test(JSON.stringify(seen)));

    // Changing a quantity, or what one unit means, takes the tick away; an import never overwrites a checked one.
    assert.deepEqual(await load(list), { saved: 0, kept: 2 });
    const tick = async (id) => (await ConstructionQuoteItem.findById(id).lean()).recipeChecked;
    await quotes.updateQuoteItem(slab._id, { recipe: [{ name: 'Cement', category: '', unit: 'bag', quantity: 0.2, rate: 400 }] });
    assert.equal(await tick(slab._id), false);
    await quotes.updateQuoteItem(wall._id, { rate: 101 });
    assert.equal(await tick(wall._id), true);
    await quotes.updateQuoteItem(wall._id, { unit: 'cu.ft' });
    assert.equal(await tick(wall._id), false);
  });

  await check('a supplier with unfinished orders cannot be deleted; a switched-off one cannot be ordered from', async () => {
    await assert.rejects(() => suppliers.deleteSupplier(near._id), /unfinished order/);
    await suppliers.updateSupplier(near._id, dto.validateUpdateSupplierDto({ isActive: false }));
    const id = await newProject({ fund: false });
    await assert.rejects(() => orders.createOrder('project', id, order(near, [item(CEMENT, 1, 350)])), /switched off/);
  });

  console.log(`\nSUMMARY: PASSED: ${passed}  FAILED: ${failed}`);
  if (failed) process.exitCode = 1;
} finally {
  await new Promise((r) => { setTimeout(r, 500); }); // let best-effort notifications finish
  await mongoose.connection.db?.dropDatabase().catch(() => {});
  await mongoose.disconnect();
}
process.exit(process.exitCode || 0);
