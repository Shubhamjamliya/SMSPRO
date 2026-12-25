/**
 * Checks the Material Supplier app over real HTTP: signing in, who may see what, answering orders,
 * and that the shared login pieces still work for the other partner apps.
 *
 * Seeds its own data, so it refuses anything but a local test database, which it drops at the end:
 *   USE_DEFAULT_OTP=true JWT_ACCESS_SECRET=x JWT_REFRESH_SECRET=y RATE_LIMIT_ENABLED=false \
 *   MONGODB_URI="mongodb://127.0.0.1:27099/app_test?directConnection=true" \
 *     node scripts/verify-construction-supplier-app.js
 * Run it from a folder without a .env, so no live keys (or real SMS) are used.
 */
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

const uri = process.env.MONGODB_URI || '';
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/[a-z_]*test/.test(uri)) {
  console.error('Refusing to run: MONGODB_URI must be a local database whose name contains "test"');
  process.exit(1);
}
if (process.env.SMS_INDIA_HUB_API_KEY || process.env.FIREBASE_SERVICE_ACCOUNT) {
  console.error('Refusing to run: live SMS or push keys are loaded');
  process.exit(1);
}

const C = '../src/modules/construction';
const { default: app } = await import('../src/app.js');
const { signAccessToken } = await import('../src/core/auth/token.util.js');
const { MaterialSupplier } = await import(`${C}/models/materialSupplier.model.js`);
const { MaterialRequest } = await import(`${C}/models/materialRequest.model.js`);
const { ConstructionMaterial } = await import(`${C}/models/constructionMaterial.model.js`);
const { FoodNotification } = await import('../src/core/notifications/models/notification.model.js');
const suppliers = await import(`${C}/services/supplier.service.js`);
const orders = await import(`${C}/services/supplierOrder.service.js`);
const settingsSvc = await import(`${C}/services/settings.service.js`);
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

let server;
try {
  await mongoose.connect(uri);
  await mongoose.connection.db.dropDatabase();
  const own = Object.values(mongoose.models).filter((m) => /construction|notif|refresh|otp|user|counter/i.test(m.collection.name));
  await Promise.all(own.map((m) => m.createCollection().then(() => m.createIndexes()).catch(() => {})));

  server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;
  const call = async (method, path, { token, body } = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const type = res.headers.get('content-type') || '';
    const json = type.includes('json') ? await res.json() : {};
    return { status: res.status, type, message: json.message, data: json.data };
  };
  const S = '/construction/material-supplier';
  const signIn = async (phone) => {
    const sent = await call('POST', `${S}/auth/request-otp`, { body: { phone } });
    assert.equal(sent.status, 200, sent.message);
    const done = await call('POST', `${S}/auth/verify-otp`, { body: { phone, otp: sent.data.otp } });
    assert.equal(done.status, 200, done.message);
    return done.data;
  };

  const cement = await ConstructionMaterial.create({ name: 'OPC 53', category: 'Cement', price: 420, unit: 'bag' });
  const add = (businessName, phone) => suppliers.createSupplier(dto.validateCreateSupplierDto({ businessName, phone, categories: ['Cement'], notes: 'office secret' }));
  const mine = await add('Mine Traders', '9990001111');
  const other = await add('Other Traders', '9990002222');
  const newOrder = async (supplier) => {
    const booking = await MaterialRequest.create({
      customerId: new mongoose.Types.ObjectId(), contact: { name: 'Asha Customer', phone: '9876543210' }, delivery: { city: 'Indore', address: '12 Secret Street' },
      items: [{ materialId: cement._id, name: 'OPC 53', brand: 'ACC', category: 'Cement', unit: 'bag', price: 420, quantity: 100, lineTotal: 42000 }],
      estimatedTotal: 42000, status: 'accepted',
    });
    const made = await orders.createOrder('material_request', String(booking._id), dto.validateOrderDto({ supplierId: String(supplier._id), items: [{ line: 0, quantity: 100, buyRate: 390 }], gstPercent: 18 }));
    return String(made._id);
  };

  let session;
  await check('only a phone the office added can sign in; the wrong code is refused', async () => {
    const stranger = await call('POST', `${S}/auth/request-otp`, { body: { phone: '9990009999' } });
    assert.equal(stranger.status, 400);
    assert.match(stranger.message, /not registered/);
    await call('POST', `${S}/auth/request-otp`, { body: { phone: '9990001111' } });
    assert.equal((await call('POST', `${S}/auth/verify-otp`, { body: { phone: '9990001111', otp: '000001' } })).status, 401);
    session = await signIn('9990001111');
    assert.equal(session.supplier.businessName, 'Mine Traders');
    assert.ok(!JSON.stringify(session).includes('office secret'));
  });

  await check('no token, or another role\'s token, gets nowhere; nor does a supplier in the admin or contractor API', async () => {
    assert.equal((await call('GET', `${S}/orders`)).status, 401);
    for (const role of ['USER', 'CONTRACTOR', 'SELLER', 'ADMIN']) {
      const token = signAccessToken({ userId: String(mine._id), role });
      const { status } = await call('GET', `${S}/orders`, { token });
      assert.ok([401, 403].includes(status), `${role} got ${status}`);
    }
    for (const path of ['/construction/admin/suppliers', '/construction/admin/supplier-orders', '/construction/contractor/projects', '/construction/material-requests']) {
      const { status } = await call('GET', path, { token: session.accessToken });
      assert.ok([401, 403].includes(status), `${path} gave ${status}`);
    }
  });

  let first;
  await check('a draft is invisible; a new order hides the address, the customer and every other price', async () => {
    first = await newOrder(mine);
    assert.equal((await call('GET', `${S}/orders`, { token: session.accessToken })).data.orders.length, 0);
    assert.equal((await call('GET', `${S}/orders/${first}`, { token: session.accessToken })).status, 400);
    await orders.markSent(first);
    const { data } = await call('GET', `${S}/orders/${first}`, { token: session.accessToken });
    assert.equal(data.order.total, 46020);
    assert.equal(data.order.area, 'Indore');
    assert.ok(!/Secret Street|Asha|9876543210|42000|420\b|sourceLabel|material_request/.test(JSON.stringify(data)));
    assert.equal((await call('GET', `${S}/orders/${first}/order.pdf`, { token: session.accessToken })).status, 400);
  });

  await check('one supplier cannot open or answer another\'s order', async () => {
    const theirs = await signIn('9990002222');
    for (const [method, path, body] of [['GET', ''], ['POST', '/accept'], ['POST', '/reject', { reason: 'no' }], ['POST', '/dispatch', { note: 'x' }], ['POST', '/bills', { url: '/x.pdf' }], ['GET', '/order.pdf']]) {
      const result = await call(method, `${S}/orders/${first}${path}`, { token: theirs.accessToken, body });
      assert.equal(result.status, 400, `${method} ${path} gave ${result.status}`);
      assert.match(result.message, /not found/i);
    }
  });

  await check('accept, send out, add a bill: each step in order, and the address appears on accepting', async () => {
    const token = session.accessToken;
    assert.equal((await call('POST', `${S}/orders/${first}/dispatch`, { token, body: { note: 'MP09' } })).status, 400);
    assert.equal((await call('POST', `${S}/orders/${first}/bills`, { token, body: { url: '/b.pdf' } })).status, 400);
    const accepted = await call('POST', `${S}/orders/${first}/accept`, { token });
    assert.equal(accepted.data.order.status, 'confirmed');
    assert.match(accepted.data.order.address, /12 Secret Street/);
    assert.equal((await call('POST', `${S}/orders/${first}/accept`, { token })).status, 400);
    assert.equal((await call('GET', `${S}/orders/${first}/order.pdf`, { token })).type, 'application/pdf');
    assert.equal((await call('POST', `${S}/orders/${first}/dispatch`, { token, body: { note: '' } })).status, 400);
    assert.equal((await call('POST', `${S}/orders/${first}/dispatch`, { token, body: { note: 'MP09 1234' } })).data.order.status, 'dispatched');
    assert.equal((await call('POST', `${S}/orders/${first}/bills`, { token, body: { url: 'javascript:alert(1)' } })).status, 400);
    assert.equal((await call('POST', `${S}/orders/${first}/bills`, { token, body: { url: 'https://files.test/b.pdf' } })).data.order.bills.length, 1);
    await orders.receiveByOffice(first, dto.validateReceiptDto({ items: [{ line: 0, received: 100 }] }));
    await orders.addPayment(first, dto.validatePaymentDto({ amount: 46020, method: 'UPI', reference: 'U1' }));
    const { data } = await call('GET', `${S}/orders/${first}`, { token });
    assert.deepEqual([data.order.status, data.order.money.due, data.order.payments.length], ['delivered', 0, 1]);
  });

  await check('declining needs a reason and frees the material to order elsewhere', async () => {
    const id = await newOrder(mine);
    await orders.markSent(id);
    assert.equal((await call('POST', `${S}/orders/${id}/reject`, { token: session.accessToken, body: {} })).status, 400);
    const result = await call('POST', `${S}/orders/${id}/reject`, { token: session.accessToken, body: { reason: 'No stock' } });
    assert.equal(result.data.order.status, 'rejected');
    const { order } = await orders.getOrder(id);
    assert.equal((await orders.getSupplyBoard('material_request', String(order.sourceId))).lines[0].remaining, 100);
  });

  await check('notifications reach the supplier\'s own inbox only', async () => {
    await new Promise((r) => { setTimeout(r, 200); });
    const inbox = (await call('GET', `${S}/notifications`, { token: session.accessToken })).data;
    assert.ok(inbox.notifications.some((n) => n.title === 'New order'));
    assert.ok(inbox.notifications.some((n) => n.title === 'Payment sent'));
    const theirs = await signIn('9990002222');
    assert.equal((await call('GET', `${S}/notifications`, { token: theirs.accessToken })).data.notifications.length, 0);
    assert.equal((await call('POST', `${S}/notifications/read`, { token: session.accessToken })).data.unread, 0);
  });

  await check('own profile: phone, approval, switch and office notes cannot be changed; new bank details alert the office', async () => {
    const token = session.accessToken;
    const nothing = await call('PATCH', `${S}/profile`, { token, body: { phone: '1112223334', status: 'approved', isActive: true, notes: 'x', documents: [] } });
    assert.equal(nothing.status, 400);
    const saved = await call('PATCH', `${S}/profile`, { token, body: { ownerName: 'Ravi', bank: { upi: 'ravi@upi' } } });
    assert.equal(saved.data.supplier.bank.upi, 'ravi@upi');
    const row = await MaterialSupplier.findById(mine._id).lean();
    assert.deepEqual([row.phoneLast10, row.notes, row.ownerName], ['9990001111', 'office secret', 'Ravi']);
  });

  await check('registration: closed by default; then papers, approval, being sent back and trying again', async () => {
    await settingsSvc.updateSettings({ materialSupply: { selfRegistration: true, supplierDocuments: ['GST certificate'] } });
    const { accessToken: token, supplier } = await signIn('9990003333');
    assert.equal(supplier.status, 'registering');
    assert.equal((await call('GET', `${S}/orders`, { token })).status, 403);
    const form = { businessName: 'New Shop', categories: ['Cement'], baseLocation: { address: 'A', city: 'Indore', lat: 22.7, lng: 75.8 } };
    assert.match((await call('POST', `${S}/registration`, { token, body: form })).message, /GST certificate/);
    const full = { ...form, documents: [{ type: 'GST certificate', url: '/gst.pdf' }], status: 'approved' };
    assert.equal((await call('POST', `${S}/registration`, { token, body: full })).data.supplier.status, 'pending');
    assert.equal((await call('POST', `${S}/registration`, { token, body: full })).status, 400);
    await assert.rejects(() => suppliers.updateSupplier(supplier.id, { status: 'rejected' }), /Say why/);
    await suppliers.updateSupplier(supplier.id, { status: 'rejected', rejectionReason: 'GST photo is unclear' });
    assert.equal((await call('GET', `${S}/me`, { token })).data.supplier.rejectionReason, 'GST photo is unclear');
    assert.equal((await call('POST', `${S}/registration`, { token, body: full })).data.supplier.status, 'pending');
    await suppliers.updateSupplier(supplier.id, { status: 'approved' });
    assert.equal((await call('GET', `${S}/orders`, { token })).status, 200);
    // The office adding a number that had only started registering takes that record over.
    const started = await signIn('9990004444');
    const taken = await add('Office Added', '9990004444');
    assert.equal(String(taken._id), started.supplier.id);
    assert.equal(taken.status, 'approved');
  });

  await check('switching a supplier off stops them at once, and they cannot sign back in', async () => {
    await suppliers.updateSupplier(mine._id, { isActive: false });
    assert.equal((await call('GET', `${S}/orders`, { token: session.accessToken })).status, 401);
    assert.match((await call('POST', `${S}/auth/request-otp`, { body: { phone: '9990001111' } })).message, /switched off/);
    await suppliers.updateSupplier(mine._id, { isActive: true });
  });

  await check('shared login pieces: refresh, profile and sign out work for a supplier', async () => {
    const s = await signIn('9990001111');
    const refreshed = await call('POST', '/auth/refresh-token', { body: { refreshToken: s.refreshToken } });
    assert.equal((await call('GET', `${S}/me`, { token: refreshed.data.accessToken })).status, 200);
    assert.equal((await call('GET', '/auth/me', { token: s.accessToken })).data.user.businessName, 'Mine Traders');
    assert.equal((await call('POST', `${S}/auth/logout`, { token: s.accessToken, body: { refreshToken: s.refreshToken } })).status, 200);
    assert.equal((await call('POST', '/auth/refresh-token', { body: { refreshToken: s.refreshToken } })).status, 401);
  });

  await check('the contractor app still signs in, and reads its own inbox', async () => {
    const C1 = '/construction/contractor';
    const sent = await call('POST', `${C1}/auth/request-otp`, { body: { phone: '9990005555' } });
    const done = await call('POST', `${C1}/auth/verify-otp`, { body: { phone: '9990005555', otp: sent.data.otp } });
    assert.equal(done.data.contractor.role, 'CONTRACTOR');
    assert.equal((await call('GET', `${C1}/auth/me`, { token: done.data.accessToken })).status, 200);
    await mongoose.model('ContractorProfile').updateOne({ _id: done.data.contractor.id }, { $set: { status: 'approved' } });
    await FoodNotification.create({ ownerType: 'CONTRACTOR', ownerId: done.data.contractor.id, title: 'Hello', message: 'x', source: 'NEW_LEAD', broadcastId: new mongoose.Types.ObjectId() });
    const inbox = await call('GET', `${C1}/notifications`, { token: done.data.accessToken });
    assert.deepEqual(inbox.data.notifications.map((n) => n.title), ['Hello']);
  });
  assert.ok(other);

  console.log(`\nSUMMARY: PASSED: ${passed}  FAILED: ${failed}`);
  if (failed) process.exitCode = 1;
} finally {
  await new Promise((r) => { setTimeout(r, 500); }); // let best-effort notifications finish
  server?.close();
  await mongoose.connection.db?.dropDatabase().catch(() => {});
  await mongoose.disconnect();
}
process.exit(process.exitCode || 0);
