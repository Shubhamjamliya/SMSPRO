import { Button, Div, H2, P, Span } from "@/dom/elements";
import { useState } from "react"
import useRestaurantBackNavigation from "@/modules/Food/hooks/useRestaurantBackNavigation"
import { motion } from "@/dom/motion"
import { CheckCircle2, Smile } from "@/dom/lucide"
import api from "@/services/api"
import { API_ENDPOINTS } from "@/services/api/config"
import { toast } from "@/dom/toast"
import { useCompanyName } from "@/modules/Food/hooks/useCompanyName"
import { Modal } from "@/modules/Food/components/restaurant/Modal"
import RestaurantPageShell from "@/modules/Food/components/restaurant/RestaurantPageShell"

const debugError = (...args) => {}

const LABELS = ["😞", "😕", "😐", "🙂", "😊", "😁", "😄", "🤩", "⭐", "🔥", "💯"]

export default function ShareFeedback() {
  const companyName = useCompanyName()
  const goBack = useRestaurantBackNavigation()
  const [rating, setRating] = useState(null)
  const [showThanks, setShowThanks] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleContinue = async () => {
    if (rating === null) return
    try {
      setIsSubmitting(true)
      const response = await api.post(API_ENDPOINTS.ADMIN.FEEDBACK_EXPERIENCE_CREATE, {
        rating: Math.ceil(rating / 2) || 1,
        module: "restaurant",
        comment: `User rated ${rating}/10 overall experience`,
      })
      if (response.data?.success) {
        setShowThanks(true)
      } else {
        throw new Error(response.data?.message || "Failed to submit")
      }
    } catch (error) {
      debugError("Error submitting feedback:", error)
      toast.error(error.message || "Failed to save feedback")
    } finally {
      setIsSubmitting(false)
    }
  }

  const emoji = LABELS[rating ?? 5]

  return (
    <RestaurantPageShell
      title="Share Feedback"
      subtitle="Help us improve your experience"
      onBack={goBack}
      maxWidth="lg"
      contentClassName="flex flex-col"
    >
      <Div className="py-4 flex flex-col">
        {/* Emoji */}
        <Div className="flex flex-col items-center mb-10">
          <motion.div
            key={rating ?? "default"}
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 400, damping: 22 }}
            className="text-7xl mb-4 select-none"
          >
            {rating !== null ? emoji : <Smile className="w-20 h-20 text-gray-200" strokeWidth={1} />}
          </motion.div>
          <P className="text-sm text-gray-500">Overall experience with</P>
          <P className="text-lg font-bold text-gray-900 mt-0.5">{companyName}</P>
        </Div>

        {/* Rating grid */}
        <Div className="bg-white rounded-2xl border border-gray-100 p-4 mb-4">
          <P className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-4 text-center">
            How would you rate us? (0–10)
          </P>
          <Div className="grid grid-cols-6 gap-1.5">
            {Array.from({ length: 11 }, (_, i) => i).map((num) => {
              const isActive = rating === num
              return (
                <motion.button
                  key={num}
                  type="button"
                  onClick={() => setRating(num)}
                  whileTap={{ scale: 0.85 }}
                  className={`aspect-square rounded-xl text-sm font-bold transition-colors ${
                    isActive
                      ? "bg-orange-500 text-white"
                      : "bg-gray-100 text-gray-600"
                  }`}
                >
                  {num}
                </motion.button>
              )
            })}
          </Div>
          <Div className="flex justify-between mt-2">
            <Span className="text-[10px] text-red-400 font-medium">Very Bad</Span>
            <Span className="text-[10px] text-green-500 font-medium">Very Good</Span>
          </Div>
        </Div>

        {rating !== null && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center"
          >
            <P className="text-sm text-gray-500">
              You selected <Span className="font-bold text-orange-500">{rating}/10</Span>
            </P>
          </motion.div>
        )}
      </Div>

      <Div className="mt-4 pt-4 border-t border-gray-100">
        <Button
          onClick={handleContinue}
          disabled={rating === null || isSubmitting}
          className="w-full h-12 bg-orange-500 disabled:bg-gray-100 disabled:text-gray-400 text-white font-semibold text-sm rounded-2xl active:scale-[0.98] transition-all flex items-center justify-center gap-2"
        >
          {isSubmitting
            ? <><Span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Submitting…</>
            : "Submit Feedback"
          }
        </Button>
      </Div>

      {/* Thank you modal */}
      <Modal
        open={showThanks}
        onClose={() => { setShowThanks(false); goBack() }}
        size="sm"
        showClose={false}
      >
        <Div className="text-center pt-2">
          <Div className="w-16 h-16 bg-green-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-9 h-9 text-green-600" strokeWidth={1.5} />
          </Div>
          <H2 className="text-lg font-bold text-gray-900 mb-2">Thanks for sharing!</H2>
          <P className="text-sm text-gray-500 mb-6">
            Your feedback helps us improve {companyName} for everyone.
          </P>
          <Button
            onClick={() => { setShowThanks(false); goBack() }}
            className="w-full h-12 bg-orange-500 text-white font-semibold text-sm rounded-2xl"
          >
            Done
          </Button>
        </Div>
      </Modal>
    </RestaurantPageShell>
  )
}
