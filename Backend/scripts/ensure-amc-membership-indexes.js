/**
 * AMC memberships — build the indexes.
 *
 * `autoIndex: false` means Mongoose builds nothing on its own. One of these is a
 * correctness guarantee on money rather than an optimisation:
 *
 *   amc_subscriptions.payment.gatewayPaymentId   unique partial — one Razorpay payment
 *     can start one membership, ever. The service checks this before claiming, but two
 *     requests racing past that check (browser verify + webhook for different rows) are
 *     only stopped for certain by the database refusing the second write.
 *
 * Run:      node scripts/ensure-amc-membership-indexes.js
 * Verify:   node scripts/ensure-amc-membership-indexes.js --verify
 */
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { AmcMembership } from '../src/modules/amc/models/amcMembership.model.js';
import { AmcSubscription } from '../src/modules/amc/models/amcSubscription.model.js';
import { AmcMembershipVisit } from '../src/modules/amc/models/amcMembershipVisit.model.js';

dotenv.config();

const mongoUrl = process.env.MONGODB_URI || process.env.MONGO_URI;
const isVerify = process.argv.includes('--verify');

const MODELS = [
  ['amc_memberships', AmcMembership],
  ['amc_subscriptions', AmcSubscription],
  ['amc_membership_visits', AmcMembershipVisit],
];

const hasPaymentIdUnique = (indexes) => indexes.some(
  (i) => i.unique === true && i.key?.['payment.gatewayPaymentId'] === 1 && i.partialFilterExpression,
);

async function ensureCollection(name) {
  const existing = await mongoose.connection.db.listCollections({ name }).toArray();
  if (existing.length === 0) {
    await mongoose.connection.db.createCollection(name);
    console.log(`  created collection ${name}`);
  }
}

async function up() {
  for (const [name, Model] of MODELS) {
    await ensureCollection(name);
    await Model.syncIndexes();
    const indexes = await Model.collection.indexes();
    console.log(`${name}: ${indexes.map((i) => i.name).join(', ')}`);
  }
  const indexes = await AmcSubscription.collection.indexes();
  if (!hasPaymentIdUnique(indexes)) {
    throw new Error(
      'CRITICAL: unique index on amc_subscriptions.payment.gatewayPaymentId was not created. '
      + 'One payment could start two memberships.',
    );
  }
  console.log('\n✓ One-payment-one-membership index confirmed.');
}

async function verify() {
  let ok = true;
  for (const [name, Model] of MODELS) {
    const exists = await mongoose.connection.db.listCollections({ name }).toArray();
    if (exists.length === 0) {
      console.log(`✗ ${name}: collection missing`);
      ok = false;
      continue;
    }
    const indexes = await Model.collection.indexes();
    console.log(`✓ ${name}: ${indexes.map((i) => i.name).join(', ')}`);
  }
  const present = mongoose.connection.db
    && hasPaymentIdUnique(await AmcSubscription.collection.indexes().catch(() => []));
  console.log(present
    ? '✓ payment-id uniqueness index present.'
    : '✗ CRITICAL: payment-id uniqueness index MISSING — run without --verify.');
  if (!present) ok = false;
  if (!ok) process.exitCode = 1;
}

async function run() {
  if (!mongoUrl) throw new Error('No MongoDB URI found in environment. Check Backend/.env');
  console.log(`Connecting to: ${mongoUrl.replace(/\/\/.*@/, '//***:***@')}`);
  await mongoose.connect(mongoUrl);
  console.log(`Connected to db=${mongoose.connection.name}\n`);

  if (isVerify) await verify();
  else await up();

  await mongoose.disconnect();
  console.log('\nDisconnected.');
}

run().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
