import { useNavigate } from "react-router-dom";
import { CheckCircle2, Clock, Wallet } from "lucide-react";
import { fullMoney } from "../../shared/format";

/**
 * What the customer does once they have accepted a quotation: wait for the contractor to confirm, then
 * pay the advance. The money itself is paid on the project's payments screen, so this card only says
 * where things stand and takes them straight there — it is the missing link between "accepted" and "pay".
 */
export default function AdvancePayCard({ request, flavor }) {
  const navigate = useNavigate();
  const contract = request?.contract;
  if (contract?.status !== "accepted") return null;
  if (contract.contractorConfirmation?.status === "declined") return null;

  const project = request.project;
  const quoted = Number(request.amc?.quote?.advanceAmount ?? contract.advanceAmount) || 0;

  // The contractor has not confirmed yet: there is no project to pay into.
  if (!project) {
    return (
      <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
        <p className="flex items-center gap-1.5 text-[14px] font-extrabold text-blue-900">
          <Clock className="h-4 w-4" /> Waiting for the contractor to confirm
        </p>
        <p className="mt-1 text-[13px] leading-relaxed text-blue-800">
          You accepted the quotation. As soon as the contractor confirms, you can pay your advance
          {quoted > 0 ? ` of ${fullMoney(quoted)}` : ""} here and the work starts.
        </p>
      </div>
    );
  }

  const advance = Number(project.advanceAmount ?? quoted ?? project.agreedValue) || 0;
  const funded = Number(project.fundedAmount) || 0;
  const remaining = Math.max(0, Math.round((advance - funded) * 100) / 100);
  const open = () => navigate(`${flavor.projectPath(project.id)}?tab=payments`);

  if (remaining > 0) {
    return (
      <div className="rounded-xl border-2 border-amber-300 bg-amber-50 p-4">
        <p className="flex items-center gap-1.5 text-[14px] font-extrabold text-amber-900">
          <Wallet className="h-4 w-4" /> Pay your advance to start
        </p>
        <p className="mt-1 text-[13px] leading-relaxed text-amber-900/80">
          The contractor has confirmed. Your advance is held safely and the work begins once it is paid.
        </p>
        <p className="mt-2 text-[26px] font-black tabular-nums text-amber-950">{fullMoney(remaining)}</p>
        <button
          type="button"
          onClick={open}
          className="mt-3 w-full rounded-lg bg-amber-500 py-3 text-sm font-extrabold text-white hover:bg-amber-600"
        >
          Pay advance {fullMoney(remaining)}
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
      <p className="flex items-center gap-1.5 text-[14px] font-extrabold text-emerald-900">
        <CheckCircle2 className="h-4 w-4" /> Advance paid
      </p>
      <p className="mt-1 text-[13px] text-emerald-800">Your project is under way.</p>
      <button
        type="button"
        onClick={() => navigate(flavor.projectPath(project.id))}
        className="mt-3 w-full rounded-lg border border-emerald-300 bg-white py-2.5 text-sm font-bold text-emerald-800 hover:bg-emerald-100"
      >
        View project
      </button>
    </div>
  );
}
