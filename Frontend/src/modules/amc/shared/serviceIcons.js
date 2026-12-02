import {
  Wrench, Droplets, PaintBucket, Paintbrush, Hammer, Zap, Bug, Home, ShieldCheck, Fan,
  Lightbulb, Key, Sparkles, Waves, Layers, BrickWall, DoorOpen, Cable, Plug, Construction,
  SprayCan, Trees, Thermometer, Flame, Wind, Warehouse, Ruler, HardHat,
  // Appliance and IT cover: RO units, ACs, laptops, printers, networks.
  GlassWater, Filter, AirVent, Snowflake, Refrigerator, WashingMachine, Microwave, Tv,
  Laptop, Monitor, Printer, Server, HardDrive, Cpu, Network, Wifi, Smartphone, Building2,
  // The "how it works" steps on the customer's home screen pick from these too.
  ClipboardList, Wallet, UserCheck, CalendarCheck, Clock, Phone, BadgeCheck, Truck, Receipt,
} from "lucide-react";

/**
 * The icons the office can give an AMC service. The admin form stores the key (the
 * lowercase name); anything unknown falls back to a wrench so a service never renders blank.
 */
export const SERVICE_ICONS = {
  wrench: Wrench,
  droplets: Droplets,
  paintbucket: PaintBucket,
  paintbrush: Paintbrush,
  hammer: Hammer,
  zap: Zap,
  bug: Bug,
  home: Home,
  shieldcheck: ShieldCheck,
  fan: Fan,
  lightbulb: Lightbulb,
  key: Key,
  sparkles: Sparkles,
  waves: Waves,
  layers: Layers,
  brickwall: BrickWall,
  dooropen: DoorOpen,
  cable: Cable,
  plug: Plug,
  construction: Construction,
  spraycan: SprayCan,
  trees: Trees,
  thermometer: Thermometer,
  flame: Flame,
  wind: Wind,
  warehouse: Warehouse,
  ruler: Ruler,
  hardhat: HardHat,
  glasswater: GlassWater,
  filter: Filter,
  airvent: AirVent,
  snowflake: Snowflake,
  refrigerator: Refrigerator,
  washingmachine: WashingMachine,
  microwave: Microwave,
  tv: Tv,
  laptop: Laptop,
  monitor: Monitor,
  printer: Printer,
  server: Server,
  harddrive: HardDrive,
  cpu: Cpu,
  network: Network,
  wifi: Wifi,
  smartphone: Smartphone,
  building2: Building2,
  clipboardlist: ClipboardList,
  wallet: Wallet,
  usercheck: UserCheck,
  calendarcheck: CalendarCheck,
  clock: Clock,
  phone: Phone,
  badgecheck: BadgeCheck,
  truck: Truck,
  receipt: Receipt,
};

export const SERVICE_ICON_KEYS = Object.keys(SERVICE_ICONS);

export const serviceIcon = (key) => SERVICE_ICONS[String(key || "").toLowerCase()] || Wrench;

/** Card accents per plan tier. Purely visual — the office picks the tier on the package. */
export const TIER_THEME = {
  silver: {
    label: "Silver",
    ring: "ring-slate-300",
    badge: "bg-slate-100 text-slate-700",
    head: "from-slate-500 to-slate-700",
    button: "bg-slate-800 hover:bg-slate-700",
  },
  gold: {
    label: "Gold",
    ring: "ring-amber-300",
    badge: "bg-amber-100 text-amber-800",
    head: "from-amber-500 to-orange-600",
    button: "bg-amber-600 hover:bg-amber-500",
  },
  diamond: {
    label: "Diamond",
    ring: "ring-cyan-300",
    badge: "bg-cyan-100 text-cyan-800",
    head: "from-cyan-500 to-blue-700",
    button: "bg-cyan-600 hover:bg-cyan-500",
  },
  platinum: {
    label: "Platinum",
    ring: "ring-indigo-300",
    badge: "bg-indigo-100 text-indigo-800",
    head: "from-indigo-500 to-violet-700",
    button: "bg-indigo-600 hover:bg-indigo-500",
  },
  other: {
    label: "Plan",
    ring: "ring-emerald-300",
    badge: "bg-emerald-100 text-emerald-800",
    head: "from-emerald-500 to-teal-700",
    button: "bg-emerald-600 hover:bg-emerald-500",
  },
};

export const tierTheme = (tier) => TIER_THEME[tier] || TIER_THEME.other;
