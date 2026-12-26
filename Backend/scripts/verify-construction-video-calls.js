/**
 * Checks video calls on a running project: who may call and when, one call at a time, missed calls
 * reaching the office, the time limit, and that the site-visit call still works as before.
 * No video service is contacted: passes are only signed, with made-up keys.
 *
 * Seeds its own data, so it only runs against an EMPTY-able local database and refuses anything else:
 *   MONGODB_URI="mongodb://127.0.0.1:27099/video_test?directConnection=true" \
 *     node scripts/verify-construction-video-calls.js
 * Run it from a folder without a .env, so no live keys are loaded. The database is dropped at the end.
 */
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

const uri = process.env.MONGODB_URI || '';
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/[a-z_]*test/.test(uri)) {
  console.error('Refusing to run: MONGODB_URI must be a local database whose name contains "test"');
  process.exit(1);
}

process.env.AGORA_APP_ID = 'a'.repeat(32);
process.env.AGORA_APP_CERTIFICATE = 'b'.repeat(32);

const C = '../src/modules/construction';
const { ConstructionProject } = await import(`${C}/models/constructionProject.model.js`);
const { ProjectStage } = await import(`${C}/models/projectStage.model.js`);
const { PackageRequest } = await import(`${C}/models/packageRequest.model.js`);
const { ContractorProfile } = await import(`${C}/models/contractorProfile.model.js`);
const { ConstructionVideoCall } = await import(`${C}/models/videoCall.model.js`);
const { FoodNotification } = await import('../src/core/notifications/models/notification.model.js');
const visits = await import(`${C}/services/videoCall.service.js`);
const calls = await import(`${C}/services/projectVideoCall.service.js`);
const settingsSvc = await import(`${C}/services/settings.service.js`);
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

const oid = () => new mongoose.Types.ObjectId();
const set = (patch) => settingsSvc.updateSettings(validateUpdateSettingsDto({ videoCalls: patch }));
const india = (hour) => new Date(Date.UTC(2026, 11, 28, hour) - 330 * 60000);
const NOON = india(12);
const past = (minutes) => new Date(Date.now() - minutes * 60000);

try {
  await mongoose.connect(uri);
  await mongoose.connection.db.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.createCollection().then(() => m.createIndexes()).catch(() => {})));

  let n = 0;
  // Everyone gets their own customer and contractor, so one check's calls never make another's busy.
  const newJob = async ({ project = {}, stage = 'report_submitted' } = {}) => {
    n += 1;
    const customer = oid();
    const contractor = await ContractorProfile.create({ userId: oid(), businessName: `Builders ${n}`, ownerName: 'T', phone: `99900000${10 + n}`, status: 'approved' });
    const requestId = oid();
    await PackageRequest.collection.insertOne({
      _id: requestId, customerId: customer, status: 'contacted', package: { name: 'Gold', segment: 'residential' }, contact: { name: 'Asha Test', phone: '1' },
      payment: { status: 'not_required' }, assignedContractorId: contractor._id, visit: { stage },
    });
    const id = oid();
    await ConstructionProject.collection.insertOne({
      _id: id, packageRequestId: requestId, projectNumber: `P-${n}`, customerId: customer, contractorId: contractor._id, segment: 'residential', status: 'active',
      agreedValue: 1, fundedAmount: 1, releasedAmount: 0, refundedAmount: 0, isDeleted: false, ...project,
    });
    const stageId = oid();
    await ProjectStage.collection.insertOne({ _id: stageId, projectId: id, contractorId: contractor._id, customerId: customer, sequence: 1, name: 'Foundation', percentage: 100, amount: 1, status: 'in_progress' });
    return {
      id: String(id), requestId, stageId,
      customer: { who: 'customer', id: String(customer) }, contractor: { who: 'contractor', id: String(contractor._id) },
    };
  };
  const support = async (job) => (await PackageRequest.findById(job.requestId).lean()).videoSupport;
  const ringOut = (callId) => ConstructionVideoCall.updateOne({ _id: callId }, { $set: { ringExpiresAt: past(1) } });

  await check('switched off, as it starts: nobody can call and no app keeps asking', async () => {
    const job = await newJob();
    const state = await calls.getState(job.customer, job.id, NOON);
    assert.deepEqual([state.enabled, state.canCall], [false, false]);
    await assert.rejects(() => calls.startProjectCall(job.customer, job.id, {}, NOON), /not available/);
    assert.deepEqual(await calls.incomingForCustomer(job.customer.id), { mayRing: false, call: null });
    assert.throws(() => validateUpdateSettingsDto({ videoCalls: { fromHour: 18, toHour: 9 } }), /end after/);
    assert.throws(() => validateUpdateSettingsDto({ videoCalls: { fromHour: 20 } }), /both/);
    assert.throws(() => validateUpdateSettingsDto({ videoCalls: { segments: ['amc'] } }));
    await set({ segments: ['residential'], fromHour: 9, toHour: 19, maxMinutes: 20 });
  });

  await check('only in calling hours, only on a live project of a type that is on, only their own', async () => {
    const job = await newJob();
    for (const [hour, open] of [[8, false], [9, true], [18, true], [19, false]]) {
      assert.equal((await calls.getState(job.customer, job.id, india(hour))).canCall, open, `at ${hour}`);
    }
    await assert.rejects(() => calls.startProjectCall(job.customer, job.id, {}, india(20)), /9 am to 7 pm/);
    const held = await newJob({ project: { status: 'on_hold' } });
    await assert.rejects(() => calls.startProjectCall(held.customer, held.id, {}, NOON), /under way/);
    const shop = await newJob({ project: { segment: 'commercial' } });
    await assert.rejects(() => calls.startProjectCall(shop.customer, shop.id, {}, NOON), /not available/);
    await assert.rejects(() => calls.startProjectCall(held.customer, job.id, {}, NOON), /not found/);
    await assert.rejects(() => calls.startProjectCall(job.customer, job.id, { stageId: String(shop.stageId) }, NOON), /Stage not found/);
    assert.equal(await ConstructionVideoCall.countDocuments(), 0);
  });

  await check('customer calls about a stage: it rings, is answered, ends, and is in the list', async () => {
    const job = await newJob();
    const { call, join } = await calls.startProjectCall(job.customer, job.id, { stageId: String(job.stageId) }, NOON);
    assert.equal(join, undefined);
    assert.equal((await calls.getProjectCall(job.customer, job.id, call.id)).join, null, 'in the room before it was answered');
    assert.equal((await visits.getIncoming('customer', job.customer.id)).call, null, 'rings back at the caller');
    const ringing = (await visits.getIncoming('contractor', job.contractor.id)).call;
    assert.deepEqual([ringing.id, ringing.stageName, ringing.callerName], [call.id, 'Foundation', 'Asha']);
    await assert.rejects(() => visits.answerCall('contractor', String(oid()), call.id), /ended/);
    const answered = await visits.answerCall('contractor', job.contractor.id, call.id);
    const mine = await calls.getProjectCall(job.customer, job.id, call.id);
    assert.deepEqual([mine.join.channel, mine.join.uid, answered.join.uid], [answered.join.channel, 1, 2]);
    const minutes = (new Date(mine.call.endsAt) - Date.now()) / 60000;
    assert.ok(minutes > 19 && minutes <= 20, `limit was ${minutes}`);
    await visits.finishCall('contractor', job.contractor.id, call.id);
    const state = await calls.getState(job.customer, job.id, NOON);
    assert.deepEqual([state.activeCallId, state.history[0].status, state.history[0].stageName, state.history[0].minutes], [null, 'ended', 'Foundation', 1]);
    assert.equal((await support(job)).activeCallId, null);
  });

  await check('contractor calls: it rings for the customer, and no answer is never held against anyone', async () => {
    const job = await newJob();
    for (let i = 0; i < 3; i += 1) {
      const { call } = await calls.startProjectCall(job.contractor, job.id, {}, NOON);
      const { mayRing, call: ringing } = await calls.incomingForCustomer(job.customer.id);
      assert.deepEqual([mayRing, ringing.id, ringing.callerName.startsWith('Builders')], [true, call.id, true]);
      assert.equal((await visits.getIncoming('contractor', job.contractor.id)).call, null);
      if (i === 0) await visits.refuseCall('customer', job.customer.id, call.id);
      else { await ringOut(call.id); await calls.getProjectCall(job.contractor, job.id, call.id); }
    }
    const { missedCount = 0, escalatedAt = null, activeCallId } = await support(job);
    assert.deepEqual([missedCount, escalatedAt, activeCallId], [0, null, null]);
    const { call } = await calls.startProjectCall(job.contractor, job.id, {}, NOON);
    assert.ok((await visits.answerCall('customer', job.customer.id, call.id)).join.token);
  });

  await check('two misses in a row bring in the office; an answer in between clears the count', async () => {
    const job = await newJob();
    const miss = async () => {
      const { call } = await calls.startProjectCall(job.customer, job.id, {}, NOON);
      await ringOut(call.id);
      return calls.getProjectCall(job.customer, job.id, call.id);
    };
    await miss();
    const { call } = await calls.startProjectCall(job.customer, job.id, {}, NOON);
    await visits.answerCall('contractor', job.contractor.id, call.id);
    await visits.finishCall('contractor', job.contractor.id, call.id);
    assert.equal((await miss()).escalated, false);
    assert.equal((await miss()).escalated, true);
    await assert.rejects(() => calls.startProjectCall(job.customer, job.id, {}, NOON), /support team/);
    assert.equal((await calls.getState(job.customer, job.id, NOON)).escalated, true);
    // The contractor may still call them back.
    const back = await calls.startProjectCall(job.contractor, job.id, {}, NOON);
    await calls.endProjectCall(job.contractor, job.id, back.call.id);
    assert.equal((await calls.getForOffice(job.id)).escalated, true);
    assert.equal((await calls.resolveForProject(job.id)).escalated, false);
    assert.equal((await calls.getState(job.customer, job.id, NOON)).canCall, true);
    const told = await FoodNotification.findOne({ ownerId: job.customer.id, title: /support team/i }).lean();
    assert.equal(told.link, `/construction/projects/${job.id}`);
  });

  await check('one call at a time, even when both press at once; hanging up early counts against nobody', async () => {
    const job = await newJob();
    const both = await Promise.allSettled([calls.startProjectCall(job.customer, job.id, {}, NOON), calls.startProjectCall(job.contractor, job.id, {}, NOON)]);
    assert.equal(both.filter((r) => r.status === 'fulfilled').length, 1);
    const callId = String((await support(job)).activeCallId);
    const ended = await calls.endProjectCall(job.customer, job.id, callId);
    assert.deepEqual([ended.call.status, (await support(job)).missedCount || 0], ['cancelled', 0]);
    // Busy on another job: told so, not counted as a miss.
    const other = await newJob({ project: { contractorId: new mongoose.Types.ObjectId(job.contractor.id) } });
    const { call } = await calls.startProjectCall(job.customer, job.id, {}, NOON);
    await visits.answerCall('contractor', job.contractor.id, call.id);
    await assert.rejects(() => calls.startProjectCall(other.customer, other.id, {}, NOON), /already on a video call/);
  });

  await check('a call nobody hung up ends at its limit, and frees the next one', async () => {
    const job = await newJob();
    const { call } = await calls.startProjectCall(job.customer, job.id, {}, NOON);
    await visits.answerCall('contractor', job.contractor.id, call.id);
    assert.equal((await calls.getState(job.customer, job.id, NOON)).activeCallId, call.id);
    await ConstructionVideoCall.updateOne({ _id: call.id }, { $set: { answeredAt: past(200) } });
    const state = await calls.getState(job.customer, job.id, NOON);
    assert.deepEqual([state.activeCallId, state.history[0].minutes], [null, 20]);
    await calls.startProjectCall(job.customer, job.id, {}, NOON);
  });

  await check('the site-visit call works as before, and never mixes with project calls', async () => {
    const job = await newJob({ stage: 'arrived' });
    await set({ segments: [] });
    const { call, join } = await visits.startCall(job.customer.id, String(job.requestId));
    assert.ok(join.token);
    assert.equal((await visits.getIncoming('contractor', job.contractor.id)).call.customerName, 'Asha');
    await assert.rejects(() => calls.getProjectCall(job.customer, job.id, call.id), /not found/);
    assert.equal((await visits.refuseCall('contractor', job.contractor.id, call.id)).ok, true);
    const second = await visits.startCall(job.customer.id, String(job.requestId));
    await visits.refuseCall('contractor', job.contractor.id, second.call.id);
    assert.equal((await visits.getCallForCustomer(job.customer.id, String(job.requestId), second.call.id)).escalated, true);
    assert.equal((await calls.getState(job.customer, job.id, NOON)).history.length, 0);
  });

  console.log(`\nSUMMARY: PASSED: ${passed}  FAILED: ${failed}`);
  if (failed) process.exitCode = 1;
} finally {
  await new Promise((r) => { setTimeout(r, 500); }); // let best-effort notifications finish
  await mongoose.connection.db?.dropDatabase().catch(() => {});
  await mongoose.disconnect();
}
process.exit(process.exitCode || 0);
