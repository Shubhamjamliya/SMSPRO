import { Button, Dd, Div, Dl, Dt, P, Section, Span } from "@/dom/elements";
import { useNavigate } from "@/dom/router";
import { CalendarCheck, Wallet } from "@/dom/lucide";
import { fullMoney } from "@/modules/construction/shared/format";

const MODE = {
  per_visit: "Each visit is paid to your wallet as soon as you complete it.",
  after_all: "The visit payments are paid to your wallet once every visit is completed.",
};

/**
 * An AMC contract has no building stages to submit. The work is the maintenance visits and the money
 * follows them, so the project's "work" screen is just how this contract pays, and a way to the visits.
 */
export default function AmcWorkPanel({ project }) {
  const navigate = useNavigate();
  const plan = project.amcPayout;
  const paid = Number(project.amcPaidNet) || 0;
  const perVisit = plan?.visitNet?.length ? plan.visitNet[0] : 0;

  return (
    <Section className="space-y-4">
      <Div className="rounded-2xl border border-gray-200 bg-white p-4">
        <P className="flex items-center gap-1.5 text-[13px] font-bold text-gray-900">
          <Wallet className="h-4 w-4 text-orange-500" /> How this contract pays you
        </P>
        {plan ? (
          <Dl className="mt-3 space-y-2 text-[13px]">
            <Div className="flex justify-between"><Dt className="text-gray-500">Contract value</Dt><Dd className="font-semibold tabular-nums">{fullMoney(plan.totalGross)}</Dd></Div>
            {plan.taxPercent > 0 || plan.commissionPercent > 0 ? (
              <Div className="flex justify-between">
                <Dt className="text-gray-500">Tax ({plan.taxPercent}%) and platform share ({plan.commissionPercent}%)</Dt>
                <Dd className="font-semibold tabular-nums text-rose-600">− {fullMoney(plan.totalGross - plan.poolNet)}</Dd>
              </Div>
            ) : null}
            <Div className="flex justify-between border-t border-gray-100 pt-2"><Dt className="font-semibold text-gray-700">Your share</Dt><Dd className="font-black tabular-nums">{fullMoney(plan.poolNet)}</Dd></Div>
            {plan.upfrontNet > 0 ? (
              <Div className="flex justify-between"><Dt className="text-gray-500">Paid when the advance is paid</Dt><Dd className="font-semibold tabular-nums">{fullMoney(plan.upfrontNet)}</Dd></Div>
            ) : null}
            {plan.visits > 0 ? (
              <Div className="flex justify-between"><Dt className="text-gray-500">Per visit ({plan.visits} visits)</Dt><Dd className="font-semibold tabular-nums">{fullMoney(perVisit)}</Dd></Div>
            ) : null}
            <Div className="flex justify-between border-t border-gray-100 pt-2"><Dt className="text-gray-500">Reached your wallet so far</Dt><Dd className="font-black tabular-nums text-emerald-600">{fullMoney(paid)}</Dd></Div>
          </Dl>
        ) : (
          <P className="mt-2 text-[13px] text-gray-500">The payment plan for this contract is not available.</P>
        )}
        {plan ? <P className="mt-3 rounded-lg bg-gray-50 px-3 py-2 text-[12px] text-gray-500">{MODE[plan.payoutMode] || MODE.per_visit}</P> : null}
      </Div>

      {project.status === "awaiting_funding" ? (
        <P className="rounded-xl bg-amber-50 px-4 py-3 text-[13px] leading-relaxed text-amber-800">
          <Span className="font-semibold">Waiting for the customer's advance.</Span> Visits and payments start once it is paid.
        </P>
      ) : null}

      <Button
        type="button"
        onClick={() => navigate("/contractor/amc-visits")}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-orange-500 py-3 text-[14px] font-semibold text-white"
      >
        <CalendarCheck className="h-4 w-4" /> Open my maintenance visits
      </Button>
    </Section>
  );
}
