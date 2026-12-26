/**
 * Checks delivery codes, the supplier wallet and withdrawals: who sees the code, that money is credited only for
 * good goods the customer has paid for and never twice, and that it leaves only after the waiting time, with no
 * complaint open and bank details the office has checked.
 *
 * Seeds its own data, so it only runs against an EMPTY-able local replica set and refuses anything else:
 *   MONGODB_URI="mongodb://127.0.0.1:27099/wallet_test?directConnection=true" \
 *     node scripts/verify-construction-supplier-wallet.js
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
const { SupplierOrder } = await import(`${C}/models/supplierOrder.model.js`);
const { SupplierWithdrawal } = await import(`${C}/models/supplierWithdrawal.model.js`);
const suppliers = await import(`${C}/services/supplier.service.js`);
const orders = await import(`${C}/services/supplierOrder.service.js`);
const materials = await import(`${C}/services/material.service.js`);
const delivery = await import(`${C}/services/supplierDelivery.service.js`);
const wallet = await import(`${C}/services/supplierWallet.service.js`);
const settingsSvc = await import(`${C}/services/settings.service.js`);
const dto = await import(`${C}/validators/supplier.validator.js`);
const { validateMaterialRequestDto } = await import(`${C}/validators/material.validator.js`);
const { validateMaterialSupplyMoneyDto, validateUpdateSettingsDto } = await import(`${C}/validators/settings.validator.js`);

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
const setSupply = (materialSupply) => settingsSvc.updateSettings({ materialSupply });

try {
  await mongoose.connect(uri);
  await mongoose.connection.db.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.createCollection().then(() => m.createIndexes())));

  const cement = await ConstructionMaterial.create({ name: 'OPC 53', category: 'Cement', price: 500, unit: 'bag' });
  const made = await suppliers.createSupplier(dto.validateCreateSupplierDto({
    businessName: 'Shop A', phone: '9990000011', categories: ['Cement'], bank: { accountName: 'Shop A', accountNumber: '111', ifsc: 'HDFC0000001' },
  }));
  const shop = { id: String(made._id), name: 'Shop A', status: 'approved' };
  const uid = String(new mongoose.Types.ObjectId());

  /** An accepted booking of 100 bags, ordered from the shop at ₹400 and accepted by them. */
  const job = async (paid = 0) => {
    const request = await materials.createMaterialRequest(uid, validateMaterialRequestDto({
      contact: { name: 'Asha', phone: '9876543210' }, delivery: { city: 'Indore', address: '12 Street' }, items: [{ materialId: String(cement._id), quantity: 100 }],
    }));
    const id = String(request._id);
    await materials.sendMaterialQuotation(id, { transportCharge: 0, otherCharges: 0, otherChargesNote: '', notes: '', validUntil: null });
    await materials.acceptMaterialQuotation(uid, id, {});
    if (paid) await pay(id, paid);
    const draft = await orders.createOrder('material_request', id, dto.validateOrderDto({ supplierId: shop.id, items: [{ line: 0, quantity: 100, buyRate: 400 }] }));
    const order = String(draft._id);
    await orders.markSent(order);
    await orders.acceptAsSupplier(shop, order);
    return { id, order };
  };
  const pay = (id, amount) => materials.addBookingPayment(id, dto.validatePaymentDto({ amount }));
  const codeOf = async ({ id, order }) => (await delivery.listDeliveries(uid, id)).find((d) => d.id === order).code;
  const goods = (received = 100, damaged = 0) => ({ items: [{ line: 0, received, damaged }], reason: received < 100 ? 'Damaged on arrival' : '', note: '', photos: [] });
  const deliver = async (j, received, damaged) => orders.deliverAsSupplier(shop, j.order, { ...goods(received, damaged), code: await codeOf(j) });
  const read = (order) => SupplierOrder.findById(order).lean();
  const credited = async (order) => (await read(order)).payments.filter((p) => p.wallet && !p.voidedAt).reduce((s, p) => s + p.amount, 0);
  const elapse = (order) => SupplierOrder.updateOne({ _id: order }, { $set: { walletAvailableAt: new Date(Date.now() - 1000) } });
  const balance = async () => { const w = await wallet.walletOf(shop.id); return { available: w.available, held: w.held }; };
  /** Every wallet test starts from an empty wallet. */
  const clear = () => Promise.all([SupplierOrder.deleteMany({}), SupplierWithdrawal.deleteMany({})]);

  await check('switched off as it starts: no code, no wallet, the office records delivery as before', async () => {
    const j = await job(50000);
    assert.equal((await read(j.order)).deliveryOtp.required, false);
    assert.deepEqual(await delivery.listDeliveries(uid, j.id), []);
    await assert.rejects(() => orders.deliverAsSupplier(shop, j.order, { ...goods(), code: '123456' }), /office or the site/);
    await orders.receiveByOffice(j.order, goods());
    assert.equal(await credited(j.order), 0);
    assert.equal((await wallet.getOwnWallet(shop.id)).on, false);
  });

  await setSupply(validateUpdateSettingsDto({ materialSupply: { deliveryOtp: true } }).materialSupply);
  await setSupply(validateMaterialSupplyMoneyDto({ supplierWallet: true }));
  await clear();

  await check('only the customer gets the code', async () => {
    const j = await job();
    const code = await codeOf(j);
    assert.match(code, /^\d{6}$/);
    const seen = JSON.stringify([await orders.getOwnOrder(shop.id, j.order), await orders.getOrder(j.order), await orders.getSupplyBoard('material_request', j.id), await read(j.order)]);
    assert.ok(!seen.includes(code));
    await assert.rejects(() => delivery.listDeliveries(String(new mongoose.Types.ObjectId()), j.id), /not found/);
  });

  await check('five wrong codes lock it, even fired together; a new code from the customer opens it', async () => {
    const j = await job();
    const right = await codeOf(j);
    const wrong = right === '111111' ? '222222' : '111111';
    const tries = await Promise.allSettled(Array.from({ length: 12 }, () => orders.deliverAsSupplier(shop, j.order, { ...goods(), code: wrong })));
    assert.equal(tries.filter((t) => /not right/.test(t.reason?.message)).length, 5);
    await assert.rejects(() => orders.deliverAsSupplier(shop, j.order, { ...goods(), code: right }), /Too many/);
    await delivery.renewCode(uid, j.id, j.order);
    await deliver(j);
    assert.equal((await read(j.order)).status, 'delivered');
  });

  await check('a lost code: the office confirms only with a reason', async () => {
    const j = await job(50000);
    await assert.rejects(() => orders.receiveByOffice(j.order, goods()), /say why/);
    await orders.receiveByOffice(j.order, { ...goods(), overrideReason: 'Customer lost their phone' });
    assert.equal((await read(j.order)).receipt.overrideReason, 'Customer lost their phone');
    assert.equal(await credited(j.order), 40000);
  });

  await check('credited for good goods only, never twice', async () => {
    await clear();
    const j = await job(50000);
    await deliver(j, 90, 10);
    assert.equal(await credited(j.order), 36000);
    await Promise.all(Array.from({ length: 8 }, () => wallet.syncCredits(j.id)));
    assert.equal(await credited(j.order), 36000);
    await assert.rejects(() => deliver(j), /not waiting|code/i);
    await assert.rejects(async () => orders.addPayment(j.order, dto.validatePaymentDto({ amount: 1 })), /still owed/);
  });

  await check('never more than the customer has paid; the rest follows their money; a struck-out payment takes it back', async () => {
    await clear();
    const j = await job(10000);
    await deliver(j);
    assert.equal(await credited(j.order), 10000);
    await pay(j.id, 15000);
    assert.equal(await credited(j.order), 25000);
    const { payments } = await materials.getCustomerMaterialRequest(uid, j.id).then(async () => (await mongoose.connection.db.collection('construction_material_requests').findOne({ _id: new mongoose.Types.ObjectId(j.id) })));
    await materials.voidBookingPayment(j.id, payments[1]._id, 'Cheque bounced');
    assert.equal(await credited(j.order), 10000);
    const wp = (await read(j.order)).payments.find((p) => p.wallet && !p.voidedAt);
    await assert.rejects(() => orders.voidPayment(j.order, wp._id, 'x'), /not found/);
  });

  await check('what the office paid by hand is not credited again', async () => {
    await clear();
    const j = await job(50000);
    await orders.addPayment(j.order, dto.validatePaymentDto({ amount: 15000 }));
    await deliver(j);
    assert.equal(await credited(j.order), 25000);
  });

  await check('held for the waiting time, then asked for, approved and paid once', async () => {
    await clear();
    const j = await job(50000);
    await deliver(j);
    assert.deepEqual(await balance(), { available: 0, held: 40000 });
    const hours = ((await read(j.order)).walletAvailableAt - Date.now()) / 3600000;
    assert.ok(hours > 23.9 && hours <= 24);
    await assert.rejects(() => wallet.requestWithdrawal(shop.id, 100), /take out ₹0/);
    await elapse(j.order);
    await assert.rejects(() => wallet.requestWithdrawal(shop.id, 40001), /take out/);
    const tries = await Promise.allSettled(Array.from({ length: 6 }, () => wallet.requestWithdrawal(shop.id, 30000)));
    assert.equal(tries.filter((t) => t.status === 'fulfilled').length, 1);
    const [row] = await wallet.listWithdrawals();
    assert.equal(row.bankToCheck, true, 'never checked before');
    await assert.rejects(() => wallet.payWithdrawal(row.id, 'UTR1'), /Approve/);
    await assert.rejects(() => wallet.approveWithdrawal(row.id), /Check them first/);
    await wallet.markBankChecked(row.id, row.bankKey);
    await wallet.approveWithdrawal(row.id);

    await suppliers.updateSupplier(shop.id, dto.validateUpdateSupplierDto({ bank: { accountName: 'Other', accountNumber: '999', ifsc: 'HDFC0000002' } }));
    await assert.rejects(() => wallet.payWithdrawal(row.id, 'UTR1'), /changed after you approved/);
    const [again] = await wallet.listWithdrawals();
    assert.deepEqual([again.status, again.bankToCheck], ['requested', true]);
    await assert.rejects(() => wallet.markBankChecked(again.id, row.bankKey), /just changed/);
    await wallet.markBankChecked(again.id, again.bankKey);
    await wallet.approveWithdrawal(again.id);
    await wallet.payWithdrawal(again.id, 'UTR1');
    await assert.rejects(() => wallet.payWithdrawal(again.id, 'UTR2'), /Approve/);
    assert.deepEqual(await balance(), { available: 10000, held: 0 });
    const [done] = await wallet.listWithdrawals('done');
    assert.deepEqual([done.status, done.reference, done.bank.accountNumber], ['paid', 'UTR1', '999']);
    await assert.rejects(() => suppliers.deleteSupplier(shop.id), /money in their wallet|unfinished/);
  });

  await check('rejected goes back to the wallet; a payment struck out after payout leaves it short', async () => {
    await clear();
    const j = await job(50000);
    await deliver(j);
    await elapse(j.order);
    const first = await wallet.requestWithdrawal(shop.id, 40000);
    await wallet.rejectWithdrawal(first.id, 'Ask next week');
    assert.equal((await balance()).available, 40000);
    const second = await wallet.requestWithdrawal(shop.id, 40000);
    const booking = await mongoose.connection.db.collection('construction_material_requests').findOne({ _id: new mongoose.Types.ObjectId(j.id) });
    await materials.voidBookingPayment(j.id, booking.payments[0]._id, 'Wrong entry');
    const [row] = await wallet.listWithdrawals();
    assert.equal(row.short, -40000);
    await assert.rejects(() => wallet.approveWithdrawal(second.id), /short by|Check them/);
  });

  await check('a complaint holds the money; upholding it cuts the credit, only within the waiting time', async () => {
    await clear();
    const j = await job(50000);
    await deliver(j);
    await delivery.complain(uid, j.id, j.order, 'Half the bags were wet');
    await elapse(j.order);
    assert.deepEqual(await balance(), { available: 0, held: 40000 });
    await assert.rejects(() => wallet.requestWithdrawal(shop.id, 100), /take out ₹0/);
    assert.equal((await delivery.listComplaints()).length, 1);
    await delivery.resolveComplaint(j.order, dto.validateComplaintDecisionDto({ uphold: true, note: '50 bags were wet', items: [{ line: 0, received: 50, damaged: 50 }] }));
    assert.equal(await credited(j.order), 20000);
    assert.deepEqual(await balance(), { available: 20000, held: 0 });
    await assert.rejects(() => delivery.complain(uid, j.id, j.order, 'again'), /no longer/);

    const late = await job(50000);
    await deliver(late);
    await elapse(late.order);
    await assert.rejects(() => delivery.complain(uid, late.id, late.order, 'Too late now'), /no longer/);
  });
  await check('the booking cannot be marked delivered while an order waits for its code', async () => {
    const j = await job();
    await materials.dispatchMaterialRequest(j.id, { trackingNote: '' }).catch(() => {});
    await assert.rejects(() => materials.deliverMaterialRequest(j.id, { trackingNote: '' }), /waits for the customer/);
    await deliver(j);
    assert.equal((await materials.getCustomerMaterialRequest(uid, j.id)).status, 'delivered');
  });

  await check('an upheld complaint reopens the booking, so the balance can be replaced and paid once', async () => {
    await clear();
    const j = await job(50000);
    await deliver(j);
    await delivery.complain(uid, j.id, j.order, 'Ten bags were wet');
    await delivery.resolveComplaint(j.order, dto.validateComplaintDecisionDto({ uphold: true, note: 'Ten were wet', items: [{ line: 0, received: 90, damaged: 10 }] }));
    assert.equal((await materials.getCustomerMaterialRequest(uid, j.id)).status, 'dispatched');
    const draft = await orders.createOrder('material_request', j.id, dto.validateOrderDto({ supplierId: shop.id, items: [{ line: 0, quantity: 10, buyRate: 400 }] }));
    const again = { id: j.id, order: String(draft._id) };
    await orders.markSent(again.order);
    await orders.acceptAsSupplier(shop, again.order);
    await orders.deliverAsSupplier(shop, again.order, { items: [{ line: 0, received: 10, damaged: 0 }], reason: '', note: '', photos: [], code: await codeOf(again) });
    assert.equal((await materials.getCustomerMaterialRequest(uid, j.id)).status, 'delivered');
    assert.deepEqual([await credited(j.order), await credited(again.order)], [36000, 4000]);
  });
} finally {
  await mongoose.connection.db?.dropDatabase();
  await mongoose.disconnect();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
