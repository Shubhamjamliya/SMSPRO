import { motion } from "framer-motion";
import { Clock3 } from "lucide-react";
import { formatInr } from "../../utils/mock/vehicles";

const EASE = [0.22, 1, 0.36, 1];

function VehicleVisual({ vehicle }) {
  if (vehicle.iconUrl) {
    return (
      <img
        src={vehicle.iconUrl}
        alt=""
        className="h-full w-full object-contain"
        loading="lazy"
      />
    );
  }
  return <span className="text-[34px] leading-none">{vehicle.icon}</span>;
}

/**
 * Ride types — the vehicle categories the rider can book, straight from the
 * admin-configured taxi vehicle types. Tapping one hands off to the booking flow.
 */
export default function RideTypesSection({
  vehicles = [],
  loading = false,
  onSelect,
}) {
  if (loading && !vehicles.length) {
    return (
      <div className="flex gap-3 overflow-hidden">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-[148px] w-[128px] shrink-0 animate-pulse rounded-[1.25rem] bg-white ring-1 ring-[#D5E3FA]"
          />
        ))}
      </div>
    );
  }

  if (!vehicles.length) return null;

  return (
    <div className="flex gap-3 overflow-x-auto overscroll-x-contain pb-2 no-scrollbar [-ms-overflow-style:none] [scrollbar-width:none]">
      {vehicles.map((v, i) => (
        <motion.button
          key={v.id}
          type="button"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.45, delay: Math.min(i, 6) * 0.07, ease: EASE }}
          whileHover={{ y: -4 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => onSelect?.(v)}
          className="group relative w-[128px] shrink-0 cursor-pointer overflow-hidden rounded-[1.25rem] border border-[#D5E3FA] bg-gradient-to-b from-white to-[#F4F8FF] p-3 text-left shadow-[0_6px_18px_rgba(11,42,91,0.08)] outline-none transition-colors duration-200 hover:border-[#2563EB]/50 focus-visible:ring-2 focus-visible:ring-[#2563EB]/40"
          aria-label={`${v.name}, from ${formatInr(v.baseFare)}`}
        >
          <span
            className="pointer-events-none absolute -right-6 -top-6 h-16 w-16 rounded-full bg-[#2563EB]/10 transition-transform duration-300 group-hover:scale-150"
            aria-hidden
          />
          <span className="relative flex h-14 items-center justify-center rounded-2xl bg-[#EEF4FF]">
            <motion.span
              className="flex h-10 w-12 items-center justify-center"
              animate={{ x: [0, 3, 0] }}
              transition={{
                duration: 3.2,
                repeat: Infinity,
                ease: "easeInOut",
                delay: i * 0.3,
              }}
            >
              <VehicleVisual vehicle={v} />
            </motion.span>
          </span>
          <p className="relative mt-2.5 truncate text-sm font-semibold text-[#0B2A5B]">
            {v.name}
          </p>
          <p className="relative mt-0.5 flex items-center gap-1 text-[11px] font-medium text-neutral-500">
            <Clock3 className="h-3 w-3" aria-hidden />
            {v.etaMins} min
          </p>
          <p className="relative mt-1.5 text-[12px] font-semibold text-[#FF6A00]">
            from {formatInr(v.baseFare)}
          </p>
        </motion.button>
      ))}
    </div>
  );
}
