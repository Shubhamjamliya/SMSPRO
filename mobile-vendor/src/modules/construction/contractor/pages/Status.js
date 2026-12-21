import { localStorage } from "@/dom/browser";
import { Button, Div, H1, H2, H3, Header, Li, P, Section, Span, Strong, Ul } from "@/dom/elements";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "@/dom/router";
import { toast } from "@/dom/toast";
import { CheckCircle2, Clock, FileText, LogOut, XCircle } from "@/dom/lucide";
import contractorApi from "@/modules/construction/contractor/services/contractorApi";
import { setContractorAuth, clearContractorAuth, getContractorUser } from "@/modules/construction/contractor/utils/authContractor";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

const DOC_LABEL = {
  contractor_license: "Contractor licence",
  business_registration: "Business registration",
  gst_certificate: "GST certificate",
  labour_license: "Labour licence",
  pf_registration: "PF registration",
  esi_registration: "ESI registration",
  insurance: "Insurance",
  trade_certificate: "Trade certificate",
  iso_certificate: "ISO certificate",
  other: "Document",
};

/**
 * BRD W4 — verification status.
 *
 * "Waiting without information is the main reason applicants give up", so this
 * screen always says exactly where the application stands and what is still
 * outstanding, document by document.
 */
export default function ContractorStatus() {
  const navigate = useNavigate();
  const [contractor, setContractor] = useState(getContractorUser());
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [me, docs] = await Promise.all([
        contractorApi.getMe(),
        contractorApi.listDocuments().catch(() => []),
      ]);
      setContractor(me);
      setDocuments(docs);
      // Keep the cached session in step, so the route guard sends them to the
      // dashboard the moment approval lands.
      const token = localStorage.getItem("auth_contractor");
      if (token) setContractorAuth(token, me);
      if (me?.status === "approved") navigate("/contractor/dashboard", { replace: true });
      if (me?.status === "onboarding" || me?.status === "rejected") {
        navigate("/contractor/register", { replace: true });
      }
    } catch (error) {
      toast.error(errorMessage(error, "Could not load your status"));
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => { load(); }, [load]);

  const signOut = () => {
    clearContractorAuth();
    navigate("/partners", { replace: true });
  };

  const pending = documents.filter((d) => d.status === "pending").length;
  const verified = documents.filter((d) => d.status === "verified").length;
  const rejected = documents.filter((d) => d.status === "rejected");

  return (
    <Div className="min-h-screen bg-white">
      <Header className="flex items-center justify-between border-b border-gray-100 px-4 py-3.5">
        <Div className="min-w-0">
          <H1 className="truncate text-[17px] font-bold tracking-tight text-gray-900">
            {contractor?.businessName || "Your registration"}
          </H1>
          {contractor?.contractorCode ? (
            <P className="text-xs text-gray-500">{contractor.contractorCode}</P>
          ) : null}
        </Div>
        <Button type="button" onClick={signOut} className="rounded-lg p-2 text-gray-500" aria-label="Sign out">
          <LogOut className="h-4.5 w-4.5" />
        </Button>
      </Header>

      <Div className="px-4 py-6">
        {loading ? (
          <Div className="space-y-3">
            <Div className="h-28 animate-pulse rounded-xl bg-gray-100" />
            <Div className="h-40 animate-pulse rounded-xl bg-gray-100" />
          </Div>
        ) : (
          <>
            <Div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <Div className="flex gap-3">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <Div>
                  <H2 className="text-[15px] font-bold text-amber-900">
                    Your registration is being verified
                  </H2>
                  <P className="mt-1 text-[13px] leading-relaxed text-amber-800">
                    Our team is checking your licences and registrations. This usually takes a
                    couple of working days. We will notify you as soon as it is done.
                  </P>
                  {contractor?.submittedAt ? (
                    <P className="mt-2 text-xs text-amber-700">
                      Submitted {new Date(contractor.submittedAt).toLocaleDateString("en-IN", {
                        day: "numeric", month: "long", year: "numeric",
                      })}
                    </P>
                  ) : null}
                </Div>
              </Div>
            </Div>

            {rejected.length ? (
              <Div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4">
                <Div className="flex gap-3">
                  <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-500" />
                  <Div className="min-w-0">
                    <H3 className="text-sm font-bold text-red-900">
                      {rejected.length} document{rejected.length === 1 ? "" : "s"} need attention
                    </H3>
                    <Ul className="mt-1.5 space-y-1">
                      {rejected.map((d) => (
                        <Li key={d._id} className="text-[13px] leading-relaxed text-red-800">
                          <Strong>{d.label || DOC_LABEL[d.type]}</Strong>
                          {d.rejectionReason ? ` — ${d.rejectionReason}` : ""}
                        </Li>
                      ))}
                    </Ul>
                  </Div>
                </Div>
              </Div>
            ) : null}

            <Section className="mt-6">
              <Div className="mb-3 flex items-baseline justify-between">
                <H3 className="text-[13px] font-bold uppercase tracking-wider text-gray-500">
                  Your documents
                </H3>
                <Span className="text-xs text-gray-500 tabular-nums">
                  {verified} verified · {pending} pending
                </Span>
              </Div>

              <Ul className="space-y-2">
                {documents.map((d) => (
                  <Li key={d._id} className="flex items-center gap-3 rounded-xl border border-gray-200 p-3">
                    {d.status === "verified" ? (
                      <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-600" />
                    ) : d.status === "rejected" ? (
                      <XCircle className="h-4.5 w-4.5 shrink-0 text-red-500" />
                    ) : (
                      <FileText className="h-4.5 w-4.5 shrink-0 text-gray-400" />
                    )}
                    <Div className="min-w-0 flex-1">
                      <P className="truncate text-sm font-semibold text-gray-900">
                        {d.label || DOC_LABEL[d.type] || d.type}
                      </P>
                      <P className="text-xs text-gray-500">
                        {d.expiresAt
                          ? `Expires ${new Date(d.expiresAt).toLocaleDateString("en-IN")}`
                          : "No expiry"}
                      </P>
                    </Div>
                    <Span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      d.status === "verified" ? "bg-emerald-50 text-emerald-700"
                        : d.status === "rejected" ? "bg-red-50 text-red-700"
                          : "bg-amber-50 text-amber-700"}`}
                    >
                      {d.status}
                    </Span>
                  </Li>
                ))}
              </Ul>
            </Section>

            <Button
              type="button"
              onClick={() => { setLoading(true); load(); }}
              className="mt-6 w-full rounded-xl border border-gray-300 py-3 text-sm font-semibold text-gray-700"
            >
              Check again
            </Button>
          </>
        )}
      </Div>
    </Div>
  );
}
