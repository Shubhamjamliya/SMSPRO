import { Div, H2, P } from "@/dom/elements";
import { Leaf, ExternalLink } from "@/dom/lucide"
import { useCompanyName } from "@/modules/Food/hooks/useCompanyName"
import RestaurantPageShell from "@/modules/Food/components/restaurant/RestaurantPageShell"

export default function Hyperpure() {
  const companyName = useCompanyName()
  return (
    <RestaurantPageShell
      title="Hyperpure"
      subtitle="Fresh ingredients sourcing"
      maxWidth="lg"
      contentClassName="py-16 flex flex-col items-center text-center"
    >
        <Div className="w-20 h-20 bg-green-50 rounded-3xl flex items-center justify-center mb-5">
          <Leaf className="w-10 h-10 text-green-500" strokeWidth={1.5} />
        </Div>
        <H2 className="text-lg font-bold text-gray-900 mb-2">Coming Soon</H2>
        <P className="text-sm text-gray-500 leading-relaxed max-w-xs">
          Hyperpure sourcing integration is under development. Order fresh, high-quality ingredients directly through {companyName}.
        </P>
        <Div className="mt-6 flex items-center gap-1.5 text-xs font-medium text-green-600">
          <ExternalLink className="w-3.5 h-3.5" />
          Integration coming soon
        </Div>
    </RestaurantPageShell>
  )
}
