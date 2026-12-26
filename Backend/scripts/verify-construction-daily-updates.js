/**
 * Checks the contractor's daily updates: the note that used to be lost, the rules when they are
 * switched on, who sees what, the office's list, reminders, and that no money moves.
 *
 * Seeds its own data, so it only runs against an EMPTY-able local database and refuses anything else:
 *   MONGODB_URI="mongodb://127.0.0.1:27099/daily_test?directConnection=true" \
 *     node scripts/verify-construction-daily-updates.js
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
const { ConstructionProject } = await import(`${C}/models/constructionProject.model.js`);
const { ProjectStage } = await import(`${C}/models/projectStage.model.js`);
const { DailyUpdate } = await import(`${C}/models/dailyUpdate.model.js`);
const { ConstructionSettings } = await import(`${C}/models/constructionSettings.model.js`);
const { ContractorProfile } = await import(`${C}/models/contractorProfile.model.js`);
const { FoodNotification } = await import('../src/core/notifications/models/notification.model.js');
const daily = await import(`${C}/services/dailyUpdate.service.js`);
const stagesSvc = await import(`${C}/services/stage.service.js`);
const { updateProgress } = stagesSvc;
const settingsSvc = await import(`${C}/services/settings.service.js`);
const { getWeeklySummary } = await import(`${C}/services/weeklySummary.service.js`);
const { validateDailyUpdateDto } = await import(`${C}/validators/dailyUpdate.validator.js`);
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
const today = daily.indiaNow().day;
const PIC = (n) => `https://img.test/${n}.webp`;
const set = (patch) => settingsSvc.updateSettings(validateUpdateSettingsDto({ dailyUpdates: patch }));

try {
  await mongoose.connect(uri);
  await mongoose.connection.db.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.createCollection().then(() => m.createIndexes()).catch(() => {})));

  const uid = oid();
  const contractor = await ContractorProfile.create({ userId: uid, businessName: 'Test Builders', ownerName: 'T', phone: '9990000002', status: 'approved' });
  const cid = contractor._id;
  let n = 0;
  const newProject = async (over = {}) => {
    n += 1;
    const _id = oid();
    await ConstructionProject.collection.insertOne({
      _id, packageRequestId: oid(), projectNumber: `P-${n}`, title: 'Home', customerId: uid, contractorId: cid, segment: 'residential', status: 'active',
      agreedValue: 1000, fundedAmount: 1000, releasedAmount: 0, refundedAmount: 0, isDeleted: false, createdAt: new Date(), ...over,
    });
    const stages = ['Foundation', 'Roof'].map((name, i) => ({
      _id: oid(), projectId: _id, contractorId: cid, customerId: uid, sequence: i + 1, name, percentage: 50, amount: 500,
      status: 'pending', progressPercent: 0, statusHistory: [], releaseReference: `r-${n}-${i}`, createdAt: new Date(),
    }));
    await ProjectStage.collection.insertMany(stages);
    return { id: String(_id), stage: String(stages[0]._id), second: String(stages[1]._id) };
  };
  const save = (stage, body, who = cid) => updateProgress(who, stage, validateDailyUpdateDto(body));
  const customerSees = async (id, q) => (await daily.listForCustomer(uid, id, q)).updates;
  const told = (ownerType, id) => FoodNotification.countDocuments({ ownerType, 'metadata.projectId': id });

  await check('switched off (as it starts): the note is kept and shown, no photo is asked for', async () => {
    await ConstructionSettings.create({ key: 'construction' });
    await ConstructionSettings.collection.updateOne({ key: 'construction' }, { $unset: { dailyUpdates: 1 } });
    assert.deepEqual((await settingsSvc.getSettings({ force: true })).dailyUpdates.segments, []);
    const p = await newProject();
    await save(p.stage, { progressPercent: 20, notes: 'Dug the pits', photos: [PIC(1)], problem: 'Rain' });
    const [u] = await customerSees(p.id);
    assert.deepEqual([u.note, u.progressPercent, u.photos.length, u.stageName], ['Dug the pits', 20, 0, 'Foundation']);
    const stage = await ProjectStage.findById(p.stage).lean();
    assert.deepEqual([stage.progressPercent, stage.status], [20, 'in_progress']);
    await save(p.stage, { progressPercent: 30, notes: '' });
    assert.equal((await customerSees(p.id))[0].note, '', 'the note could not be cleared');
    // A percentage alone leaves no empty day behind.
    await save(p.second, { progressPercent: 5 });
    assert.equal(await DailyUpdate.countDocuments({ stageId: p.second }), 0);
    assert.equal(await told('USER', p.id), 0);
    assert.equal((await daily.sendDailyReminders(new Date('2026-12-28T14:00:00Z'))).sent, 0);
    assert.equal((await daily.getOfficeBoard()).on, false);
  });

  await check('settings: saved, bounded, and AMC cannot be switched on', async () => {
    assert.throws(() => validateUpdateSettingsDto({ dailyUpdates: { segments: ['amc'] } }));
    assert.throws(() => validateUpdateSettingsDto({ dailyUpdates: { reminderHour: 3 } }));
    await set({ segments: ['residential'], problemReasons: ['Rain', ' Rain ', ''] });
    const own = (await settingsSvc.getSettings()).dailyUpdates;
    assert.deepEqual([own.segments, own.problemReasons, own.minPhotos], [['residential'], ['Rain'], 1]);
  });

  await check('switched on: a photo is needed, a second save the same day changes the same record', async () => {
    const p = await newProject();
    await assert.rejects(() => save(p.stage, { progressPercent: 10 }), /at least 1 photo/);
    assert.equal((await ProjectStage.findById(p.stage).lean()).progressPercent, 0, 'refused, yet the percentage moved');
    await save(p.stage, { progressPercent: 10, photos: [PIC(1)], workers: '6', problem: 'Rain' });
    await save(p.stage, { progressPercent: 15, photos: [PIC(1), PIC(2)], workers: 7, notes: 'More done', problem: 'Rain' });
    const rows = await customerSees(p.id);
    assert.equal(rows.length, 1);
    assert.deepEqual([rows[0].progressPercent, rows[0].photos.length, rows[0].workers, rows[0].day], [15, 2, 7, today]);
    assert.ok(!('problem' in rows[0]) && !('visibleToCustomer' in rows[0]), 'the customer is shown the problem');
    assert.equal(await told('USER', p.id), 1, 'told once a day at most');
    const own = await daily.listForContractor(cid, p.id, {});
    assert.deepEqual([own.config.enabled, own.updates[0].problem], [true, 'Rain']);
    const money = await ConstructionProject.findById(p.id).lean();
    assert.deepEqual([money.releasedAmount, (await ProjectStage.findById(p.stage).lean()).status], [0, 'in_progress']);
  });

  await check('a double tap makes one record', async () => {
    const p = await newProject();
    await ProjectStage.updateOne({ _id: p.stage }, { $set: { status: 'in_progress' } });
    const body = validateDailyUpdateDto({ progressPercent: 10, photos: [PIC(1)] });
    const [project, stage] = await Promise.all([ConstructionProject.findById(p.id), ProjectStage.findById(p.stage)]);
    const config = await daily.checkDaily(project, body);
    await Promise.all([1, 2, 3, 4].map(() => daily.saveDaily(project, stage, body, config)));
    assert.equal(await DailyUpdate.countDocuments({ stageId: p.stage }), 1);
    assert.equal(await told('USER', p.id), 1);
  });

  await check('"no work today" needs no photo and leaves the stage as it was', async () => {
    const p = await newProject();
    await save(p.stage, { progressPercent: 90, noWork: true, notes: 'Holiday' });
    const stage = await ProjectStage.findById(p.stage).lean();
    assert.deepEqual([stage.progressPercent, stage.status], [0, 'pending']);
    const [u] = await customerSees(p.id);
    assert.deepEqual([u.noWork, u.workers, u.note], [true, 0, 'Holiday']);
  });

  await check('only their own project, only a live one, only real links', async () => {
    const p = await newProject();
    await assert.rejects(() => save(p.stage, { photos: [PIC(1)] }, oid()), /Stage not found/);
    await assert.rejects(() => daily.listForCustomer(oid(), p.id, {}), /not found/);
    await assert.rejects(() => daily.listForContractor(oid(), p.id, {}), /not found/);
    assert.throws(() => validateDailyUpdateDto({ photos: ['javascript:alert(1)'] }), /photo/);
    assert.throws(() => validateDailyUpdateDto({ workers: -1 }));
    const held = await newProject({ status: 'on_hold' });
    await assert.rejects(() => save(held.stage, { photos: [PIC(1)] }), /on hold/);
    assert.equal(await DailyUpdate.countDocuments({ projectId: held.id }), 0);
  });

  await check('office checks first: hidden until shown, and hidden again after a change', async () => {
    await set({ officeChecksFirst: true });
    const p = await newProject();
    await save(p.stage, { progressPercent: 10, photos: [PIC(1)] });
    assert.equal((await customerSees(p.id)).length, 0);
    assert.equal((await getWeeklySummary(uid, p.id)).photoCount, 0);
    assert.equal(await told('USER', p.id), 0);
    const row = (await daily.getOfficeBoard()).recent.find((u) => u.projectId === p.id);
    assert.equal(row.visibleToCustomer, false);
    await daily.setShownToCustomer(row._id, true);
    assert.equal((await customerSees(p.id)).length, 1);
    assert.equal(await told('USER', p.id), 1);
    await save(p.stage, { progressPercent: 20, photos: [PIC(2)] });
    assert.equal((await customerSees(p.id)).length, 0);
    await set({ officeChecksFirst: false });
  });

  await check('reminders: from the chosen hour, once, never on an off day or to someone who has sent it', async () => {
    await ConstructionProject.updateMany({}, { $set: { status: 'closed' } });
    const [a, b, waiting] = [await newProject(), await newProject(), await newProject()];
    const shop = await newProject({ segment: 'commercial' });
    await ProjectStage.updateOne({ _id: waiting.stage }, { $set: { status: 'submitted_for_approval' } });
    const at = (day, hour) => new Date(Date.parse(`${day}T00:00:00Z`) + (hour * 60 - 330) * 60000);
    const monday = '2026-12-28';
    await DailyUpdate.create({ projectId: a.id, stageId: a.stage, contractorId: cid, day: monday, photos: [PIC(1)] });
    assert.equal((await daily.sendDailyReminders(at(monday, 17))).sent, 0, 'too early');
    assert.equal((await daily.sendDailyReminders(at('2026-12-27', 19))).sent, 0, 'Sunday');
    const runs = await Promise.all([daily.sendDailyReminders(at(monday, 19)), daily.sendDailyReminders(at(monday, 19))]);
    assert.equal(runs[0].sent + runs[1].sent, 1, 'two servers, one reminder');
    assert.deepEqual([await told('CONTRACTOR', a.id), await told('CONTRACTOR', b.id), await told('CONTRACTOR', waiting.id), await told('CONTRACTOR', shop.id)], [0, 1, 0, 0]);
    const board = await daily.getOfficeBoard();
    assert.ok(board.missing.some((m) => m.projectId === b.id && m.contractorPhone));
    assert.ok(!board.missing.some((m) => [waiting.id, shop.id].includes(m.projectId)));
  });

  await check('paging gives every day once; the week counts daily photos', async () => {
    const p = await newProject();
    const day = (back) => daily.indiaNow(new Date(Date.now() - back * 86400000)).day;
    await DailyUpdate.insertMany(Array.from({ length: 20 }, (_, i) => ({ projectId: p.id, stageId: p.stage, contractorId: cid, day: day(i), photos: [PIC(i)] })));
    const one = await daily.listForCustomer(uid, p.id, {});
    const two = await daily.listForCustomer(uid, p.id, { before: one.updates.at(-1).day });
    assert.deepEqual([one.updates.length, one.more, two.updates.length, two.more], [14, true, 6, false]);
    assert.equal(new Set([...one.updates, ...two.updates].map((u) => u.day)).size, 20);
    assert.equal((await customerSees(p.id, { stageId: p.second })).length, 0);
    const week = await getWeeklySummary(uid, p.id);
    assert.deepEqual([week.photoCount, week.photos[0].url, week.stagesThisWeek.length], [7, PIC(0), 1]);
  });

  await check('a stage can be submitted only at 100%, with daily updates on or off', async () => {
    const submit = (stage, progressPercent) => stagesSvc.submitStage(cid, stage, { progressPercent, notes: '', photos: [PIC(1)] });
    const status = async (stage) => (await ProjectStage.findById(stage).lean()).status;
    const on = await newProject();
    await save(on.stage, { progressPercent: 20, photos: [PIC(1)] });
    // On: what the customer was shown counts, not what the phone claims.
    await assert.rejects(() => submit(on.stage, 100), /marked 20% done/);
    assert.equal(await status(on.stage), 'in_progress');
    await save(on.stage, { progressPercent: 100, photos: [PIC(1)] });
    await submit(on.stage, 100);
    assert.equal(await status(on.stage), 'submitted_for_approval');

    const off = await newProject({ segment: 'commercial' });
    await save(off.stage, { progressPercent: 40, notes: 'x' });
    await assert.rejects(() => submit(off.stage, 40), /marked 40% done/);
    await assert.rejects(() => submit(off.stage, undefined), /marked 40% done/);
    await assert.rejects(() => submit(off.stage, 'abc'), /marked 0% done/);
    await submit(off.stage, 100);
    // Sent back: where it stood before, locked again, and the next stage still closed.
    const back = await stagesSvc.rejectStage(off.stage, { actorId: uid, reason: 'Crack in the wall' });
    assert.deepEqual([back.progressPercent, back.status], [40, 'in_progress']);
    await assert.rejects(() => submit(off.stage, back.progressPercent), /marked 40% done/);
    await assert.rejects(() => submit(off.second, 100), /not complete yet/);
    // Straight from nothing to finished: back to 90.
    const jump = await newProject({ segment: 'commercial' });
    await submit(jump.stage, 100);
    assert.equal((await stagesSvc.rejectStage(jump.stage, { actorId: uid, reason: 'Not clean' })).progressPercent, 90);
  });

  await check('no answer: the customer is reminded once, the office alerted once, and again after a new submission', async () => {
    const wait = (stage, days) => ProjectStage.updateOne({ _id: stage }, { $set: { status: 'submitted_for_approval', submittedAt: new Date(Date.now() - days * 86400000), progressPercent: 100 } });
    await ProjectStage.updateMany({}, { $set: { status: 'approved' } });
    const [one, three, nine, held, amc] = [await newProject(), await newProject(), await newProject(), await newProject({ status: 'on_hold' }), await newProject({ segment: 'amc' })];
    await Promise.all([wait(one.stage, 1), wait(three.stage, 3), wait(nine.stage, 9), wait(held.stage, 9), wait(amc.stage, 9)]);
    const runs = await Promise.all([stagesSvc.remindWaitingCustomers(), stagesSvc.remindWaitingCustomers()]);
    assert.equal(runs[0].reminded + runs[1].reminded, 2);
    assert.deepEqual([await told('USER', one.id), await told('USER', three.id), await told('USER', nine.id), await told('USER', held.id), await told('USER', amc.id)], [0, 1, 1, 0, 0]);
    const late = async (p) => Boolean((await ProjectStage.findById(p.stage).lean()).escalatedAt);
    assert.equal((await stagesSvc.escalateStaleApprovals()).autoApproved, 0);
    assert.deepEqual([await late(three), await late(nine), await late(held)], [false, true, false]);
    assert.equal((await stagesSvc.escalateStaleApprovals()).escalated, 0);
    await stagesSvc.rejectStage(nine.stage, { actorId: uid, reason: 'Not done' });
    await save(nine.stage, { progressPercent: 100, photos: [PIC(3)] });
    await stagesSvc.submitStage(cid, nine.stage, { progressPercent: 100, photos: [PIC(3)] });
    assert.equal(await late(nine), false, 'the second submission would never be escalated');
    await settingsSvc.updateSettings(validateUpdateSettingsDto({ stages: { approvalReminderDays: 0 } }));
    await wait(one.stage, 30);
    assert.equal((await stagesSvc.remindWaitingCustomers()).reminded, 0);
  });

  console.log(`\nSUMMARY: PASSED: ${passed}  FAILED: ${failed}`);
  if (failed) process.exitCode = 1;
} finally {
  await new Promise((r) => { setTimeout(r, 500); }); // let best-effort notifications finish
  await mongoose.connection.db?.dropDatabase().catch(() => {});
  await mongoose.disconnect();
}
process.exit(process.exitCode || 0);
