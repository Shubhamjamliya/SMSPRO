/**
 * Checks a customer's material booking going to nearby suppliers: who is asked, rounds and lapses,
 * choosing, orders after the customer accepts, a supplier backing out, payments and what each side sees.
 *
 * Seeds its own data, so it refuses anything but a local test database, which it drops at the end:
 *   MONGODB_URI="mongodb://127.0.0.1:27099/bookings_test?directConnection=true" \
 *     node scripts/verify-construction-supplier-bookings.js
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
const { MaterialRequest } = await import(`${C}/models/materialRequest.model.js`);
const { SupplierEnquiry } = await import(`${C}/models/supplierEnquiry.model.js`);
const { SupplierOrder } = await import(`${C}/models/supplierOrder.model.js`);
const { ConstructionMaterial } = await import(`${C}/models/constructionMaterial.model.js`);
await import('../src/core/admin/admin.model.js');
await import('../src/core/notifications/models/notification.model.js');
const materials = await import(`${C}/services/material.service.js`);
const suppliers = await import(`${C}/services/supplier.service.js`);
const orders = await import(`${C}/services/supplierOrder.service.js`);
const dispatch = await import(`${C}/services/supplierDispatch.service.js`);
const settingsSvc = await import(`${C}/services/settings.service.js`);
const { setSupplySettings } = await import(`${C}/services/materialSupply.service.js`);
const { validateMaterialRequestDto, validateSendQuotationDto } = await import(`${C}/validators/material.validator.js`);
const dto = await import(`${C}/validators/supplier.validator.js`);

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
const until = async (test, what) => {
  for (let i = 0; i < 60; i += 1) {
    if (await test()) return;
    await new Promise((r) => { setTimeout(r, 50); });
  }
  throw new Error(`never happened: ${what}`);
};

try {
  await mongoose.connect(uri);
  await mongoose.connection.db.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.createCollection().then(() => m.createIndexes()).catch(() => {})));

  const [cement, steel] = await ConstructionMaterial.create([
    { name: 'OPC 53', category: 'Cement', price: 420, unit: 'bag' }, { name: 'TMT 12', category: 'Steel', price: 65, unit: 'kg' },
  ]);
  const add = (businessName, phone, categories, lat, extra = {}) => suppliers.createSupplier(dto.validateCreateSupplierDto({
    businessName, phone, categories, deliveryRadiusKm: 50, baseLocation: { address: 'x', city: 'Indore', pincode: '452010', lat, lng: 75.85 }, ...extra,
  }));
  // About 1, 2 and 3 km from the site; the last is about 60 km away.
  const cementA = await add('Cement A', '9990000011', ['Cement'], 22.729);
  const cementB = await add('Cement B', '9990000012', ['Cement'], 22.738);
  const steelA = await add('Steel A', '9990000013', ['Steel'], 22.747);
  await add('Too Far', '9990000014', ['Cement', 'Steel'], 23.26);
  await add('Next Door Only', '9990000015', ['Cement'], 22.75, { deliveryRadiusKm: 1 });
  const uid = String(new mongoose.Types.ObjectId());

  const book = async (extra = {}) => {
    const made = await materials.createMaterialRequest(uid, validateMaterialRequestDto({
      contact: { name: 'Asha Customer', phone: '9876543210' },
      delivery: { city: 'Indore', address: '12 Secret Street', pincode: '452010', lat: 22.72, lng: 75.85, ...extra },
      items: [{ materialId: String(cement._id), quantity: 100 }, { materialId: String(steel._id), quantity: 1000 }],
    }));
    return String(made._id);
  };
  const stateOf = async (id) => (await MaterialRequest.findById(id).lean()).sourcing.state;
  const asked = (id) => SupplierEnquiry.find({ requestId: id }).sort({ distanceKm: 1 }).lean();
  const mine = async (id, supplier) => String((await SupplierEnquiry.findOne({ requestId: id, supplierId: supplier._id }))._id);
  const price = async (id, supplier, line, rate, extra = {}) => dispatch.replyAsSupplier(String(supplier._id), await mine(id, supplier), dto.validateEnquiryReplyDto({ items: [{ line, available: true, rate }], transportCharge: 500, ...extra }));
  const [CEMENT, STEEL] = [0, 1];
  const quote = (id, plan, extra = {}) => materials.sendMaterialQuotation(id, validateSendQuotationDto({ transportCharge: 1000, plan, ...extra }));
  const pick = (line, supplier) => ({ line, supplierId: String(supplier._id) });

  await check('switched off: nobody is asked, and the booking works by hand as before', async () => {
    const id = await book();
    await new Promise((r) => { setTimeout(r, 200); });
    assert.equal((await asked(id)).length, 0);
    await materials.sendMaterialQuotation(id, validateSendQuotationDto({ transportCharge: 100 }));
    await materials.acceptMaterialQuotation(uid, id, {});
    assert.equal(await SupplierOrder.countDocuments({ sourceId: id }), 0);
    await materials.dispatchMaterialRequest(id, { trackingNote: '' });
    await materials.deliverMaterialRequest(id, { trackingNote: '' });
  });

  await settingsSvc.updateSettings({ materialSupply: { sendBookingsToSuppliers: true, supplierSearchKm: 10, suppliersPerRound: 1, supplierRounds: 2 } });

  let id;
  await check('the nearest supplier of each item is asked, and learns nothing about the customer', async () => {
    id = await book();
    await until(async () => (await asked(id)).length === 2, 'two suppliers asked');
    const rows = await asked(id);
    assert.deepEqual(rows.map((e) => e.supplier.name), ['Cement A', 'Steel A']);
    assert.deepEqual(rows.map((e) => e.items.map((i) => i.line)), [[CEMENT], [STEEL]]);
    const seen = await dispatch.listOwnEnquiries(String(cementA._id));
    assert.equal(seen.length, 1);
    assert.ok(!/Asha|9876543210|Secret|420|42000|TMT|requestId/.test(JSON.stringify(seen)), JSON.stringify(seen));
    await assert.rejects(async () => dispatch.getOwnEnquiry(String(steelA._id), await mine(id, cementA)), /not found/);
  });

  await check('"not available" brings in the next supplier; answers in means the office is told it is ready', async () => {
    await dispatch.replyAsSupplier(String(cementA._id), await mine(id, cementA), dto.validateEnquiryReplyDto({ items: [{ line: CEMENT, available: false }], note: 'No stock' }));
    await price(id, steelA, STEEL, 60);
    assert.deepEqual((await asked(id)).map((e) => e.supplier.name), ['Cement A', 'Cement B', 'Steel A']);
    assert.equal(await stateOf(id), 'asking');
    await assert.rejects(() => price(id, cementB, CEMENT, 0), /price/i);
    await price(id, cementB, CEMENT, 400);
    assert.equal(await stateOf(id), 'ready');
    await price(id, cementA, CEMENT, 390); // changed their mind: still welcome before the quotation goes out
    const { lines } = await dispatch.getSourcing(id);
    assert.deepEqual(lines[CEMENT].offers.map((o) => [o.supplierName, o.rate]), [['Cement A', 390], ['Cement B', 400]]);
  });

  await check('the plan is checked against real answers, and prices lock once the customer has a quotation', async () => {
    await assert.rejects(() => quote(id, [pick(STEEL, cementA)]), /has not given a price/);
    await assert.rejects(() => quote(id, [pick(CEMENT, cementA), pick(CEMENT, cementB)]), /only go to one/);
    await quote(id, [pick(CEMENT, cementA), pick(STEEL, steelA)]);
    await assert.rejects(() => price(id, cementA, CEMENT, 500), /closed for prices/);
    const view = await materials.getCustomerMaterialRequest(uid, id);
    assert.ok(!/sourcing|supplierId|Cement A|supplyVersion|390/.test(JSON.stringify(view)), 'supplier details reached the customer');
  });

  await check('accepted: each chosen supplier gets an order at their own price, the other is told it is closed', async () => {
    await materials.acceptMaterialQuotation(uid, id, {});
    const made = await SupplierOrder.find({ sourceId: id }).sort({ createdAt: 1 }).lean();
    assert.deepEqual(made.map((o) => [o.supplier.name, o.status, o.total]), [['Cement A', 'sent', 39500], ['Steel A', 'sent', 60500]]);
    assert.equal((await SupplierEnquiry.findOne({ requestId: id, supplierId: cementB._id })).status, 'closed');
    const { profit } = await orders.getSupplyBoard('material_request', id);
    assert.deepEqual([profit.charged, profit.bought, profit.margin], [108000, 100000, 8000]);
  });

  await check('a supplier backs out: the next best price gets the order', async () => {
    const order = await SupplierOrder.findOne({ sourceId: id, supplierId: cementA._id }).lean();
    await orders.rejectAsSupplier({ id: String(cementA._id), name: 'Cement A' }, String(order._id), 'Truck broke down');
    const next = await SupplierOrder.findOne({ sourceId: id, supplierId: cementB._id }).lean();
    assert.deepEqual([next.status, next.subtotal], ['sent', 40000]);
  });

  await check('on the way with the first order, delivered only with the last', async () => {
    const [cementOrder, steelOrder] = await Promise.all([cementB, steelA].map((s) => SupplierOrder.findOne({ sourceId: id, supplierId: s._id }).lean()));
    const as = (s, name) => ({ id: String(s._id), name });
    await orders.acceptAsSupplier(as(cementB, 'Cement B'), String(cementOrder._id));
    await orders.dispatchAsSupplier(as(cementB, 'Cement B'), String(cementOrder._id), 'MP09');
    const status = async () => (await MaterialRequest.findById(id).lean()).status;
    assert.equal(await status(), 'dispatched');
    await assert.rejects(() => materials.cancelMaterialRequest(id, { reason: 'x' }), /Cancel or receive/);
    await orders.receiveByOffice(String(cementOrder._id), dto.validateReceiptDto({ items: [{ line: CEMENT, received: 100 }] }));
    assert.equal(await status(), 'dispatched');
    await orders.receiveByOffice(String(steelOrder._id), dto.validateReceiptDto({ items: [{ line: STEEL, received: 1000 }] }));
    assert.equal(await status(), 'delivered');
  });

  await check('time runs out: next round, then the office; two sweeps at once ask nobody twice', async () => {
    const late = await book();
    await until(async () => (await asked(late)).length === 2, 'first round');
    const lapse = () => SupplierEnquiry.updateMany({ requestId: late, status: 'asked' }, { expiresAt: new Date(0) });
    await lapse();
    await Promise.all(Array.from({ length: 8 }, () => dispatch.expireEnquiries()));
    const rows = await asked(late);
    assert.deepEqual(rows.map((e) => [e.supplier.name, e.status]), [['Cement A', 'expired'], ['Cement B', 'asked'], ['Steel A', 'expired']]);
    assert.equal(await stateOf(late), 'asking');
    await lapse();
    await dispatch.expireEnquiries();
    assert.equal(await stateOf(late), 'none');
    await price(late, steelA, STEEL, 61); // late, but better than nothing
    assert.equal(await stateOf(late), 'ready');
    await assert.rejects(() => dispatch.askMoreSuppliers(late), /no other supplier/);
  });

  await check('a round cut off halfway is picked up again', async () => {
    const cut = await book();
    await until(async () => (await asked(cut)).length === 2 && (await stateOf(cut)) === 'asking', 'first round');
    await SupplierEnquiry.updateMany({ requestId: cut }, { status: 'declined' });
    const setState = (updatedAt) => MaterialRequest.collection.updateOne({ _id: new mongoose.Types.ObjectId(cut) }, { $set: { 'sourcing.state': 'sending', updatedAt } });
    await setState(new Date());
    await dispatch.expireEnquiries();
    assert.equal(await stateOf(cut), 'sending', 'a round still going out was interrupted');
    await setState(new Date(Date.now() - 180000));
    await dispatch.expireEnquiries();
    assert.deepEqual([await stateOf(cut), (await asked(cut)).some((e) => e.supplier.name === 'Cement B' && e.status === 'asked')], ['asking', true]);
  });

  await check('nobody nearby: the office is told, and it still works by hand', async () => {
    const away = await book({ city: 'Bhopal', pincode: '462001', lat: 24.5, lng: 77.4 });
    await until(async () => (await stateOf(away)) === 'none', 'handed to the office');
    assert.equal((await asked(away)).length, 0);
    await materials.sendMaterialQuotation(away, validateSendQuotationDto({}));
    await materials.acceptMaterialQuotation(uid, away, {});
  });

  await check('no pin: the same city is near enough', async () => {
    const plain = await book({ lat: undefined, lng: undefined });
    await until(async () => (await asked(plain)).length >= 2, 'asked by city');
    assert.ok((await asked(plain)).every((e) => e.distanceKm === null));
    await materials.cancelMaterialRequest(plain, { reason: 'Not needed' });
    await until(async () => (await asked(plain)).every((e) => e.status === 'closed'), 'enquiries closed');
  });

  await check('advance: orders wait for it, payments are capped and can be struck out, the customer sees what is due', async () => {
    await setSupplySettings({ bookingAdvancePercent: 50 });
    const b = await book();
    await until(async () => (await asked(b)).length === 2, 'asked');
    await price(b, cementA, CEMENT, 390);
    await dispatch.replyByOffice(await mine(b, steelA), dto.validateEnquiryReplyDto({ items: [{ line: STEEL, available: true, rate: 60 }] }));
    await quote(b, [pick(CEMENT, cementA), pick(STEEL, steelA)]);
    const pay = (amount) => materials.addBookingPayment(b, dto.validatePaymentDto({ amount, method: 'UPI' }));
    await assert.rejects(() => pay(100), /once the customer has accepted/);
    await setSupplySettings({ bookingAdvancePercent: 0 }); // a later change must not reach this booking
    await materials.acceptMaterialQuotation(uid, b, {});
    const statuses = async () => (await SupplierOrder.find({ sourceId: b }).lean()).map((o) => o.status);
    assert.deepEqual(await statuses(), ['draft', 'draft']);
    await pay(50000);
    assert.deepEqual(await statuses(), ['draft', 'draft']);
    const view = await materials.getCustomerMaterialRequest(uid, b);
    assert.deepEqual([view.money.total, view.money.paid, view.money.due, view.money.advanceDue], [108000, 50000, 58000, 4000]);
    await pay(4000);
    assert.deepEqual(await statuses(), ['sent', 'sent']);
    await assert.rejects(() => pay(54001), /still to be paid/);
    const twice = await Promise.allSettled([pay(54000), pay(54000)]);
    assert.equal(twice.filter((r) => r.status === 'fulfilled').length, 1);
    const row = await MaterialRequest.findById(b).lean();
    const after = await materials.voidBookingPayment(b, String(row.payments[0]._id), 'Wrong booking');
    assert.equal((await materials.getCustomerMaterialRequest(uid, b)).money.due, 50000);
    assert.equal(after.payments.length, 3);
  });

  await check('backing out when the next price would lose money: it waits for the office', async () => {
    const b = await book();
    await until(async () => (await asked(b)).length === 2, 'asked');
    await price(b, cementA, CEMENT, 390);
    await price(b, steelA, STEEL, 60);
    await settingsSvc.updateSettings({ materialSupply: { suppliersPerRound: 5 } });
    await SupplierEnquiry.create({
      requestId: b, supplierId: cementB._id, supplier: { name: 'Cement B' }, area: 'Indore', items: [{ line: CEMENT, name: 'OPC 53', unit: 'bag', quantity: 100 }], expiresAt: new Date(), status: 'asked',
    });
    await price(b, cementB, CEMENT, 450);
    await quote(b, [pick(CEMENT, cementA), pick(STEEL, steelA)]);
    await materials.acceptMaterialQuotation(uid, b, {});
    const first = await SupplierOrder.findOne({ sourceId: b, supplierId: cementA._id }).lean();
    await orders.stopOrder(String(first._id), 'rejected', 'Told us by phone');
    const next = await SupplierOrder.findOne({ sourceId: b, supplierId: cementB._id }).lean();
    assert.deepEqual([next.status, next.subtotal], ['draft', 45000]);
  });

  // ---------- suppliers' own price lists ----------
  const priceSvc = await import(`${C}/services/supplierPrice.service.js`);
  const { SupplierPrice } = await import(`${C}/models/supplierPrice.model.js`);
  const { validateUpdateSettingsDto, validateMaterialSupplyMoneyDto } = await import(`${C}/validators/settings.validator.js`);
  const [A, S] = [String(cementA._id), String(steelA._id)];
  const list = (who, material, rate) => priceSvc.saveOwnPrices(who, dto.validateOwnPricesDto({ items: [{ materialId: String(material._id), rate }] }));
  const own = async (who, material) => (await priceSvc.listOwnPrices(who)).items.find((i) => i.materialId === String(material._id));
  const waiting = async () => (await priceSvc.listForOffice('waiting')).prices;
  const decide = (rows, approve = true, reason = '') => priceSvc.decidePrices(dto.validatePriceDecisionDto({ items: rows.map((r) => ({ id: r.id, rate: r.rate })), approve, reason }));
  const usable = async () => (await priceSvc.usablePrices([A], [cement._id])).get(A)?.get(String(cement._id)) || null;
  const setList = (patch) => settingsSvc.updateSettings({ materialSupply: patch });

  await check('price list off: nothing can be sent, and a booking is asked for as before', async () => {
    assert.deepEqual(await priceSvc.listOwnPrices(A), { on: false, items: [] });
    await assert.rejects(() => list(A, cement, 390), /not in use/);
    assert.throws(() => validateMaterialSupplyMoneyDto({ supplierPriceAutoPercent: 50 }));
    // Letting prices through unchecked is a money rule: the everyday route must not be able to set it.
    assert.deepEqual(validateUpdateSettingsDto({ materialSupply: { supplierPriceAutoPercent: 5 } }).materialSupply, {});
    await setList({ supplierPriceList: true, sendBookingsToSuppliers: false });
  });

  await check('a price waits, is not used, and shows the office its margin; the supplier never sees the customer price', async () => {
    await list(A, cement, 390);
    const mineNow = await own(A, cement);
    assert.deepEqual([mineNow.rate, mineNow.waitingRate, mineNow.inUse], [null, 390, false]);
    assert.ok(!JSON.stringify(await priceSvc.listOwnPrices(A)).includes('420'), 'customer price shown to the supplier');
    const [row] = await waiting();
    assert.deepEqual([row.supplier.name, row.oldRate, row.rate, row.customerPrice, row.marginPercent], ['Cement A', null, 390, 420, 7.1]);
    assert.equal((await usable()), null);
    await assert.rejects(() => list(A, steel, 50), /only price what you sell/);
    assert.throws(() => dto.validateOwnPricesDto({ items: [{ materialId: String(cement._id), rate: 0 }] }), /more than zero/);
    assert.throws(() => dto.validateOwnPricesDto({ items: [{ materialId: String(cement._id) }] }));
  });

  await check('the office approves only the price it saw; the old one stays in use while a new one waits', async () => {
    const [seen] = await waiting();
    await list(A, cement, 395);
    await assert.rejects(() => decide([seen]), /changed or removed/);
    await decide(await waiting());
    assert.deepEqual([(await own(A, cement)).rate, (await waiting()).length], [395, 0]);
    await list(A, cement, 410);
    assert.equal((await usable()).rate, 395);
    assert.throws(() => dto.validatePriceDecisionDto({ items: [{ id: seen.id, rate: 410 }], approve: false }), /Say why/);
    await decide(await waiting(), false, 'Too high');
    const after = await own(A, cement);
    assert.deepEqual([after.rate, after.waitingRate, after.rejected], [395, null, { rate: 410, reason: 'Too high' }]);
  });

  await check('small changes pass by themselves, but cannot creep past what a person approved', async () => {
    await setList({ supplierPriceAutoPercent: 2 });
    await list(A, cement, 400);
    assert.deepEqual([(await own(A, cement)).rate, (await waiting()).length], [400, 0]);
    // 405 is close to 400, but too far from the 395 a person approved.
    await list(A, cement, 405);
    assert.deepEqual([(await own(A, cement)).rate, (await own(A, cement)).waitingRate], [400, 405]);
    await list(A, cement, 400);
    assert.equal((await waiting()).length, 0, 'going back to the approved price needs nobody');
    await setList({ supplierPriceAutoPercent: 0 });
  });

  await check('a booking gets approved prices at once, even with asking switched off, and the order uses them', async () => {
    const b = await book();
    await until(async () => (await stateOf(b)) === 'ready', 'prices from the list');
    const rows = await asked(b);
    assert.deepEqual(rows.map((e) => [e.supplier.name, e.status, e.reply.byRole, e.reply.items[0].rate]), [['Cement A', 'answered', 'list', 400]]);
    assert.equal((await dispatch.getSourcing(b)).lines[CEMENT].offers[0].fromList, true);
    // The office may still ask the others, also for the item that has a list price.
    await setList({ suppliersPerRound: 5 });
    await dispatch.askMoreSuppliers(b);
    const names = (await asked(b)).filter((e) => e.status === 'asked').map((e) => e.supplier.name);
    assert.ok(names.includes('Cement B') && names.includes('Steel A'), names.join());
    // A later change of the list does not move a booking already answered.
    await list(A, cement, 380);
    await decide(await waiting());
    await quote(b, [pick(CEMENT, cementA)]);
    await materials.acceptMaterialQuotation(uid, b, {});
    assert.equal((await SupplierOrder.findOne({ sourceId: b, supplierId: cementA._id }).lean()).subtotal, 40000);
  });

  await check('an old price is not used until confirmed; the supplier is reminded once', async () => {
    await SupplierPrice.updateMany({}, { $set: { confirmedAt: new Date(Date.now() - 8 * 86400000) } });
    assert.equal((await own(A, cement)).inUse, false);
    assert.equal((await usable()), null);
    const runs = await Promise.all([priceSvc.remindOldPrices(), priceSvc.remindOldPrices()]);
    assert.equal(runs[0].reminded + runs[1].reminded, 1);
    await priceSvc.confirmOwnPrices(A);
    assert.equal((await own(A, cement)).inUse, true);
    assert.equal((await priceSvc.remindOldPrices()).reminded, 0);
  });

  await check('stopped by the office, or taken off by the supplier: not used any more', async () => {
    const [row] = (await priceSvc.listForOffice('approved')).prices;
    await priceSvc.stopPrice(row.id, 'Shop closed for repairs');
    const after = await own(A, cement);
    assert.deepEqual([after.rate, after.rejected.reason], [null, 'Shop closed for repairs']);
    assert.equal((await usable()), null);
    await list(S, steel, 60);
    await decide(await waiting());
    await list(S, steel, null);
    assert.equal(await SupplierPrice.countDocuments({ supplierId: S }), 0);
    await list(A, cement, 390);
    await decide(await waiting());
    await setList({ supplierPriceList: false });
    assert.equal((await usable()), null, 'used while switched off');
  });

  await check('office buying price: stands in for a missing, rejected or old price, never for an approved one', async () => {
    const { validateUpdateMaterialDto } = await import(`${C}/validators/material.validator.js`);
    const setOffice = (material, buyingPrice) => materials.updateMaterial(String(material._id), validateUpdateMaterialDto({ buyingPrice }));
    await setList({ supplierPriceList: true, sendBookingsToSuppliers: false });
    await SupplierPrice.deleteMany({});
    assert.throws(() => validateUpdateMaterialDto({ buyingPrice: 0 }), /more than zero/);
    await setOffice(cement, 380);
    assert.deepEqual(await usable(), { rate: 380, office: true });
    await list(A, cement, 390);
    assert.equal((await usable()).rate, 380, 'waiting');
    await decide(await waiting(), false, 'Too high');
    assert.equal((await usable()).rate, 380, 'rejected');
    await list(A, cement, 385);
    await decide(await waiting());
    assert.deepEqual(await usable(), { rate: 385, office: false });
    await list(A, cement, 399);
    await decide(await waiting(), false, 'Too high');
    assert.equal((await usable()).rate, 385, 'an older approved price stays');
    await SupplierPrice.updateMany({}, { $set: { confirmedAt: new Date(Date.now() - 8 * 86400000) } });
    assert.equal((await usable()).rate, 380, 'too old');
    const seen = await own(A, cement);
    assert.deepEqual([seen.officeRate, seen.inUse], [380, false]);
    // Nobody but the office and suppliers may ever receive it.
    for (const view of [await materials.listCustomerMaterials(), await ConstructionMaterial.find().lean()]) assert.ok(!JSON.stringify(view).includes('buyingPrice'));
    assert.equal((await materials.listMaterials()).find((m) => m.name === 'OPC 53').buyingPrice, 380);
    await materials.updateMaterial(String(cement._id), validateUpdateMaterialDto({ price: 425 }));
    assert.equal((await usable()).rate, 380, 'lost when something else was edited');
    await materials.updateMaterial(String(cement._id), validateUpdateMaterialDto({ price: 420 }));
  });

  await check('office price on a booking: shown as not confirmed, the supplier may agree or change it, and the order uses it', async () => {
    const b = await book();
    await until(async () => (await stateOf(b)) === 'ready', 'office price filled in');
    const offers = async () => (await dispatch.getSourcing(b)).lines[CEMENT].offers;
    assert.ok((await offers()).every((o) => o.rate === 380 && o.officePrice));
    assert.equal((await dispatch.getOwnEnquiry(A, await mine(b, cementA))).reply.officePrice, true);
    await dispatch.askMoreSuppliers(b);
    await price(b, cementB, CEMENT, 380, { transportCharge: 0 });
    assert.deepEqual((await offers()).map((o) => [o.supplierName, o.officePrice]).slice(0, 2), [['Cement B', false], ['Cement A', true]]);
    await quote(b, [pick(CEMENT, cementA)]);
    await materials.acceptMaterialQuotation(uid, b, {});
    const order = await SupplierOrder.findOne({ sourceId: b, supplierId: cementA._id }).lean();
    assert.equal(order.subtotal, 38000);
    // They never agreed to it, so they can still say no and the next one gets it.
    await orders.rejectAsSupplier({ id: A, name: 'Cement A' }, String(order._id), 'Too low');
    assert.equal((await SupplierOrder.findOne({ sourceId: b, supplierId: cementB._id }).lean()).subtotal, 38000);
  });

  console.log(`\nSUMMARY: PASSED: ${passed}  FAILED: ${failed}`);
  if (failed) process.exitCode = 1;
} finally {
  await new Promise((r) => { setTimeout(r, 500); }); // let best-effort notifications finish
  await mongoose.connection.db?.dropDatabase().catch(() => {});
  await mongoose.disconnect();
}
process.exit(process.exitCode || 0);
