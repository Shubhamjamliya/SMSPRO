// @native
import { Button, Div, P, Span } from "@/dom/elements";
import { useState } from "react"
import useRestaurantBackNavigation from "@/modules/Food/hooks/useRestaurantBackNavigation"
import RestaurantPageShell from "@/modules/Food/components/restaurant/RestaurantPageShell"
import { motion, AnimatePresence } from "@/dom/motion"
import { Star, ChevronDown, ThumbsUp, ThumbsDown, MessageSquare } from "@/dom/lucide"

const accordionItems = [
  { id: 1, question: "How is my restaurant's rating calculated?", answer: "Your rating is the average of all customer ratings received from delivery and dining orders. More recent reviews are weighted slightly higher." },
  { id: 2, question: "Why am I not getting ratings on all orders?", answer: "Not all customers leave ratings. About 30–40% of customers typically provide feedback. Some may skip the step or have different order types." },
  { id: 3, question: "Can I contact a customer about a rating?", answer: "You can reach customers via the order details page if they shared a phone number. Please be respectful and professional in all interactions." },
  { id: 4, question: "How to raise a concern about a delivery-related rating?", answer: "Navigate to the specific order details, tap 'Raise Concern', and select 'Delivery Partner Issue' to flag it for review." },
  { id: 5, question: "What if I disagree with a rating?", answer: "You can reply publicly to a review to address concerns professionally, or raise a concern if you believe the rating violates our guidelines." },
  { id: 6, question: "How can I reply to a customer review?", answer: "Go to the Reviews section in your dashboard, find the review, and tap 'Reply'. Write a courteous and professional response." },
]

export default function RatingsReviews() {
  const goBack = useRestaurantBackNavigation()
  const [expandedItems, setExpandedItems] = useState(new Set())
  const [feedback, setFeedback] = useState(null) // null | "helpful" | "not_helpful"

  const toggleAccordion = (id) => {
    setExpandedItems(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  return (
    <RestaurantPageShell
      title="Ratings & Reviews"
      subtitle="Manage customer feedback and your rating"
      onBack={goBack}
      maxWidth="2xl"
      contentClassName="space-y-4"
    >
      {/* Rating summary card */}
      <Div className="bg-white rounded-2xl border border-gray-100 p-4 flex items-center gap-4">
        <Div className="w-16 h-16 bg-green-500 rounded-2xl flex flex-col items-center justify-center flex-shrink-0">
          <Span className="text-2xl font-bold text-white leading-none">4.0</Span>
          <Star className="w-4 h-4 text-white mt-0.5" fill="white" strokeWidth={0} />
        </Div>
        <Div className="flex-1 min-w-0">
          <P className="text-sm font-bold text-gray-900">Your restaurant rating</P>
          <P className="text-xs text-gray-400 mt-0.5">Based on customer orders</P>
          <Button className="mt-2 text-xs font-semibold text-orange-500 flex items-center gap-1">
            <MessageSquare className="w-3 h-3" strokeWidth={2} />
            View all reviews
          </Button>
        </Div>
      </Div>

      {/* FAQ accordion */}
      <Div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        <Div className="px-4 py-3 border-b border-gray-50">
          <P className="text-sm font-bold text-gray-900">Common questions</P>
        </Div>

        {accordionItems.map((item, idx) => {
          const isExpanded = expandedItems.has(item.id)
          const isLast = idx === accordionItems.length - 1
          return (
            <Div key={item.id} className={!isLast ? "border-b border-gray-50" : ""}>
              <Button
                onClick={() => toggleAccordion(item.id)}
                className="w-full flex items-center justify-between px-4 py-3.5 text-left gap-3"
              >
                <Span className="text-sm text-gray-800 font-medium leading-snug">{item.question}</Span>
                <ChevronDown
                  className={`w-4 h-4 text-gray-400 flex-shrink-0 transition-transform duration-200 ${isExpanded ? "rotate-180" : ""}`}
                  strokeWidth={2.5}
                />
              </Button>

              <AnimatePresence>
                {isExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <P className="px-4 pb-4 text-sm text-gray-500 leading-relaxed">
                      {item.answer}
                    </P>
                  </motion.div>
                )}
              </AnimatePresence>
            </Div>
          )
        })}
      </Div>

      {/* Feedback on FAQ */}
      <Div className="bg-white rounded-2xl border border-gray-100 p-4">
        {feedback === null ? (
          <>
            <P className="text-sm font-semibold text-gray-900 text-center mb-4">Was this helpful?</P>
            <Div className="grid grid-cols-2 gap-3">
              <Button
                onClick={() => setFeedback("helpful")}
                className="flex items-center justify-center gap-2 py-2.5 rounded-xl border-2 border-orange-500/30 bg-orange-500/5 text-orange-500 text-sm font-semibold transition-colors"
              >
                <ThumbsUp className="w-4 h-4" strokeWidth={2} />
                Yes, helpful
              </Button>
              <Button
                onClick={() => setFeedback("not_helpful")}
                className="flex items-center justify-center gap-2 py-2.5 rounded-xl border-2 border-gray-200 text-gray-500 text-sm font-semibold transition-colors"
              >
                <ThumbsDown className="w-4 h-4" strokeWidth={2} />
                Not helpful
              </Button>
            </Div>
          </>
        ) : feedback === "helpful" ? (
          <Div className="flex items-center justify-center gap-2 py-1">
            <ThumbsUp className="w-5 h-5 text-green-500" strokeWidth={2} />
            <P className="text-sm font-semibold text-green-600">Thanks for your feedback!</P>
          </Div>
        ) : (
          <Div className="text-center">
            <P className="text-sm font-semibold text-gray-700 mb-3">Sorry to hear that. Need more help?</P>
            <Button className="h-10 px-5 bg-orange-500 text-white text-sm font-semibold rounded-xl">
              Contact Support
            </Button>
          </Div>
        )}
      </Div>
    </RestaurantPageShell>
  )
}
