/**
 * Checks fixed-price material bookings given to the first supplier who accepts: when a fixed price is
 * offered at all, that two suppliers can never both get the same item, that nothing goes out before the
 * advance, and that everything nobody takes comes back to the office.
 *
 * Seeds its own data, so it only runs against an EMPTY-able local database and refuses anything else:
 *   MONGODB_URI="mongodb://127.0.0.1:27099/first_test?directConnection=true" \
 *     node scripts/verify-construction-first-accept.js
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
const { ConstructionMaterial } = await import(`${C}/models/constructionMaterial.model.js`);
const { MaterialRequest } = await import(`${C}/models/materialRequest.model.js`);
const { SupplierOrder } = await import(`${C}/models/supplierOrder.model.js`);
const { SupplierOffer } = await import(`${C}/models/supplierOffer.model.js`);
const { SupplierPrice } = await import(`${C}/models/supplierPrice.model.js`);
const { SupplierEnquiry } = await import(`${C}/models/supplierEnquiry.model.js`);
const suppliers = await import(`${C}/services/supplier.service.js`);
const orders = await import(`${C}/services/supplierOrder.service.js`);
const materials = await import(`${C}/services/material.service.js`);
const first = await import(`${C}/services/firstAccept.service.js`);
const settingsSvc = await import(`${C}/services/settings.service.js`);
const dto = await import(`${C}/validators/supplier.validator.js`);
const { validateMaterialRequestDto, validateBasketDto } = await import(`${C}/validators/material.validator.js`);
const { validateUpdateSettingsDto } = await import(`${C}/validators/settings.validator.js`);

let passed = 0;
let failed = 0;
const check = async (name, fn) => {
  try {
    await fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL  ${name}: ${err?.stack?.split('\n').slice(0, 6).join('\n') || err}`);
  }
};
const until = async (test, what) => {
  for (let i = 0; i < 80; i += 1) {
    if (await test()) return;
    await new Promise((r) => { setTimeout(r, 50); });
  }
  throw new Error(`never happened: ${what}`);
};
const setSupply = (materialSupply) => settingsSvc.updateSettings({ materialSupply });

try {
  await mongoose.connect(uri);
  await mongoose.connection.db.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.createCollection().then(() => m.createIndexes()).catch(() => {})));

  const [cement, steel] = await ConstructionMaterial.create([
    { name: 'OPC 53', category: 'Cement', price: 420, unit: 'bag' }, { name: 'TMT 12', category: 'Steel', price: 65, unit: 'kg' },
  ]);
  const add = async (businessName, phone, categories, prices, lat = 22.729) => {
    const made = await suppliers.createSupplier(dto.validateCreateSupplierDto({ businessName, phone, categories, deliveryRadiusKm: 50, baseLocation: { address: 'x', city: 'Indore', lat, lng: 75.85 } }));
    for (const [material, rate] of prices) {
      await SupplierPrice.create({ supplierId: made._id, materialId: material._id, approvedRate: rate, checkedRate: rate, approvedAt: new Date(), confirmedAt: new Date() });
    }
    return { id: String(made._id), name: businessName };
  };
  const a = await add('Shop A', '9990000011', ['Cement'], [[cement, 390]]);
  const b = await add('Shop B', '9990000012', ['Cement', 'Steel'], [[cement, 395], [steel, 60]]);
  const dear = await add('Dear Shop', '9990000013', ['Cement', 'Steel'], [[cement, 419], [steel, 64]]);
  const far = await add('Far Shop', '9990000014', ['Cement', 'Steel'], [[cement, 300], [steel, 40]], 23.5);
  await add('No Price', '9990000015', ['Cement', 'Steel'], []);
  const uid = String(new mongoose.Types.ObjectId());
  const site = { city: 'Indore', address: '12 Secret Street', pincode: '452010', lat: 22.72, lng: 75.85 };
  const both = [{ materialId: String(cement._id), quantity: 100 }, { materialId: String(steel._id), quantity: 1000 }];
  const onlyCement = [both[0]];
  const basket = (items = both, delivery = site) => first.checkBasket(validateBasketDto({ delivery, items }));
  const book = async (items = both, fixedTotal = null) => {
    const made = await materials.createMaterialRequest(uid, validateMaterialRequestDto({ contact: { name: 'Asha Customer', phone: '9876543210' }, delivery: site, items, fixedTotal }));
    return String(made._id);
  };
  const read = (id) => MaterialRequest.findById(id).lean();
  const state = async (id) => (await read(id)).sourcing.state;
  const offered = async (id) => { await until(async () => (await state(id)) === 'offering' && await SupplierOffer.exists({ requestId: id }), 'offers out'); return id; };
  const offerFor = async (who, id) => (await SupplierOffer.findOne({ requestId: id, supplierId: who.id }).sort({ round: -1 }).lean());
  const accept = async (who, id, lines) => first.acceptOffer(who, String((await offerFor(who, id))._id), lines);
  const live = (id) => SupplierOrder.find({ sourceId: id, status: { $nin: ['rejected', 'cancelled'] } }).lean();
  const [CEMENT, STEEL] = [0, 1];
  const FULL = 107000;

  await check('off, as it starts: never a fixed price, and nobody can force one', async () => {
    assert.deepEqual(await basket(), { fixedPrice: false, total: 0 });
    await assert.rejects(() => book(both, FULL), /just changed/);
    await setSupply(validateUpdateSettingsDto({ materialSupply: { firstAccept: true } }).materialSupply);
    assert.equal((await basket()).fixedPrice, false, 'needs price lists too');
    await setSupply({ supplierPriceList: true, minMarginPercent: 5, supplierSearchKm: 10 });
    assert.deepEqual(await basket(), { fixedPrice: true, total: FULL });
    assert.throws(() => validateUpdateSettingsDto({ materialSupply: { firstAcceptMinutes: 0 } }));
  });

  await check('a fixed price only where a nearby supplier leaves the margin, for every item, under the limit', async () => {
    assert.equal((await basket(both, { city: 'Bhopal', lat: 23.26, lng: 77.41 })).fixedPrice, false, 'nobody near');
    await setSupply({ firstAcceptMaxTotal: 100000 });
    assert.deepEqual([(await basket()).fixedPrice, (await basket(onlyCement)).fixedPrice], [false, true]);
    await setSupply({ firstAcceptMaxTotal: 0, minMarginPercent: 10 });
    assert.equal((await basket()).fixedPrice, false, 'nobody leaves 10%');
    await setSupply({ minMarginPercent: 5 });
    await assert.rejects(() => book(both, FULL - 1000), /just changed/, 'a made-up total');
    assert.equal(await MaterialRequest.countDocuments(), 0);
  });

  await check('booked at the shown price; offered to the right suppliers, who learn nothing about the customer', async () => {
    const id = await offered(await book(both, FULL));
    const request = await read(id);
    assert.deepEqual([request.status, request.quotation.status, request.quotation.grandTotal], ['accepted', 'accepted', FULL]);
    const rows = await SupplierOffer.find({ requestId: id }).lean();
    const who = rows.map((o) => [[a, b, dear, far].find((s) => s.id === String(o.supplierId))?.name, o.items.map((i) => [i.line, i.rate])]);
    assert.deepEqual(who.sort((x, y) => x[0].localeCompare(y[0])), [['Shop A', [[CEMENT, 390]]], ['Shop B', [[CEMENT, 395], [STEEL, 60]]]]);
    const [seen] = await first.listOffers(b.id);
    assert.equal(seen.total, 99500);
    assert.ok(!/Asha|Secret|98765|420|42000|107000/.test(JSON.stringify(seen)), 'customer or their price shown');
    assert.equal(await SupplierEnquiry.countDocuments({ requestId: id }), 0);
    const mine = await materials.getCustomerMaterialRequest(uid, id);
    assert.ok(!('sourcing' in mine));
    const theirs = String((await offerFor(b, id))._id);
    await assert.rejects(() => first.acceptOffer(a, theirs, [CEMENT]), /not found/, "somebody else's offer");
  });

  await check('ten at once: exactly one supplier gets it, and the others are told', async () => {
    for (let round = 0; round < 4; round += 1) {
      const id = await offered(await book(onlyCement, 42000));
      const tries = await Promise.allSettled([a, b, a, b, a, b, a, b, a, b].map((who) => accept(who, id, [CEMENT])));
      const won = tries.filter((t) => t.status === 'fulfilled');
      assert.equal(won.length, 1, `${won.length} winners`);
      const rows = await live(id);
      assert.deepEqual([rows.length, rows[0].status], [1, 'confirmed']);
      tries.filter((t) => t.status === 'rejected').forEach((t) => assert.match(t.reason.message, /faster|already have/));
      assert.equal(await state(id), 'taken');
      assert.equal(await SupplierOffer.countDocuments({ requestId: id, status: 'open' }), 0);
      assert.equal((await SupplierOffer.countDocuments({ requestId: id, status: 'won' })), 1);
    }
  });

  await check('items can go to different suppliers; an offer shrinks when part of it is taken', async () => {
    const id = await offered(await book(both, FULL));
    await accept(a, id, [CEMENT]);
    assert.equal(await state(id), 'offering');
    const left = (await first.listOffers(b.id)).find((o) => o.items.length === 1 && o.items[0].line === STEEL);
    assert.equal(left.total, 60000);
    await assert.rejects(() => accept(b, id, [CEMENT, STEEL]), /Still open: TMT 12/);
    await accept(b, id, [STEEL]);
    assert.deepEqual([(await live(id)).map((o) => o.subtotal).sort(), await state(id)], [[39000, 60000], 'taken']);
    const order = (await live(id)).find((o) => o.subtotal === 39000);
    assert.match((await orders.getOwnOrder(a.id, String(order._id))).address, /Secret Street/, 'the winner needs the address');
  });

  await check('with an advance: nobody is offered anything until it is paid, then once', async () => {
    await setSupply({ bookingAdvancePercent: 20 });
    const id = await book(onlyCement, 42000);
    await until(async () => (await state(id)) === 'waiting', 'waiting for the advance');
    const pay = (amount) => materials.addBookingPayment(id, { amount, paidAt: new Date(), method: 'UPI', reference: 'x' });
    await pay(5000);
    assert.equal(await SupplierOffer.countDocuments({ requestId: id }), 0);
    await pay(3400);
    assert.equal(await state(id), 'offering');
    const count = await SupplierOffer.countDocuments({ requestId: id });
    await Promise.all([first.offerBooking(id), first.offerBooking(id), pay(100)]);
    assert.equal(await SupplierOffer.countDocuments({ requestId: id }), count);
    await setSupply({ bookingAdvancePercent: 0 });
  });

  await check('nobody in time, or everybody says no: it comes to the office, who can offer it again or order by hand', async () => {
    const id = await offered(await book(onlyCement, 42000));
    await assert.rejects(() => first.offerAgain(id), /right now/);
    await MaterialRequest.updateOne({ _id: id }, { $set: { 'sourcing.offersUntil': new Date(Date.now() - 1000) } });
    await SupplierOffer.updateMany({ requestId: id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    await assert.rejects(() => accept(a, id, [CEMENT]), /time to accept/);
    const runs = await Promise.all([first.expireOffers(), first.expireOffers()]);
    assert.equal(runs[0] + runs[1], 1);
    assert.equal(await state(id), 'none');
    assert.equal((await first.offerAgain(id)).suppliers, 2);
    for (const who of [a, b]) await first.declineOffer(who, String((await offerFor(who, id))._id));
    assert.equal(await state(id), 'none', 'the office waits although everyone said no');
    await assert.rejects(() => first.offerAgain(id), /no other nearby supplier/);
    const byHand = await orders.createOrder('material_request', id, dto.validateOrderDto({ supplierId: dear.id, items: [{ line: CEMENT, quantity: 100, buyRate: 400 }] }));
    assert.equal(byHand.status, 'draft');
  });

  await check('the winner backs out: offered to the others, not to them again', async () => {
    const id = await offered(await book(onlyCement, 42000));
    const { orderId } = await accept(a, id, [CEMENT]);
    await orders.stopOrder(orderId, 'rejected', 'Truck broke down');
    await until(async () => (await state(id)) === 'offering', 'offered again');
    assert.equal((await offerFor(a, id)).status, 'backed_out');
    await accept(b, id, [CEMENT]);
    assert.deepEqual((await live(id)).map((o) => [o.supplier.name, o.subtotal]), [['Shop B', 39500]]);
  });

  await check('a cancelled booking cannot be accepted; delivery still finishes a booking', async () => {
    const gone = await offered(await book(onlyCement, 42000));
    await materials.cancelMaterialRequest(gone, { reason: 'Changed my mind' });
    await until(async () => (await offerFor(a, gone)).status === 'closed', 'offers closed');
    await assert.rejects(() => accept(a, gone, [CEMENT]), /cancelled/);
    assert.equal((await live(gone)).length, 0);
    const id = await offered(await book(onlyCement, 42000));
    const { orderId } = await accept(a, id, [CEMENT]);
    await orders.dispatchAsSupplier(a, orderId, 'MP09');
    await orders.receiveByOffice(orderId, dto.validateReceiptDto({ items: [{ line: CEMENT, received: 100 }] }));
    assert.equal((await read(id)).status, 'delivered');
  });

  await check('without a fixed price the booking is quoted by the office exactly as before', async () => {
    const id = await book(both);
    const request = await read(id);
    assert.deepEqual([request.status, request.sourcing.mode], ['new', '']);
    await assert.rejects(() => first.offerAgain(id), /not a first-to-accept/);
    assert.equal(await SupplierOffer.countDocuments({ requestId: id }), 0);
  });

  await check('paid online: offered only once paid in full, counted once, and found even if the app was closed', async () => {
    const pay = await import(`${C}/services/materialPayment.service.js`);
    const { config } = await import('../src/config/env.js');
    const { createHmac } = await import('node:crypto');
    Object.assign(config, { razorpayKeyId: 'rzp_test_x', razorpayKeySecret: 'secret' });
    const sign = (o, p) => createHmac('sha256', 'secret').update(`${o}|${p}`).digest('hex');
    const start = async (orderId, at = new Date()) => {
      const id = await book(onlyCement, 42000);
      await until(async () => (await state(id)) === 'waiting', 'waiting for the money');
      await MaterialRequest.updateOne({ _id: id }, { $push: { online: { orderId, amount: pay.amountToPay(await read(id)), at } } });
      return id;
    };
    const id = await start('order_1');
    assert.equal(pay.amountToPay(await read(id)), 42000);
    const good = { orderId: 'order_1', paymentId: 'pay_1', signature: sign('order_1', 'pay_1') };
    await assert.rejects(() => pay.confirmPayment(uid, id, { ...good, signature: 'x' }), /verification/);
    await assert.rejects(() => pay.confirmPayment(String(new mongoose.Types.ObjectId()), id, good), /not found/);
    assert.equal(await SupplierOffer.countDocuments({ requestId: id }), 0);
    await Promise.all([pay.confirmPayment(uid, id, good), pay.confirmPayment(uid, id, good), pay.confirmPayment(uid, id, good)]);
    assert.deepEqual([(await read(id)).payments.length, await state(id)], [1, 'offering']);
    assert.ok(!('online' in await materials.getCustomerMaterialRequest(uid, id)));
    await assert.rejects(() => pay.openPayment(uid, id), /already paid/);
    const closed = await start('order_2', new Date(Date.now() - 300000));
    await pay.confirmPayment(uid, closed, good).then(() => assert.fail('paid with another booking\'s payment'), (e) => assert.match(e.message, /does not belong/));
    assert.equal(await pay.checkOpenPayments(async () => ({ items: [{ id: 'pay_2', status: 'failed' }] })), 0);
    const both2 = await Promise.all([1, 2].map(() => pay.checkOpenPayments(async () => ({ items: [{ id: 'pay_2', status: 'captured' }] }))));
    assert.deepEqual([both2[0] + both2[1], (await read(closed)).payments.length, await state(closed)], [1, 1, 'offering']);
  });

  console.log(`\nSUMMARY: PASSED: ${passed}  FAILED: ${failed}`);
  if (failed) process.exitCode = 1;
} finally {
  await new Promise((r) => { setTimeout(r, 500); }); // let best-effort notifications finish
  await mongoose.connection.db?.dropDatabase().catch(() => {});
  await mongoose.disconnect();
}
process.exit(process.exitCode || 0);
