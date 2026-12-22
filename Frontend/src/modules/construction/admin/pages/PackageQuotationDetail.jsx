import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, MapPin, Phone } from "lucide-react";
import { StatusBadge } from "@/shared/components/admin";
import constructionAdminApi from "../services/adminApi";
import { ContractPanel, SiteVisitSection } from "../components/PackageQuotation";
import RequestTimeline from "../components/RequestTimeline";
import { dateTime, fullMoney } from "../../shared/format";
import { CN_ADMIN_PAGE_CLASS } from "../utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

/** Where each kind of quotation's list lives, so "back" returns to the right one. */
const LIST_PATH = {
  residential: "/admin/construction/end-to-end/residential/quotations",
  commercial: "/admin/construction/end-to-end/commercial/quotations",
  budget_service: "/admin/construction/budget-friendly/quotations",
};

const STATE = {
  awaiting: { label: "To quote", tone: "warning" },
  pending_contractor: { label: "With contractor", tone: "warning" },
  sent: { label: "Awaiting customer", tone: "info" },
  accepted: { label: "Accepted", tone: "success" },
  rejected: { label: "Declined", tone: "danger" },
};

const stateOf = (row) => {
  const status = row.contract?.status;
  return !status || status === "none" ? "awaiting" : status;
};

const shortRef = (row) => `#${String(row._id).slice(-6).toUpperCase()}`;

/**
 * One quotation on its own page: the booking and the contractor's site visit report on the left,
 * the quotation (the form that prices it, or the one already sent) on the right. It has its own
 * address, so a half-built quote survives a refresh and can be sent to another admin.
 */
export default function PackageQuotationDetail({ segment = "residential", api = constructionAdminApi }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const listPath = LIST_PATH[segment] || LIST_PATH.residential;

  const load = useCallback(async () => {
    try {
      setRequest(await api.getPackageRequest(id));
    } catch (error) {
      toast.error(errorMessage(error, "Could not load this quotation"));
    } finally {
      setLoading(false);
    }
  }, [api, id]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className={CN_ADMIN_PAGE_CLASS}>
        <div className="h-8 w-64 animate-pulse rounded bg-gray-100" />
        <div className="mt-4 grid gap-5 xl:grid-cols-2">
          <div className="h-96 animate-pulse rounded-xl bg-gray-50" />
          <div className="h-96 animate-pulse rounded-xl bg-gray-50" />
        </div>
      </div>
    );
  }

  if (!request) {
    return (
      <div className={CN_ADMIN_PAGE_CLASS}>
        <p className="py-16 text-center text-sm text-gray-500">This quotation could not be found.</p>
        <div className="text-center">
          <Link to={listPath} className="text-sm font-semibold text-[#FF6A00] hover:underline">Back to quotations</Link>
        </div>
      </div>
    );
  }

  const info = STATE[stateOf(request)];

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <button
        type="button"
        onClick={() => navigate(listPath)}
        className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-gray-500 hover:text-gray-800"
      >
        <ArrowLeft className="h-4 w-4" /> All quotations
      </button>

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold tracking-tight text-gray-900">
          {request.contract?.number ? `Quotation ${request.contract.number}` : `Quotation for request ${shortRef(request)}`}
        </h1>
        <StatusBadge tone={info.tone} label={info.label} />
        <span className="text-sm text-gray-500">
          {request.contact?.name} · {request.package?.name}
        </span>
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-2 xl:gap-x-6">
        {/* Left: who it is for and what the contractor found */}
        <div className="min-w-0 space-y-5">
        <div className="grid gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Customer</p>
            <p className="mt-1 font-semibold text-gray-900">{request.contact?.name}</p>
            <a
              href={`tel:${request.contact?.phone}`}
              className="mt-0.5 inline-flex items-center gap-1.5 text-[#FF6A00] hover:underline"
            >
              <Phone className="h-3.5 w-3.5" />
              {request.contact?.phone}
            </a>
          </div>
          <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Site</p>
            <p className="mt-1 flex items-start gap-1.5 text-gray-900">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" />
              <span>
                {request.site?.address || [request.site?.city, request.site?.area].filter(Boolean).join(" · ")}
                {request.site?.landmark ? <span className="block text-xs text-gray-500">Landmark: {request.site.landmark}</span> : null}
              </span>
            </p>
            {request.site?.location?.coordinates?.length === 2 ? (
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${request.site.location.coordinates[1]},${request.site.location.coordinates[0]}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-block text-xs font-semibold text-[#FF6A00] hover:underline"
              >
                Open the pin in maps
              </a>
            ) : null}
            <p className="mt-0.5 text-xs text-gray-500">
              {request.package?.name} · estimate {fullMoney(request.estimatedCost)}
            </p>
          </div>
        </div>

        {/* The booking the quotation is for */}
        <div className="overflow-hidden rounded-xl border border-gray-200 text-sm">
          <div className="flex justify-between px-3 py-2.5">
            <span className="text-gray-500">Package</span>
            <span className="text-right font-medium text-gray-900">
              {request.package?.name} · {request.package?.segment}
            </span>
          </div>
          <div className="flex justify-between border-t border-gray-100 px-3 py-2.5">
            <span className="text-gray-500">Rate when booked</span>
            <span className="tabular-nums text-gray-900">
              {fullMoney(request.package?.price)} {request.package?.unit}
            </span>
          </div>
          <div className="flex justify-between border-t border-gray-100 px-3 py-2.5">
            <span className="text-gray-500">Area</span>
            <span className="tabular-nums text-gray-900">
              {Number(request.site?.totalBuiltUpArea || 0).toLocaleString("en-IN")} sq.ft ·{" "}
              {request.site?.floors} floor{request.site?.floors === 1 ? "" : "s"}
            </span>
          </div>
          <div className="flex justify-between border-t border-gray-100 px-3 py-2.5">
            <span className="text-gray-500">Contractor</span>
            <span className="text-right text-gray-900">
              {request.assignedContractorId?.businessName || "—"}
              {request.assignedContractorId?.phone ? (
                <a href={`tel:${request.assignedContractorId.phone}`} className="ml-2 text-[#FF6A00] hover:underline">
                  {request.assignedContractorId.phone}
                </a>
              ) : null}
            </span>
          </div>
          <div className="flex justify-between border-t border-gray-100 px-3 py-2.5">
            <span className="text-gray-500">Visiting fee</span>
            <span className="text-gray-900">
              {request.payment?.status === "paid"
                ? `Paid ${fullMoney(request.payment.amount)}${request.payment.paidAt ? ` · ${dateTime(request.payment.paidAt)}` : ""}`
                : request.payment?.status === "refunded"
                  ? "Refunded"
                  : "No fee"}
            </span>
          </div>
          {request.notes ? (
            <div className="border-t border-gray-100 px-3 py-2.5">
              <p className="text-xs text-gray-500">Customer's note</p>
              <p className="mt-0.5 whitespace-pre-wrap text-gray-900">{request.notes}</p>
            </div>
          ) : null}
        </div>

          <SiteVisitSection request={request} />

          {stateOf(request) === "awaiting" && !request.visit?.report ? (
            <p className="text-sm text-gray-500">The site visit report has not been sent yet.</p>
          ) : null}

          {/* Who did what on this booking; refreshed when the quotation changes. */}
          <RequestTimeline requestId={request._id} refreshKey={request.contract?.revision || 0} api={api} />
        </div>

        {/* Right: the quotation itself. It stays in view while the report on the left scrolls. */}
        <div className="min-w-0 xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)] xl:overflow-y-auto xl:pr-1">
          <ContractPanel key={`${request._id}-${request.contract?.revision || 0}`} request={request} onChanged={load} api={api} />
        </div>
      </div>
    </div>
  );
}
