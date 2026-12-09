import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { AmcCategory } from '../src/modules/amc/models/amcCategory.model.js';
import { AmcSubcategory } from '../src/modules/amc/models/amcSubcategory.model.js';
import { AmcPlan } from '../src/modules/amc/models/amcPlan.model.js';

dotenv.config();

/**
 * Demo data for the AMC catalogue: Category -> Service -> Plan.
 *
 *   npm run demo:amc          add or refresh the demo rows
 *   npm run demo:amc -- --clean   remove them again
 *
 * Idempotent: every row is matched on its slug, so running it twice updates rather
 * than duplicates. `--clean` removes ONLY what this script creates (tracked by the
 * slugs below), so it is safe to run against a database that also has real rows.
 */

const mongoUrl = process.env.MONGODB_URI || process.env.MONGO_URI;
const clean = process.argv.includes('--clean');

/** Silver 1 visit, Gold 3, Diamond 5 — the standard ladder, priced per service. */
const planLadder = ({ silver, gold, diamond, inspectionFee = 199, unit = 'device' }) => [
  {
    slug: 'silver',
    name: 'Silver',
    tier: 'silver',
    tagline: 'Essential cover for a single year',
    totalVisits: 1,
    includedCallouts: 1,
    responseTimeHours: 48,
    directPrice: silver.price,
    directMrp: silver.mrp,
    inspectionEnabled: true,
    inspectionFee,
    inspectionFromPrice: silver.price,
    features: [
      '1 scheduled service visit',
      '1 breakdown call-out included',
      'Labour charges covered',
      `Covers 1 ${unit}`,
    ],
  },
  {
    slug: 'gold',
    name: 'Gold',
    tier: 'gold',
    badge: 'Most popular',
    tagline: 'The balance most households pick',
    totalVisits: 3,
    includedCallouts: 3,
    responseTimeHours: 24,
    directPrice: gold.price,
    directMrp: gold.mrp,
    inspectionEnabled: true,
    inspectionFee,
    inspectionFromPrice: gold.price,
    features: [
      '3 scheduled service visits',
      '3 breakdown call-outs included',
      'Labour and standard spares covered',
      'Technician within 24 hours',
      `Covers 1 ${unit}`,
    ],
  },
  {
    slug: 'diamond',
    name: 'Diamond',
    tier: 'diamond',
    tagline: 'Everything covered, priority every time',
    totalVisits: 5,
    includedCallouts: 0,
    responseTimeHours: 12,
    directPrice: diamond.price,
    directMrp: diamond.mrp,
    inspectionEnabled: false,
    inspectionFee: 0,
    features: [
      '5 scheduled service visits',
      'Unlimited breakdown call-outs',
      'All labour and spares covered',
      'Priority technician within 12 hours',
      'Free annual deep service',
      `Covers up to 2 ${unit}s`,
    ],
  },
];

const CATALOGUE = [
  {
    slug: 'home-amc',
    name: 'Home AMC',
    tagline: 'Yearly cover for everything in your home',
    description:
      'One plan that keeps your home appliances running — RO purifiers, air conditioners, '
      + 'washing machines and refrigerators, all serviced on schedule by verified technicians.',
    icon: 'home',
    displayOrder: 0,
    services: [
      {
        slug: 'ro-repair',
        name: 'RO Repair',
        tagline: 'Filter changes, servicing and breakdown cover',
        description:
          'Keep your water purifier running safely all year. We replace filters on schedule, '
          + 'check TDS levels, sanitise the tank and fix breakdowns — all included in your plan.',
        icon: 'glasswater',
        displayOrder: 0,
        highlights: [
          { icon: 'filter', title: 'Genuine filter replacement', description: 'Sediment, carbon and RO membrane filters fitted at every scheduled visit.' },
          { icon: 'droplets', title: 'TDS and water quality check', description: 'Every visit includes a TDS reading so you know the water is safe.' },
          { icon: 'sparkles', title: 'Tank sanitisation', description: 'The storage tank is drained, cleaned and sanitised.' },
          { icon: 'wrench', title: 'Breakdown repairs', description: 'Pump, motor and valve faults repaired at no extra labour cost.' },
        ],
        inclusions: [
          'Sediment and carbon filter replacement',
          'RO membrane check and replacement when needed',
          'Storage tank cleaning and sanitisation',
          'TDS and water flow testing',
          'Pump and valve repairs',
          'All labour charges',
        ],
        exclusions: [
          'Physical damage or misuse',
          'Complete unit replacement',
          'Electrical wiring outside the unit',
          'Damage from unsupported water sources',
        ],
        faqs: [
          { question: 'How soon will a technician arrive?', answer: 'Within 24 hours of raising a request on Gold, and 12 hours on Diamond.' },
          { question: 'Are filters really included?', answer: 'Yes. Standard sediment and carbon filters are included at every scheduled visit. The RO membrane is included on Gold and Diamond.' },
          { question: 'What if my purifier cannot be repaired?', answer: 'We tell you before any chargeable work. Replacement units are not covered by the plan.' },
        ],
        plans: planLadder({
          silver: { price: 1499, mrp: 1999 },
          gold: { price: 2999, mrp: 3999 },
          diamond: { price: 4499, mrp: 5999 },
          inspectionFee: 199,
          unit: 'purifier',
        }),
      },
      {
        slug: 'ac-service',
        name: 'AC Service',
        tagline: 'Deep cleaning, gas top-up and repair cover',
        description:
          'Scheduled servicing that keeps cooling strong and bills low — coil cleaning, gas '
          + 'pressure checks and breakdown repairs through the year.',
        icon: 'airvent',
        displayOrder: 1,
        highlights: [
          { icon: 'snowflake', title: 'Deep coil cleaning', description: 'Indoor and outdoor coils cleaned so cooling stays at full strength.' },
          { icon: 'thermometer', title: 'Gas pressure check', description: 'Refrigerant levels checked and topped up when needed.' },
          { icon: 'zap', title: 'Electrical safety check', description: 'Wiring, capacitor and stabiliser connections inspected every visit.' },
          { icon: 'wind', title: 'Breakdown repairs', description: 'Compressor and fan faults diagnosed and repaired.' },
        ],
        inclusions: [
          'Indoor and outdoor unit deep cleaning',
          'Gas pressure check and top-up',
          'Drain pipe cleaning and leak check',
          'Electrical and thermostat testing',
          'All labour charges',
        ],
        exclusions: [
          'Compressor replacement',
          'Physical or flood damage',
          'Installation and uninstallation',
          'Copper piping replacement',
        ],
        faqs: [
          { question: 'How many ACs does one plan cover?', answer: 'One AC unit on Silver and Gold, up to two on Diamond. Add a separate plan for each extra unit.' },
          { question: 'Is gas refilling free?', answer: 'Top-ups are included on Gold and Diamond. Silver covers the check, and refilling is charged separately.' },
        ],
        plans: planLadder({
          silver: { price: 1999, mrp: 2499 },
          gold: { price: 3499, mrp: 4499 },
          diamond: { price: 5499, mrp: 6999 },
          inspectionFee: 299,
          unit: 'AC unit',
        }),
      },
      {
        slug: 'washing-machine',
        name: 'Washing Machine',
        tagline: 'Drum cleaning, servicing and repair cover',
        description:
          'Scheduled servicing for front-load and top-load machines — drum cleaning, drain '
          + 'checks and repairs for motor and water-inlet faults.',
        icon: 'washingmachine',
        displayOrder: 2,
        highlights: [
          { icon: 'sparkles', title: 'Drum deep clean', description: 'Descaling and sanitising so clothes come out fresh.' },
          { icon: 'droplets', title: 'Drain and inlet check', description: 'Blockages and leaks cleared before they flood the floor.' },
          { icon: 'wrench', title: 'Motor and belt repairs', description: 'Spin and tumble faults repaired with labour included.' },
        ],
        inclusions: [
          'Drum descaling and sanitisation',
          'Drain pump and filter cleaning',
          'Water inlet valve check',
          'Motor, belt and bearing inspection',
          'All labour charges',
        ],
        exclusions: ['Drum or motor replacement', 'Physical damage', 'Transport and relocation'],
        faqs: [
          { question: 'Do you cover both front-load and top-load?', answer: 'Yes, both are covered at the same price.' },
        ],
        plans: planLadder({
          silver: { price: 1299, mrp: 1699 },
          gold: { price: 2499, mrp: 3299 },
          diamond: { price: 3999, mrp: 4999 },
          inspectionFee: 199,
          unit: 'machine',
        }),
      },
    ],
  },
  {
    slug: 'onsite-amc',
    name: 'Onsite AMC',
    tagline: 'Cover for your shop, office or commercial space',
    description:
      'Planned maintenance for commercial premises — electrical systems, plumbing and '
      + 'fire safety equipment, serviced on a schedule that suits your working hours.',
    icon: 'building2',
    displayOrder: 1,
    services: [
      {
        slug: 'office-electrical',
        name: 'Office Electrical',
        tagline: 'Wiring, DB and lighting maintenance',
        description:
          'Keep your premises safe and compliant — distribution board checks, load testing, '
          + 'earthing verification and lighting maintenance across the year.',
        icon: 'zap',
        displayOrder: 0,
        highlights: [
          { icon: 'zap', title: 'Distribution board audit', description: 'MCBs, RCCBs and load balance checked and documented.' },
          { icon: 'shieldcheck', title: 'Earthing verification', description: 'Earth resistance measured and reported at every visit.' },
          { icon: 'lightbulb', title: 'Lighting maintenance', description: 'Faulty fittings, drivers and ballasts replaced.' },
        ],
        inclusions: [
          'Distribution board inspection and tightening',
          'Load balance and earthing tests',
          'Switch, socket and lighting repairs',
          'Written safety report after every visit',
          'All labour charges',
        ],
        exclusions: ['Full rewiring projects', 'New installations', 'Utility-side faults', 'Generator and UPS servicing'],
        faqs: [
          { question: 'Can visits happen outside office hours?', answer: 'Yes — tell us your preferred window and we schedule visits around it.' },
        ],
        plans: planLadder({
          silver: { price: 4999, mrp: 6499 },
          gold: { price: 9999, mrp: 12999 },
          diamond: { price: 15999, mrp: 19999 },
          inspectionFee: 499,
          unit: 'premises',
        }),
      },
      {
        slug: 'commercial-plumbing',
        name: 'Commercial Plumbing',
        tagline: 'Pipelines, pumps and washroom upkeep',
        description:
          'Planned plumbing maintenance for commercial premises — leak checks, pump servicing '
          + 'and washroom fittings kept in working order.',
        icon: 'droplets',
        displayOrder: 1,
        highlights: [
          { icon: 'waves', title: 'Leak detection', description: 'Pipelines and joints checked before a small leak becomes a flood.' },
          { icon: 'wrench', title: 'Pump servicing', description: 'Water pumps cleaned, greased and pressure tested.' },
          { icon: 'sparkles', title: 'Washroom fittings', description: 'Taps, flush systems and drains repaired or replaced.' },
        ],
        inclusions: [
          'Pipeline and joint leak inspection',
          'Water pump servicing',
          'Tap, flush and drain repairs',
          'Overhead and underground tank cleaning',
          'All labour charges',
        ],
        exclusions: ['Full pipeline replacement', 'Civil and tiling work', 'Sewer line excavation'],
        faqs: [],
        plans: planLadder({
          silver: { price: 3999, mrp: 4999 },
          gold: { price: 7999, mrp: 9999 },
          diamond: { price: 12999, mrp: 15999 },
          inspectionFee: 399,
          unit: 'premises',
        }),
      },
    ],
  },
  {
    slug: 'it-amc',
    name: 'IT AMC',
    tagline: 'Cover for laptops, printers and networks',
    description:
      'Keep your team working — laptop and desktop servicing, printer upkeep and network '
      + 'maintenance, with remote support between scheduled visits.',
    icon: 'laptop',
    displayOrder: 2,
    services: [
      {
        slug: 'laptop-desktop',
        name: 'Laptop & Desktop',
        tagline: 'Servicing, tune-ups and hardware repair cover',
        description:
          'Scheduled servicing that keeps machines fast and healthy — internal cleaning, '
          + 'thermal paste renewal, OS tune-ups and hardware diagnostics.',
        icon: 'laptop',
        displayOrder: 0,
        highlights: [
          { icon: 'cpu', title: 'Hardware health check', description: 'CPU, RAM, storage and battery health tested and reported.' },
          { icon: 'wind', title: 'Internal cleaning', description: 'Dust removal and thermal paste renewal to stop throttling.' },
          { icon: 'harddrive', title: 'OS tune-up', description: 'Updates, cleanup and startup optimisation every visit.' },
          { icon: 'shieldcheck', title: 'Antivirus and backup', description: 'Protection checked and backup configuration verified.' },
        ],
        inclusions: [
          'Internal dust cleaning and thermal paste renewal',
          'Operating system updates and cleanup',
          'Hardware diagnostics and health report',
          'Antivirus and backup verification',
          'Remote support between visits',
          'All labour charges',
        ],
        exclusions: [
          'Hardware part replacement',
          'Liquid or physical damage',
          'Licensed software purchases',
          'Data recovery from failed drives',
        ],
        faqs: [
          { question: 'Do you support both Windows and macOS?', answer: 'Yes, both are covered.' },
          { question: 'Is remote support included?', answer: 'Remote support is included on Gold and Diamond between scheduled visits.' },
        ],
        plans: planLadder({
          silver: { price: 1999, mrp: 2499 },
          gold: { price: 3999, mrp: 4999 },
          diamond: { price: 6499, mrp: 7999 },
          inspectionFee: 0,
          unit: 'machine',
        }),
      },
      {
        slug: 'printer-scanner',
        name: 'Printer & Scanner',
        tagline: 'Head cleaning, calibration and repair cover',
        description:
          'Scheduled maintenance for inkjet and laser printers — head cleaning, roller '
          + 'servicing, calibration and jam repairs.',
        icon: 'printer',
        displayOrder: 1,
        highlights: [
          { icon: 'sparkles', title: 'Print head cleaning', description: 'Streaks and blocked nozzles cleared at every visit.' },
          { icon: 'layers', title: 'Roller and tray servicing', description: 'Paper feed rollers cleaned so jams stop happening.' },
          { icon: 'ruler', title: 'Colour calibration', description: 'Alignment and colour accuracy restored.' },
        ],
        inclusions: [
          'Print head and nozzle cleaning',
          'Roller and paper path servicing',
          'Alignment and colour calibration',
          'Paper jam and feed repairs',
          'All labour charges',
        ],
        exclusions: ['Cartridges, toner and ink', 'Drum unit replacement', 'Physical damage'],
        faqs: [{ question: 'Is toner included?', answer: 'No — consumables like ink, toner and drums are charged separately.' }],
        plans: planLadder({
          silver: { price: 1499, mrp: 1899 },
          gold: { price: 2799, mrp: 3499 },
          diamond: { price: 4299, mrp: 5499 },
          inspectionFee: 149,
          unit: 'printer',
        }),
      },
      {
        slug: 'network-wifi',
        name: 'Network & WiFi',
        tagline: 'Routers, switches and cabling upkeep',
        description:
          'Keep the office connected — router and switch maintenance, WiFi coverage tuning '
          + 'and structured cabling checks.',
        icon: 'wifi',
        displayOrder: 2,
        highlights: [
          { icon: 'wifi', title: 'WiFi coverage survey', description: 'Dead zones found and access points re-tuned.' },
          { icon: 'network', title: 'Router and switch upkeep', description: 'Firmware updates and configuration backups every visit.' },
          { icon: 'cable', title: 'Cabling checks', description: 'Patch panels and LAN runs tested and re-terminated as needed.' },
        ],
        inclusions: [
          'Router and switch firmware updates',
          'WiFi coverage survey and channel tuning',
          'LAN cable testing and re-termination',
          'Configuration backup',
          'All labour charges',
        ],
        exclusions: ['Hardware purchases', 'ISP-side faults', 'New cabling installation projects'],
        faqs: [],
        plans: planLadder({
          silver: { price: 2999, mrp: 3799 },
          gold: { price: 5999, mrp: 7499 },
          diamond: { price: 9499, mrp: 11999 },
          inspectionFee: 299,
          unit: 'site',
        }),
      },
    ],
  },
];

const performer = { role: 'ADMIN', name: 'Demo seed', actionAt: new Date() };

const removeDemo = async () => {
  const categorySlugs = CATALOGUE.map((c) => c.slug);
  const categories = await AmcCategory.find({ slug: { $in: categorySlugs } }).select('_id').lean();
  const ids = categories.map((c) => c._id);
  if (!ids.length) {
    console.log('Nothing to clean — no demo categories found.');
    return;
  }
  const [plans, subs, cats] = await Promise.all([
    AmcPlan.deleteMany({ categoryId: { $in: ids } }),
    AmcSubcategory.deleteMany({ categoryId: { $in: ids } }),
    AmcCategory.deleteMany({ _id: { $in: ids } }),
  ]);
  console.log(`Removed ${cats.deletedCount} categories, ${subs.deletedCount} services, ${plans.deletedCount} plans.`);
};

const seed = async () => {
  let categoryCount = 0;
  let serviceCount = 0;
  let planCount = 0;

  for (const [categoryIndex, categoryDef] of CATALOGUE.entries()) {
    const { services, ...categoryFields } = categoryDef;
    const category = await AmcCategory.findOneAndUpdate(
      { slug: categoryFields.slug },
      {
        $set: {
          ...categoryFields,
          displayOrder: categoryFields.displayOrder ?? categoryIndex,
          status: 'active',
          isDeleted: false,
          deletedAt: null,
          updatedBy: performer,
        },
        $setOnInsert: { createdBy: performer },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    );
    categoryCount += 1;

    for (const [serviceIndex, serviceDef] of services.entries()) {
      const { plans, ...serviceFields } = serviceDef;
      const subcategory = await AmcSubcategory.findOneAndUpdate(
        { categoryId: category._id, slug: serviceFields.slug },
        {
          $set: {
            ...serviceFields,
            categoryId: category._id,
            displayOrder: serviceFields.displayOrder ?? serviceIndex,
            status: 'active',
            isDeleted: false,
            deletedAt: null,
            updatedBy: performer,
          },
          $setOnInsert: { createdBy: performer },
        },
        { new: true, upsert: true, setDefaultsOnInsert: true },
      );
      serviceCount += 1;

      for (const [planIndex, planDef] of plans.entries()) {
        const { slug, ...planFields } = planDef;
        await AmcPlan.findOneAndUpdate(
          { subcategoryId: subcategory._id, name: planFields.name },
          {
            $set: {
              ...planFields,
              categoryId: category._id,
              subcategoryId: subcategory._id,
              durationMonths: 12,
              billingCycle: 'yearly',
              directEnabled: true,
              displayOrder: planIndex,
              status: 'active',
              isDeleted: false,
              deletedAt: null,
              updatedBy: performer,
            },
            $setOnInsert: { createdBy: performer },
          },
          { new: true, upsert: true, setDefaultsOnInsert: true },
        );
        planCount += 1;
      }
    }
  }

  console.log(`Seeded ${categoryCount} categories, ${serviceCount} services, ${planCount} plans.`);
};

const run = async () => {
  if (!mongoUrl) throw new Error('No MongoDB URI found in environment. Check Backend/.env');
  console.log(`Connecting to ${mongoUrl.replace(/\/\/.*@/, '//***:***@')}`);
  await mongoose.connect(mongoUrl);
  console.log('Connected.');

  if (clean) await removeDemo();
  else await seed();

  await mongoose.disconnect();
  console.log('Done.');
};

run().catch(async (error) => {
  console.error(`Seed failed: ${error.message}`);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
