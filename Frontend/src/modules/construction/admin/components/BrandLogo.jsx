import { Award } from "lucide-react";

/** A brand's logo in a small rounded box, or a neutral badge when it has none. */
export default function BrandLogo({ brand, size = "h-10 w-10" }) {
  return brand?.logo ? (
    <img src={brand.logo} alt="" className={`${size} shrink-0 rounded-lg border border-gray-200 bg-white object-contain p-0.5`} />
  ) : (
    <span className={`${size} inline-flex shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-gray-50 text-gray-300`}>
      <Award className="h-[55%] w-[55%]" />
    </span>
  );
}
