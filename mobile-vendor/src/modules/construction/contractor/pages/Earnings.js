import { Button, Div, H2, Li, P, Section as ElSection, Span, Ul } from "@/dom/elements";
import { useEffect, useState } from "react";
import { useNavigate } from "@/dom/router";
import contractorApi from "@/modules/construction/contractor/services/contractorApi";
import ContractorShell from "@/modules/construction/contractor/components/ContractorShell";
import { fullMoney, shortDate } from "@/modules/construction/shared/format";

const SEGMENT_LABEL = {
  residential: "Residential",
  commercial: "Commercial",
  budget_service: "Budget Friendly",
};

const TABS = [
  ["paid", "Paid to you"],
  ["coming", "Coming to you"],
  ["fees", "Site visit fees"],
  ["projects", "By project"],
];

/**
 * BRD W17 — earnings and settlements.
 *
 * Customers pay the platform; once a customer approves a stage, the office pays the
 * contractor by hand, less the platform's commission and any retention. So the page answers,
 * in order: what have I earned, what is on its way, what has the platform taken (commission
 * and site visit fees), and which project is each rupee from.
 */
export default function Earnings() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("paid");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const result = await contractorApi.getEarnings();
        if (!cancelled) setData(result);
      } catch (err) {
        if (!cancelled) setError(err?.response?.data?.message || "Could not load your earnings");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  if (loading) {
    return (
      <ContractorShell wide title="Earnings">
        <Div className="space-y-3">
          <Div className="h-32 animate-pulse rounded-2xl bg-gray-100" />
          <Div className="h-48 animate-pulse rounded-2xl bg-gray-100" />
        </Div>
      </ContractorShell>
    );
  }

  if (error) {
    return (
      <ContractorShell wide title="Earnings">
        <P className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</P>
      </ContractorShell>
    );
  }

  const s = data?.summary || {};
  const paid = data?.paid || [];
  const toBePaid = data?.toBePaid || [];
  const awaiting = data?.awaiting || [];
  const fees = data?.siteVisitFees || [];
  const projects = data?.projects || [];
  const open = (projectId) => projectId && navigate(`/contractor/projects/${projectId}`);

  const counts = {
    paid: paid.length,
    coming: toBePaid.length + awaiting.length,
    fees: fees.length,
    projects: projects.length,
  };

  return (
    <ContractorShell wide title="Earnings" subtitle="What you have earned, and what the platform has taken">
      <Div className="space-y-4">
      {/* Headline */}
      <ElSection className="rounded-2xl bg-gradient-to-br from-emerald-600 to-emerald-700 p-5 text-white shadow-sm">
        <P className="text-xs font-medium text-emerald-100">Total earned</P>
        <P className="mt-1 text-3xl font-bold tabular-nums">{fullMoney(s.totalEarned)}</P>
        <P className="mt-1 text-xs text-emerald-100">
          Paid to you by our team, after commission and retention
        </P>
        {Number(s.toBePaid) > 0 && (
          <P className="mt-3 inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
            {fullMoney(s.toBePaid)} approved and on its way
          </P>
        )}
      </ElSection>

      <Div className="grid grid-cols-2 gap-3">
        <Figure label="Awaiting customer approval" value={s.awaitingApproval} tone="text-amber-700" note="Stages you have submitted" />
        <Figure label="Held for your projects" value={s.heldAgainstYourProjects} tone="text-blue-700" note="Customers have already paid this in" />
        <Figure label="Retention held back" value={s.retentionHeld} tone="text-gray-900" note="Released after the defect period" />
        <Figure label="Commission paid" value={s.commissionPaid} tone="text-rose-700" note="Kept by the platform on paid stages" />
        <Figure label="Site visit fees paid" value={s.siteVisitFeesPaid} tone="text-rose-700" note={Number(s.siteVisitFeesRefunded) > 0 ? `${fullMoney(s.siteVisitFeesRefunded)} refunded to you` : "Paid to the platform on accepting visits"} />
        <Figure
          label="Wallet balance"
          value={s.walletBalance}
          tone={Number(s.walletBalance) < 0 ? "text-rose-700" : "text-gray-900"}
          note={Number(s.walletBalance) < 0 ? "Recovered from your next payout" : "Site visit fees are taken from here"}
        />
      </Div>

      {/* Tabs */}
      <Div className="flex gap-1 overflow-x-auto border-b border-gray-200">
        {TABS.map(([value, label]) => (
          <Button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={`relative shrink-0 px-3.5 py-2.5 text-sm font-medium transition ${
              tab === value ? "text-gray-900" : "text-gray-500"
            }`}
          >
            {label}
            {counts[value] > 0 && (
              <Span className="ml-1.5 rounded-full bg-gray-100 px-1.5 text-[11px] text-gray-600">{counts[value]}</Span>
            )}
            {tab === value && <Span className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-gray-900" />}
          </Button>
        ))}
      </Div>

      {tab === "paid" && (
        <Section empty="Nothing has been paid to you yet. Once a customer approves a stage, our team pays you and it shows here." rows={paid}>
          {paid.map((p) => (
            <Row
              key={p._id}
              onClick={() => open(p.projectId)}
              title={p.name}
              sub={`${p.projectTitle || p.projectNumber || "Project"} · ${shortDate(p.paidAt)}${p.method ? ` · ${p.method}` : ""}${p.reference ? ` (ref ${p.reference})` : ""}`}
              detail={breakdown(p)}
              amount={`+${fullMoney(p.net)}`}
              tone="text-emerald-700"
            />
          ))}
        </Section>
      )}

      {tab === "coming" && (
        <Div className="space-y-4">
          <Section
            heading="Approved — waiting for our team to pay you"
            empty="No approved payments are waiting."
            rows={toBePaid}
          >
            {toBePaid.map((p) => (
              <Row
                key={p._id}
                onClick={() => open(p.projectId)}
                title={p.name}
                sub={`${p.projectTitle || p.projectNumber || "Project"} · approved ${shortDate(p.approvedAt)}`}
                detail={breakdown(p)}
                amount={fullMoney(p.net)}
                tone="text-blue-700"
              />
            ))}
          </Section>
          <Section
            heading="Submitted — waiting for the customer"
            empty="No stages are waiting for a customer."
            rows={awaiting}
          >
            {awaiting.map((p) => (
              <Row
                key={p._id}
                onClick={() => open(p.projectId)}
                title={p.name}
                sub={`${p.projectTitle || p.projectNumber || "Project"} · submitted ${shortDate(p.submittedAt)}`}
                amount={fullMoney(p.gross)}
                tone="text-amber-700"
              />
            ))}
          </Section>
        </Div>
      )}

      {tab === "fees" && (
        <Div className="space-y-3">
          <P className="rounded-xl bg-blue-50 px-4 py-3 text-xs leading-relaxed text-blue-800">
            You pay the platform a small fee when you accept a site visit request. If the customer
            goes on to accept the contract, the fee is refunded to you automatically.
          </P>
          <Section empty="You have not paid any site visit fees." rows={fees}>
            {fees.map((f) => (
              <Row
                key={f._id}
                title={f.packageName}
                sub={`${SEGMENT_LABEL[f.segment] || "Site visit"}${f.customerName ? ` · ${f.customerName}` : ""} · ${shortDate(f.chargedAt)}`}
                detail={f.refundedAt ? `Refunded ${shortDate(f.refundedAt)} — ${f.cancelled ? "booking cancelled" : "customer accepted the contract"}` : "Not refunded"}
                amount={f.refundedAt ? fullMoney(f.amount) : `−${fullMoney(f.amount)}`}
                tone={f.refundedAt ? "text-gray-400 line-through" : "text-rose-700"}
              />
            ))}
          </Section>
        </Div>
      )}

      {tab === "projects" && (
        <Section empty="You have no projects yet." rows={projects}>
          {projects.map((p) => (
            <Li key={p._id} className="px-4 py-3.5">
              <Button type="button" onClick={() => open(p._id)} className="block w-full text-left">
                <Div className="flex flex-wrap items-baseline justify-between gap-2">
                  <P className="truncate text-sm font-medium text-gray-900">
                    {p.title}
                    {p.segment ? <Span className="ml-2 text-xs font-normal text-gray-400">{SEGMENT_LABEL[p.segment] || ""}</Span> : null}
                  </P>
                  <P className="text-xs text-gray-500">{fullMoney(p.agreedValue)} contract</P>
                </Div>
                <Div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                  <Span className="text-emerald-700">{fullMoney(p.earned)} paid to you</Span>
                  {p.commission > 0 && <Span className="text-rose-700">{fullMoney(p.commission)} commission</Span>}
                  {p.held > 0.005 && <Span className="text-blue-700">{fullMoney(p.held)} held</Span>}
                  {Number(p.retentionPercent) > 0 && <Span className="text-gray-500">{p.retentionPercent}% retention</Span>}
                </Div>
              </Button>
            </Li>
          ))}
        </Section>
      )}
      </Div>
    </ContractorShell>
  );
}

/** "₹1,00,000 stage − ₹5,000 commission − ₹5,000 retention" — where the difference went. */
function breakdown(p) {
  const parts = [`Stage ${fullMoney(p.gross)}`];
  if (p.commission > 0) parts.push(`− ${fullMoney(p.commission)} commission`);
  if (p.retained > 0) parts.push(`− ${fullMoney(p.retained)} retention`);
  return parts.length > 1 ? parts.join(" ") : "";
}

function Section({ heading, empty, rows, children }) {
  return (
    <ElSection>
      {heading && <H2 className="mb-2 text-sm font-semibold text-gray-900">{heading}</H2>}
      {rows.length === 0 ? (
        <P className="rounded-2xl border border-dashed border-gray-300 bg-gray-50 p-6 text-center text-sm text-gray-500">
          {empty}
        </P>
      ) : (
        <Ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white">
          {children}
        </Ul>
      )}
    </ElSection>
  );
}

function Row({ title, sub, detail, amount, tone, onClick }) {
  const body = (
    <>
      <Span className="min-w-0">
        <Span className="block truncate text-sm font-medium text-gray-900">{title}</Span>
        <Span className="block truncate text-xs text-gray-500">{sub}</Span>
        {detail ? <Span className="mt-0.5 block text-[11px] text-gray-400">{detail}</Span> : null}
      </Span>
      <Span className={`shrink-0 text-sm font-semibold tabular-nums ${tone}`}>{amount}</Span>
    </>
  );
  return (
    <Li>
      {onClick ? (
        <Button
          type="button"
          onClick={onClick}
          className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition"
        >
          {body}
        </Button>
      ) : (
        <Div className="flex w-full items-center justify-between gap-3 px-4 py-3.5">{body}</Div>
      )}
    </Li>
  );
}

function Figure({ label, value, tone, note }) {
  return (
    <Div className="rounded-2xl border border-gray-200 bg-white p-4">
      <P className="text-xs text-gray-500">{label}</P>
      <P className={`mt-1 text-lg font-semibold tabular-nums ${tone}`}>{fullMoney(value)}</P>
      <P className="mt-0.5 text-[11px] leading-tight text-gray-400">{note}</P>
    </Div>
  );
}
