import { Button, Div, P, Span } from "@/dom/elements";
import { Form, Input, Option, Select, Textarea } from "@/dom/forms";
import { useEffect, useMemo, useState } from "react"
import useRestaurantBackNavigation from "@/modules/Food/hooks/useRestaurantBackNavigation"
import { Loader2, Send, TicketX, MessageSquarePlus } from "@/dom/lucide"
import { restaurantAPI } from "@/services/api"
import { toast } from "@/dom/toast"
import RestaurantPageShell from "@/modules/Food/components/restaurant/RestaurantPageShell"

const CATEGORY_OPTIONS = [
  { value: "orders", label: "Orders" },
  { value: "payments", label: "Payments" },
  { value: "menu", label: "Menu" },
  { value: "restaurant", label: "Restaurant Profile" },
  { value: "technical", label: "Technical" },
  { value: "other", label: "Other" },
]

const PRIORITY_OPTIONS = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
]

const STATUS_OPTIONS = [
  { value: "", label: "All" },
  { value: "open", label: "Open" },
  { value: "in-progress", label: "In Progress" },
  { value: "resolved", label: "Resolved" },
]

const getStatusStyle = (status) => {
  if (status === "resolved")   return "bg-green-50 text-green-700 border-green-200"
  if (status === "in-progress") return "bg-blue-50 text-blue-700 border-blue-200"
  return "bg-amber-50 text-amber-700 border-amber-200"
}

const inputCls = "w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500/30 transition-colors"

export default function RestaurantSupport() {
  const goBack = useRestaurantBackNavigation()
  const [tickets, setTickets] = useState([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [statusFilter, setStatusFilter] = useState("")
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ category: "orders", issueType: "", subject: "", orderRef: "", priority: "medium", description: "" })

  const stats = useMemo(() => {
    const total = tickets.length
    const open = tickets.filter(t => t.status === "open").length
    const inProgress = tickets.filter(t => t.status === "in-progress").length
    const resolved = tickets.filter(t => t.status === "resolved").length
    return { total, open, inProgress, resolved }
  }, [tickets])

  const loadTickets = async () => {
    try {
      setLoading(true)
      const response = await restaurantAPI.getSupportTickets({ status: statusFilter || undefined, limit: 100, page: 1 })
      setTickets(response?.data?.data?.tickets || [])
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to load tickets")
      setTickets([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadTickets() }, [statusFilter])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.issueType.trim()) { toast.error("Issue type is required"); return }
    try {
      setSubmitting(true)
      await restaurantAPI.createSupportTicket({
        category: form.category, issueType: form.issueType.trim(), subject: form.subject.trim(),
        orderRef: form.orderRef.trim(), priority: form.priority, description: form.description.trim(),
      })
      toast.success("Support ticket submitted")
      setForm(prev => ({ ...prev, issueType: "", subject: "", orderRef: "", description: "" }))
      setShowForm(false)
      await loadTickets()
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to submit ticket")
    } finally {
      setSubmitting(false)
    }
  }

  const setField = (key) => (e) => setForm(prev => ({ ...prev, [key]: e.target.value }))

  return (
    <RestaurantPageShell
      title="Support"
      subtitle="Raise and track your support requests"
      onBack={goBack}
      maxWidth="2xl"
      contentClassName="space-y-4"
      actions={(
        <Button
          onClick={() => setShowForm(v => !v)}
          className="flex items-center gap-1.5 px-3.5 py-2 bg-orange-500 text-white text-xs font-bold rounded-xl"
        >
          <MessageSquarePlus className="w-3.5 h-3.5" strokeWidth={2.5} />
          New Ticket
        </Button>
      )}
    >
        {/* Stats */}
        <Div className="grid grid-cols-4 gap-2">
          {[
            { label: "Total",       value: stats.total,      cls: "text-gray-900" },
            { label: "Open",        value: stats.open,       cls: "text-amber-600" },
            { label: "In Progress", value: stats.inProgress, cls: "text-blue-600" },
            { label: "Resolved",    value: stats.resolved,   cls: "text-green-600" },
          ].map(({ label, value, cls }) => (
            <Div key={label} className="bg-white rounded-xl border border-gray-100 p-3 text-center">
              <P className={`text-xl font-black ${cls}`}>{value}</P>
              <P className="text-[10px] text-gray-400 mt-0.5">{label}</P>
            </Div>
          ))}
        </Div>

        {/* New ticket form */}
        {showForm && (
          <Form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-gray-100 p-4 space-y-3">
            <P className="text-sm font-bold text-gray-900">New support ticket</P>

            <Div className="grid grid-cols-2 gap-3">
              <Select value={form.category} onChange={setField("category")} className={inputCls}>
                {CATEGORY_OPTIONS.map(o => <Option key={o.value} value={o.value}>{o.label}</Option>)}
              </Select>
              <Select value={form.priority} onChange={setField("priority")} className={inputCls}>
                {PRIORITY_OPTIONS.map(o => <Option key={o.value} value={o.value}>{o.label}</Option>)}
              </Select>
            </Div>

            <Input value={form.issueType} onChange={setField("issueType")} placeholder="Issue type (required)" className={inputCls} maxLength={120} />
            <Input value={form.subject} onChange={setField("subject")} placeholder="Short subject" className={inputCls} maxLength={180} />
            <Input value={form.orderRef} onChange={setField("orderRef")} placeholder="Order ID (optional)" className={inputCls} maxLength={80} />
            <Textarea
              value={form.description} onChange={setField("description")}
              placeholder="Describe your issue in detail…"
              className={`${inputCls} min-h-[96px] resize-none`}
              maxLength={1000}
            />

            <Button
              type="submit" disabled={submitting}
              className="w-full h-11 bg-orange-500 disabled:opacity-60 text-white font-semibold text-sm rounded-xl transition-colors flex items-center justify-center gap-2"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" strokeWidth={2.5} />}
              Submit Ticket
            </Button>
          </Form>
        )}

        {/* Ticket list */}
        <Div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          <Div className="px-4 py-3 border-b border-gray-50 flex items-center justify-between gap-3">
            <P className="text-sm font-bold text-gray-900">My Tickets</P>
            <Select
              value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
              className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs bg-white text-gray-700"
            >
              {STATUS_OPTIONS.map(o => <Option key={o.value || "all"} value={o.value}>{o.label}</Option>)}
            </Select>
          </Div>

          {loading ? (
            <Div className="flex items-center justify-center py-12 gap-2">
              <Loader2 className="w-5 h-5 text-gray-300 animate-spin" />
            </Div>
          ) : tickets.length === 0 ? (
            <Div className="flex flex-col items-center py-12 text-center">
              <TicketX className="w-10 h-10 text-gray-200 mb-3" strokeWidth={1.5} />
              <P className="text-sm text-gray-400">No tickets found</P>
            </Div>
          ) : (
            <Div className="divide-y divide-gray-50">
              {tickets.map((ticket) => (
                <Div key={ticket._id} className="px-4 py-3.5">
                  <Div className="flex items-center justify-between gap-2 mb-1.5">
                    <P className="text-[10px] font-semibold text-gray-400">
                      #{String(ticket._id).slice(-6)} · {new Date(ticket.createdAt).toLocaleDateString("en-IN")}
                    </P>
                    <Span className={`text-[10px] px-2 py-0.5 rounded-full border font-bold capitalize ${getStatusStyle(ticket.status)}`}>
                      {ticket.status}
                    </Span>
                  </Div>
                  <P className="text-sm font-bold text-gray-900">{ticket.issueType}</P>
                  {ticket.subject && <P className="text-xs text-gray-500 mt-0.5">{ticket.subject}</P>}
                  {ticket.orderRef && <P className="text-xs text-gray-400 mt-0.5">Order: {ticket.orderRef}</P>}
                  {ticket.description && (
                    <P className="text-sm text-gray-600 mt-2 leading-relaxed whitespace-pre-wrap">{ticket.description}</P>
                  )}
                  {ticket.adminResponse && (
                    <Div className="mt-3 rounded-xl border border-blue-200 bg-blue-50 p-3">
                      <P className="text-[10px] font-bold text-blue-600 uppercase tracking-wider mb-1">Admin Response</P>
                      <P className="text-sm text-blue-900 whitespace-pre-wrap">{ticket.adminResponse}</P>
                    </Div>
                  )}
                </Div>
              ))}
            </Div>
          )}
        </Div>
    </RestaurantPageShell>
  )
}
