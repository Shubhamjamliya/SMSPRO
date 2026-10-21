import { ShieldCheck, BadgeIndianRupee, Headphones } from "lucide-react";
import { useCompanyName } from "@food/hooks/useCompanyName";

const HIGHLIGHTS = [
  { id: "safe", label: "Safe rides", icon: ShieldCheck },
  { id: "fair", label: "Fair pricing", icon: BadgeIndianRupee },
  { id: "support", label: "24×7 support", icon: Headphones },
];

export default function BrandBanner() {
  const companyName = useCompanyName();

  return (
    <section
      className="relative overflow-hidden rounded-[1.35rem] bg-[linear-gradient(145deg,#0B2A5B_0%,#0F3A7D_60%,#1E4FA3_100%)] px-5 py-6 shadow-[0_14px_36px_rgba(11,42,91,0.32)]"
      aria-label="About Just Order Taxi"
    >
      <span
        className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-[#FF6A00]/25 blur-2xl"
        aria-hidden
      />
      <span
        className="pointer-events-none absolute -bottom-16 left-8 h-36 w-36 rounded-full bg-sky-300/20 blur-2xl"
        aria-hidden
      />

      <p className="relative text-[11px] font-semibold uppercase tracking-[0.18em] text-[#FF8A3D]">
        Just Order Taxi
      </p>
      <h3 className="relative mt-2 max-w-[18ch] text-xl font-semibold leading-snug tracking-tight text-white sm:max-w-none sm:text-2xl">
        {companyName || "Just Order"} — Made for India,
        <br className="hidden sm:block" /> Crafted in Indore.
      </h3>
      <p className="relative mt-2.5 max-w-md text-sm leading-relaxed text-white/75">
        Premium city rides with verified partners, transparent fares, and a
        booking experience built for everyday India.
      </p>

      <ul className="relative mt-5 flex flex-wrap gap-2">
        {HIGHLIGHTS.map(({ id, label, icon: Icon }) => (
          <li
            key={id}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white"
          >
            <Icon className="h-3.5 w-3.5 text-[#FF8A3D]" aria-hidden />
            {label}
          </li>
        ))}
      </ul>
    </section>
  );
}
