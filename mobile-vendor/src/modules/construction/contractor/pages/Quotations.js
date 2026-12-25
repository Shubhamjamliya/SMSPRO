import { Button, Div, H2, Li, P, Section, Span, Ul } from "@/dom/elements";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "@/dom/router";
import { toast } from "@/dom/toast";
import { Building2, ChevronRight, FileText } from "@/dom/lucide";
import contractorApi from "@/modules/construction/contractor/services/contractorApi";
import { fullMoney, shortDate } from "@/modules/construction/shared/format";
import ContractorShell from "@/modules/construction/contractor/components/ContractorShell";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

/** How the office's quotation on a site visit is described to the contractor. */
const VISIT_QUOTE = {
  pending_contractor: { label: "Needs your confirmation", tone: "bg-amber-50 text-amber-700" },
  sent: { label: "Sent to customer", tone: "bg-blue-50 text-blue-700" },
  accepted: { label: "Accepted", tone: "bg-emerald-50 text-emerald-700" },
  rejected: { label: "Declined", tone: "bg-red-50 text-red-700" },
  cancelled: { label: "Cancelled by office", tone: "bg-slate-100 text-slate-600" },
};

/**
 * Quotations on a paid site visit (package, budget-friendly) — written by the
 * office from the report the contractor sent, so they are read-only here and
 * open the visit they belong to.
 */
export default function Quotations() {
  const navigate = useNavigate();
  const [visitQuotes, setVisitQuotes] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const visits = await contractorApi.listPackageVisits();
      setVisitQuotes(visits.filter((v) => v.contract));
    } catch (error) {
      toast.error(errorMessage(error, "Could not load your quotations"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <ContractorShell title="Quotations" subtitle={`${visitQuotes.length} total`}>
      {loading ? (
        <Div className="space-y-2.5">
          {[0, 1, 2].map((i) => <Div key={i} className="h-20 animate-pulse rounded-xl bg-gray-100" />)}
        </Div>
      ) : visitQuotes.length === 0 ? (
        <Div className="flex flex-col items-center justify-center px-6 py-20 text-center">
          <Div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gray-100 text-gray-400">
            <FileText className="h-7 w-7" />
          </Div>
          <H2 className="text-base font-semibold text-gray-900">No quotations yet</H2>
          <P className="mt-1.5 max-w-xs text-sm leading-relaxed text-gray-500">
            Once you take on a site visit and send in your report, the office writes the price
            here for the customer to accept.
          </P>
          <Button
            type="button"
            onClick={() => navigate("/contractor/package-requests")}
            className="mt-5 rounded-xl bg-orange-500 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Go to your visit requests
          </Button>
        </Div>
      ) : (
        <Section>
          <P className="mb-2.5 text-xs leading-relaxed text-gray-500">
            <Building2 className="mr-1 inline h-3.5 w-3.5" />
            Written by the office from the report you sent. You cannot edit these; open the visit
            to see the full record.
          </P>
          <Ul className="space-y-2.5">
            {visitQuotes.map((v) => {
              const state = VISIT_QUOTE[v.contract.status] || VISIT_QUOTE.sent;
              return (
                <Li key={v.id}>
                  <Button
                    type="button"
                    onClick={() => navigate(`/contractor/package-requests/${v.id}`)}
                    className="flex w-full items-center gap-3 rounded-xl border border-gray-200 p-3.5 text-left"
                  >
                    <Div className="min-w-0 flex-1">
                      <P className="truncate text-sm font-semibold text-gray-900">{v.package?.name}</P>
                      <P className="mt-0.5 font-mono text-[11px] text-gray-400">
                        {v.contract.number} · {v.reference}
                      </P>
                      <Div className="mt-1.5 flex items-center gap-2">
                        <Span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${state.tone}`}>
                          {state.label}
                        </Span>
                        <Span className="text-[11px] text-gray-400">
                          {v.site?.city} · {shortDate(v.contract.respondedAt || v.contract.sentAt)}
                        </Span>
                      </Div>
                    </Div>
                    <P className="shrink-0 text-sm font-bold tabular-nums text-gray-900">{fullMoney(v.contract.price)}</P>
                    <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
                  </Button>
                </Li>
              );
            })}
          </Ul>
        </Section>
      )}
    </ContractorShell>
  );
}
