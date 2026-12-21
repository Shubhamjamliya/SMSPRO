import { Div, H2, P } from "@/dom/elements";
import { motion } from "@/dom/motion"
import useRestaurantBackNavigation from "@/modules/Food/hooks/useRestaurantBackNavigation"
import RestaurantPageShell from "@/modules/Food/components/restaurant/RestaurantPageShell"
import { useEffect, useState } from "react"
import api, { API_ENDPOINTS } from "@/services/api"

export default function TermsAndConditionsPage() {
  const goBack = useRestaurantBackNavigation()
  const [loading, setLoading] = useState(true)
  const [termsData, setTermsData] = useState({ title: "Terms and Conditions", content: "", updatedAt: "" })

  useEffect(() => {
    const fetchTerms = async () => {
      try {
        const response = await api.get(`${API_ENDPOINTS.ADMIN.TERMS_PUBLIC}?role=restaurant`)
        if (response?.data?.success) {
          const payload = response?.data?.data || {}
          setTermsData({
            title: payload?.title || "Terms and Conditions",
            content: payload?.content || "",
            updatedAt: payload?.updatedAt || ""
          })
        }
      } catch (_) {
      } finally {
        setLoading(false)
      }
    }

    fetchTerms()
  }, [])

  return (
    <RestaurantPageShell
      title="Terms & Conditions"
      onBack={goBack}
      maxWidth="2xl"
    >
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 space-y-6"
      >
        <Div className="space-y-4">
          <H2 className="text-2xl font-bold text-gray-900">{termsData.title || "Terms and Conditions"}</H2>
          <P className="text-sm text-gray-600">
            Last updated: {(termsData.updatedAt ? new Date(termsData.updatedAt) : new Date()).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
          </P>
        </Div>

        {loading ? (
          <P className="text-sm text-gray-500">Loading terms...</P>
        ) : termsData.content ? (
          <Div
            className="prose prose-sm max-w-none text-sm text-gray-700 leading-relaxed"
            dangerouslySetInnerHTML={{ __html: termsData.content }}
          />
        ) : (
          <P className="text-sm text-gray-500">No terms content available.</P>
        )}
      </motion.div>
    </RestaurantPageShell>
  )
}
