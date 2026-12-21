import { Div, H2, P } from "@/dom/elements";
import { ChefHat, Star } from "@/dom/lucide"
import RestaurantPageShell from "@/modules/Food/components/restaurant/RestaurantPageShell"

export default function DishRatings() {
  return (
    <RestaurantPageShell
      title="Dish Ratings"
      subtitle="Customer reviews for individual dishes"
      maxWidth="lg"
      contentClassName="py-16 flex flex-col items-center text-center"
    >
      <Div className="w-20 h-20 bg-amber-50 rounded-3xl flex items-center justify-center mb-5 relative">
        <ChefHat className="w-10 h-10 text-amber-500" strokeWidth={1.5} />
        <Div className="absolute -top-1 -right-1 w-6 h-6 bg-amber-400 rounded-full flex items-center justify-center">
          <Star className="w-3.5 h-3.5 text-white" fill="white" strokeWidth={0} />
        </Div>
      </Div>
      <H2 className="text-lg font-bold text-gray-900 mb-2">No dish ratings yet</H2>
      <P className="text-sm text-gray-500 leading-relaxed max-w-xs">
        When customers rate your individual dishes, their reviews will show up here to help you improve your menu.
      </P>
    </RestaurantPageShell>
  )
}
