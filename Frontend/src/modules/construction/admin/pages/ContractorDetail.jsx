import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  AlertTriangle, ArrowLeft, Check, Eye, EyeOff, ExternalLink, ShieldAlert, Star, Wallet, X,
} from "lucide-react";
import { PageHeader, SectionCard, StatusBadge } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import constructionAdminApi from "../services/adminApi";
import LocationHistory from "../../shared/LocationHistory";
import { CN_ADMIN_PAGE_CLASS, CN_DIALOG_CONTENT_CLASS } from "../utils/adminTheme";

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

const STATUS_LABEL = {
  onboarding: "Registering",
  pending_approval: "Awaiting review",
  approved: "Approved",
  rejected: "Rejected",
};

/** StatusBadge has no alias for `pending_approval` — map tone explicitly. */
const STATUS_TONE = {
  onboarding: "info",
  pending_approval: "warning",
  approved: "success",
  rejected: "danger",
};

const money = (n) => {
  if (n == null) return "—";
  const v = Number(n);
  return `${v < 0 ? "−" : ""}₹${Math.abs(v).toLocaleString("en-IN")}`;
};

function Row({ label, children }) {
  return (
    <div className="flex gap-3 border-b border-gray-100 py-2.5 last:border-0">
      <span className="w-40 shrink-0 text-[13px] text-gray-500">{label}</span>
      <span className="min-w-0 flex-1 text-[14px] text-gray-900">{children || "—"}</span>
    </div>
  );
}

function Fact({ label, children, hint }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-3.5">
      <p className="text-xs font-medium text-gray-500">{label}</p>
      <p className="mt-1 text-lg font-bold tabular-nums text-gray-900">{children}</p>
      {hint ? <p className="mt-0.5 text-xs text-gray-400">{hint}</p> : null}
    </div>
  );
}

/**
 * A private number (PAN, Aadhaar, bank account) shown masked, with a Reveal button. The server sends
 * only the masked value; revealing asks for the real one and is recorded in the activity record.
 * It hides itself again after a minute so it is not left on screen.
 */
function PrivateValue({ masked, exists, field, contractorId }) {
  const [value, setValue] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (value === null) return undefined;
    const timer = setTimeout(() => setValue(null), 60000);
    return () => clearTimeout(timer);
  }, [value]);

  if (!exists) return <span className="text-gray-400">—</span>;

  const reveal = async () => {
    setBusy(true);
    try {
      const result = await constructionAdminApi.revealContractorField(contractorId, field);
      setValue(result?.value || "");
    } catch (error) {
      toast.error(errorMessage(error, "Could not show this value"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className="inline-flex items-center gap-2">
      <span className="font-mono tracking-wide">{value ?? masked}</span>
      {value === null ? (
        <button
          type="button"
          onClick={reveal}
          disabled={busy}
          title="Show the full number. This is recorded in the activity record."
          className="inline-flex items-center gap-1 rounded-md border border-gray-200 px-2 py-0.5 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50"
        >
          <Eye className="h-3 w-3" /> {busy ? "…" : "Reveal"}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setValue(null)}
          className="inline-flex items-center gap-1 rounded-md border border-gray-200 px-2 py-0.5 text-xs font-medium text-gray-600 hover:bg-gray-50"
        >
          <EyeOff className="h-3 w-3" /> Hide
        </button>
      )}
    </span>
  );
}

const LARGE_ADJUSTMENT = 10000;

/**
 * The office adding money to, or taking money from, a contractor's wallet by hand. It shows what the
 * balance will become before anything is applied, asks for a reason, and every adjustment is
 * recorded with the admin's name. The platform's own wallet takes the other side on the server.
 */
function AdjustWalletDialog({ open, wallet, contractorId, onClose, onDone }) {
  const [direction, setDirection] = useState("credit");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) { setDirection("credit"); setAmount(""); setReason(""); }
  }, [open]);

  const value = Number(amount) || 0;
  const balance = wallet?.balance ?? 0;
  const max = wallet?.maxAdjustment ?? 100000;
  const next = direction === "credit" ? balance + value : balance - value;
  const locked = wallet?.lockedAmount ?? 0;
  const available = wallet?.availableBalance ?? balance;

  let problem = "";
  if (!(value > 0)) problem = "Enter an amount";
  else if (value > max) problem = `One adjustment can be at most ${money(max)}`;
  else if (direction === "debit" && locked > 0 && value > available) problem = `Only ${money(Math.max(available, 0))} is free; the rest is reserved for a payout`;
  else if (reason.trim().length < 5) problem = "Give a reason";

  const submit = async () => {
    setBusy(true);
    try {
      await constructionAdminApi.adjustContractorWallet(contractorId, { direction, amount: value, reason: reason.trim() });
      toast.success(direction === "credit" ? `${money(value)} added to the wallet` : `${money(value)} taken from the wallet`);
      onDone();
    } catch (error) {
      toast.error(errorMessage(error, "Could not adjust the wallet"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className={`${CN_DIALOG_CONTENT_CLASS} max-w-lg`}>
        <DialogHeader className="shrink-0 border-b border-gray-100 px-4 py-3.5 pr-12 text-left sm:px-5">
          <DialogTitle className="text-base">Adjust wallet</DialogTitle>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-5">
          <div className="flex items-end justify-between rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
            <div>
              <p className="text-xs font-medium text-gray-500">Current balance</p>
              <p className={`text-2xl font-extrabold tabular-nums ${balance < 0 ? "text-red-600" : "text-gray-900"}`}>{money(balance)}</p>
            </div>
            {locked > 0 ? <p className="text-xs text-gray-500">{money(locked)} reserved for a payout</p> : null}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {[["credit", "Add money", "+"], ["debit", "Take money", "−"]].map(([key, label, sign]) => (
              <button
                key={key}
                type="button"
                onClick={() => setDirection(key)}
                className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-semibold transition-colors ${
                  direction === key
                    ? key === "credit" ? "border-emerald-500 bg-emerald-50 text-emerald-700" : "border-red-400 bg-red-50 text-red-700"
                    : "border-gray-300 text-gray-600 hover:bg-gray-50"
                }`}
              >
                <span className="text-lg leading-none">{sign}</span> {label}
              </button>
            ))}
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700" htmlFor="adjust-amount">Amount</label>
            <div className="flex items-center rounded-xl border border-gray-300 bg-white focus-within:border-[#FF6A00] focus-within:ring-2 focus-within:ring-[#FF6A00]/20">
              <span className="pl-3.5 text-base font-semibold text-gray-400">₹</span>
              <input
                id="adjust-amount"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0"
                value={amount}
                // Digits and one decimal point only; a number box's up/down arrows would nudge by 1.
                onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1"))}
                disabled={busy}
                className="w-full bg-transparent px-2 py-2.5 text-lg font-semibold tabular-nums text-gray-900 outline-none"
              />
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[100, 500, 1000, 2000, 5000].map((n) => (
                <button
                  key={n}
                  type="button"
                  disabled={busy}
                  onClick={() => setAmount(String(n))}
                  className="rounded-full border border-gray-200 px-2.5 py-1 text-xs font-semibold text-gray-600 hover:bg-gray-50"
                >
                  ₹{n.toLocaleString("en-IN")}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700" htmlFor="adjust-reason">
              Reason <span className="text-red-500">*</span>
            </label>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {(direction === "credit"
                ? ["Fee charged by mistake", "Goodwill credit", "Dispute settlement", "Correction"]
                : ["Overpaid earlier", "Dispute settlement", "Correction"]
              ).map((text) => (
                <button
                  key={text}
                  type="button"
                  disabled={busy}
                  onClick={() => setReason(text)}
                  className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    reason === text ? "border-[#FF6A00] bg-[#FFF3EB] text-[#FF6A00]" : "border-gray-200 text-gray-600 hover:bg-gray-50"
                  }`}
                >
                  {text}
                </button>
              ))}
            </div>
            <Textarea
              id="adjust-reason"
              rows={3}
              maxLength={500}
              placeholder="Say why. This is saved with your name."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={busy}
            />
          </div>

          <div className={`rounded-xl border px-4 py-3 text-sm ${value > 0 ? "border-gray-200 bg-white" : "border-dashed border-gray-200 bg-gray-50/60"}`}>
            {value > 0 ? (
              <>
                <p className="text-gray-600">
                  New balance <span className="text-gray-400 line-through">{money(balance)}</span>
                  <span className="mx-1.5 text-gray-400">→</span>
                  <span className={`text-base font-extrabold ${next < 0 ? "text-red-600" : "text-gray-900"}`}>{money(next)}</span>
                </p>
                {next < 0 ? (
                  <p className="mt-1 text-xs text-red-600">This leaves the wallet below zero. It is netted off the contractor's next payout.</p>
                ) : null}
                {value >= LARGE_ADJUSTMENT ? (
                  <p className="mt-1 flex items-center gap-1 text-xs font-medium text-amber-700">
                    <AlertTriangle className="h-3.5 w-3.5" /> This is a large amount. Check it before you confirm.
                  </p>
                ) : null}
              </>
            ) : (
              <p className="text-gray-400">Enter an amount to see the new balance.</p>
            )}
          </div>
          {problem && value > 0 ? <p className="-mt-2 text-xs text-red-600">{problem}</p> : null}
        </div>
        <DialogFooter className="shrink-0 gap-2 border-t border-gray-100 px-4 py-3 sm:px-5">
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button isLoading={busy} disabled={Boolean(problem)} onClick={submit}>
            {value > 0 ? `${direction === "credit" ? "Add" : "Take"} ${money(value)}` : direction === "credit" ? "Add money" : "Take money"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The latest wallet entries, with the office's own adjustments picked out. */
function WalletHistory({ wallet }) {
  return (
    <SectionCard title="Wallet" subtitle={wallet ? `Balance ${money(wallet.balance)}` : undefined}>
      {!wallet ? (
        <p className="py-4 text-center text-sm text-gray-400">Could not load the wallet.</p>
      ) : wallet.entries.length === 0 ? (
        <p className="py-4 text-center text-sm text-gray-500">No wallet activity yet.</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {wallet.entries.slice(0, 10).map((e) => (
            <li key={e.id} className="flex items-start justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm text-gray-900">
                  {e.description || e.category.replace(/_/g, " ")}
                </p>
                <p className="text-xs text-gray-400">
                  {new Date(e.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                  {e.isAdjustment ? <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">adjustment</span> : null}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className={`text-sm font-semibold tabular-nums ${e.type === "credit" ? "text-emerald-700" : "text-red-600"}`}>
                  {e.type === "credit" ? "+" : "−"}{money(e.amount)}
                </p>
                <p className="text-xs tabular-nums text-gray-400">{money(e.balanceAfter)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

const sameName = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();

/**
 * BRD A3 — one contractor's full record, and the screen where licences are
 * actually verified (Rule 6).
 *
 * Approval is deliberately blocked in the UI while any document is unverified
 * or expired. The server refuses it too; showing why here saves your team a
 * pointless round trip and makes the rule visible rather than mysterious.
 */
export default function ContractorDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState(null); // 'reject' | 'suspend' | { doc }
  const [reason, setReason] = useState("");
  const [wallet, setWallet] = useState(null);
  const [walletOpen, setWalletOpen] = useState(false);

  const loadWallet = useCallback(async () => {
    // The wallet is extra information: the page works without it.
    setWallet(await constructionAdminApi.getContractorWallet(id).catch(() => null));
  }, [id]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await constructionAdminApi.getContractor(id));
    } catch (error) {
      toast.error(errorMessage(error, "Could not load this contractor"));
      navigate("/admin/construction/contractors", { replace: true });
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadWallet(); }, [loadWallet]);

  const act = async (fn, successMessage) => {
    setBusy(true);
    try {
      await fn();
      toast.success(successMessage);
      setDialog(null);
      setReason("");
      await load();
    } catch (error) {
      toast.error(errorMessage(error, "That did not work"));
    } finally {
      setBusy(false);
    }
  };

  if (loading || !data) {
    return (
      <div className={CN_ADMIN_PAGE_CLASS}>
        <div className="h-8 w-48 animate-pulse rounded bg-gray-200" />
        <div className="h-64 animate-pulse rounded-xl bg-gray-100" />
      </div>
    );
  }

  const { contractor, documents, portfolio } = data;
  const pendingDocs = documents.filter((d) => d.status === "pending");
  const expiredDocs = documents.filter(
    (d) => d.expiresAt && new Date(d.expiresAt).getTime() < Date.now(),
  );
  const blockers = [];
  if (documents.length === 0) blockers.push("No documents uploaded");
  if (pendingDocs.length) blockers.push(`${pendingDocs.length} document(s) not verified yet`);
  if (expiredDocs.length) blockers.push(`${expiredDocs.length} document(s) expired`);

  const canApprove = contractor.status !== "approved" && blockers.length === 0;

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <button
        type="button"
        onClick={() => navigate("/admin/construction/contractors")}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
      >
        <ArrowLeft className="h-4 w-4" /> Back to contractors
      </button>

      <PageHeader
        eyebrow={contractor.contractorCode || "Contractor"}
        title={contractor.businessName}
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            {/* The owner is only worth saying when it is someone other than the business. */}
            {contractor.ownerName && !sameName(contractor.ownerName, contractor.businessName) ? (
              <span>{contractor.ownerName} ·</span>
            ) : null}
            <a href={`tel:${contractor.phone}`} className="font-medium text-[#FF6A00] hover:underline">
              {contractor.phone}
            </a>
            {contractor.email ? (
              <a href={`mailto:${contractor.email}`} className="text-gray-500 hover:underline">· {contractor.email}</a>
            ) : null}
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={contractor.status} tone={STATUS_TONE[contractor.status]} label={STATUS_LABEL[contractor.status]} />
            {contractor.status !== "approved" ? (
              <Button
                disabled={!canApprove || busy}
                isLoading={busy}
                onClick={() => act(() => constructionAdminApi.approveContractor(id), "Contractor approved")}
              >
                <Check className="mr-1.5 h-4 w-4" /> Approve
              </Button>
            ) : null}
            {contractor.status === "pending_approval" ? (
              <Button variant="outline" onClick={() => setDialog("reject")} disabled={busy}>
                Reject
              </Button>
            ) : null}
            {contractor.status === "approved" && contractor.isActive !== false ? (
              <Button variant="outline" className="border-red-200 text-red-600" onClick={() => setDialog("suspend")} disabled={busy}>
                Suspend
              </Button>
            ) : null}
            <Button variant="outline" onClick={() => setWalletOpen(true)} disabled={busy || !wallet}>
              <Wallet className="mr-1.5 h-4 w-4" /> Adjust wallet
            </Button>
            {contractor.isActive === false ? (
              <Button
                variant="outline"
                onClick={() => act(() => constructionAdminApi.activateContractor(id), "Contractor reactivated")}
                disabled={busy}
              >
                Reactivate
              </Button>
            ) : null}
          </div>
        }
      />

      {blockers.length && contractor.status !== "approved" ? (
        <div className="flex gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="text-sm font-semibold text-amber-900">
              Cannot approve yet
            </p>
            <ul className="mt-1 list-inside list-disc text-[13px] text-amber-800">
              {blockers.map((b) => <li key={b}>{b}</li>)}
            </ul>
            <p className="mt-1.5 text-xs text-amber-700">
              A verified badge backed by an unchecked licence is worse than no badge —
              customers are trusting it.
            </p>
          </div>
        </div>
      ) : null}

      {contractor.rejectionReason ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5">
          <p className="text-sm font-semibold text-red-900">Last rejection</p>
          <p className="mt-0.5 text-[13px] text-red-800">{contractor.rejectionReason}</p>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <Fact label="Rating" hint={contractor.totalRatings ? `${contractor.totalRatings} rating${contractor.totalRatings === 1 ? "" : "s"}` : "No ratings yet"}>
          {contractor.totalRatings ? (
            <span className="inline-flex items-center gap-1">
              <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
              {Number(contractor.rating).toFixed(1)}
            </span>
          ) : "—"}
        </Fact>
        <Fact label="Wallet" hint={wallet?.lockedAmount > 0 ? `${money(wallet.lockedAmount)} reserved` : "Balance with the platform"}>
          {wallet ? <span className={wallet.balance < 0 ? "text-red-600" : ""}>{money(wallet.balance)}</span> : "—"}
        </Fact>
        <Fact label="Projects completed">{contractor.completedProjects || 0}</Fact>
        <Fact label="Trust score" hint="Out of 100">{contractor.trustScore ? Math.round(contractor.trustScore) : "—"}</Fact>
        <Fact label="Takes up to" hint="projects at once">{contractor.maxConcurrentProjects ?? "—"}</Fact>
        <Fact label="On the platform since" hint={contractor.isOnline === false ? "Currently offline" : "Currently online"}>
          <span className="text-base">
            {new Date(contractor.approvedAt || contractor.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
          </span>
        </Fact>
      </div>

      {/* Two columns on a wide screen: the checks the office makes on the left, the profile on the right. */}
      <div className="grid items-start gap-5 xl:grid-cols-2 xl:gap-x-6">
      <div className="min-w-0 space-y-5">
      <SectionCard title="Documents" subtitle="Verify each document before approving">
        {documents.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-500">No documents uploaded.</p>
        ) : (
          <ul className="space-y-2">
            {documents.map((d) => {
              const expired = d.expiresAt && new Date(d.expiresAt).getTime() < Date.now();
              return (
                <li key={d._id} className="flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-gray-900">
                      {d.label || DOC_LABEL[d.type] || d.type}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-500">
                      {d.documentNumber ? `${d.documentNumber} · ` : ""}
                      {d.expiresAt
                        ? `Expires ${new Date(d.expiresAt).toLocaleDateString("en-IN")}`
                        : "No expiry"}
                    </p>
                    {expired ? (
                      <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-red-600">
                        <ShieldAlert className="h-3 w-3" /> Expired — ask for a current copy
                      </p>
                    ) : null}
                    {/* The expiry job writes its own "Expired" reason; the line above already says that. */}
                    {d.rejectionReason && !(expired && /^expired/i.test(d.rejectionReason)) ? (
                      <p className="mt-1 text-xs text-red-600">{d.rejectionReason}</p>
                    ) : null}
                  </div>

                  <a
                    href={d.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#FF6A00] hover:underline"
                  >
                    View <ExternalLink className="h-3 w-3" />
                  </a>

                  <StatusBadge status={d.status} />

                  {d.status !== "verified" && !expired ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => act(() => constructionAdminApi.verifyDocument(d._id), "Document verified")}
                    >
                      <Check className="mr-1 h-3.5 w-3.5" /> Verify
                    </Button>
                  ) : null}
                  {d.status !== "rejected" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-red-200 text-red-600"
                      disabled={busy}
                      onClick={() => setDialog({ doc: d })}
                    >
                      <X className="mr-1 h-3.5 w-3.5" /> Reject
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>

      <SectionCard title="Identity and bank" subtitle="Numbers are hidden until revealed. Every reveal is recorded with your name.">
        <Row label="PAN">
          <PrivateValue masked={contractor.documents?.panNumber} exists={contractor.hasPrivate?.pan} field="pan" contractorId={id} />
        </Row>
        <Row label="Aadhaar">
          <PrivateValue masked={contractor.documents?.aadhaarNumber} exists={contractor.hasPrivate?.aadhaar} field="aadhaar" contractorId={id} />
        </Row>
        <Row label="GST">{contractor.documents?.gstNumber}</Row>
        <Row label="Bank">{contractor.bank?.bankName}</Row>
        <Row label="Account holder">{contractor.bank?.accountHolderName}</Row>
        <Row label="Account number">
          <PrivateValue masked={contractor.bank?.accountNumber} exists={contractor.hasPrivate?.accountNumber} field="accountNumber" contractorId={id} />
        </Row>
        <Row label="IFSC">{contractor.bank?.ifscCode}</Row>
      </SectionCard>

      {portfolio?.length ? (
        <SectionCard title="Past work" subtitle={`${portfolio.length} entries`}>
          <ul className="grid gap-3 sm:grid-cols-2">
            {portfolio.map((p) => (
              <li key={p._id} className="rounded-xl border border-gray-200 p-3">
                <p className="text-sm font-semibold text-gray-900">{p.title}</p>
                <p className="mt-0.5 text-xs text-gray-500">
                  {p.location || "—"}
                  {p.projectValue ? ` · ${money(p.projectValue)}` : ""}
                </p>
                {p.description ? (
                  <p className="mt-1.5 line-clamp-2 text-xs text-gray-600">{p.description}</p>
                ) : null}
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}

      </div>
      <div className="min-w-0 space-y-5">
      <WalletHistory wallet={wallet} />

      {contractor.locationHistory?.length ? (
        <SectionCard title="Location history">
          <LocationHistory history={contractor.locationHistory} />
        </SectionCard>
      ) : null}

      <SectionCard title="Business details">
        <Row label="Business type">{contractor.businessType}</Row>
        <Row label="Experience">{contractor.yearsExperience} {contractor.yearsExperience === 1 ? "year" : "years"}</Row>
        <Row label="Work they take on">
          {contractor.trades?.map((t) => t.name).filter(Boolean).join(", ")}
        </Row>
        <Row label="Base location">
          {contractor.baseLocation ? (
            <>
              {contractor.baseLocation.address}
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${contractor.baseLocation.lat},${contractor.baseLocation.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-2 text-xs font-semibold text-[#FF6A00] hover:underline"
              >
                Open on map
              </a>
            </>
          ) : (
            "Not set — this contractor receives no bookings until it is"
          )}
        </Row>
        <Row label="Travel radius">
          {contractor.travelRadiusKm ? `${contractor.travelRadiusKm} km` : "—"}
        </Row>
        <Row label="Project size">
          {money(contractor.projectSizeMin)} – {money(contractor.projectSizeMax)}
        </Row>
        <Row label="Projects at once">{contractor.maxConcurrentProjects}</Row>
        <Row label="About">{contractor.about}</Row>
      </SectionCard>

      {contractor.statusHistory?.length ? (
        <SectionCard title="History" subtitle="Every status change, permanently recorded">
          <ul className="space-y-2">
            {[...contractor.statusHistory].reverse().map((h, i) => (
              <li key={i} className="flex gap-3 border-b border-gray-100 pb-2 last:border-0">
                <span className="w-40 shrink-0 text-xs text-gray-500">
                  {new Date(h.at).toLocaleString("en-IN")}
                </span>
                <span className="min-w-0 flex-1 text-[13px]">
                  <strong className="text-gray-900">{h.status}</strong>
                  {h.reason ? <span className="text-gray-600"> — {h.reason}</span> : null}
                  {h.changedByName ? (
                    <span className="text-gray-400"> ({h.changedByName})</span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}

      </div>
      </div>

      <AdjustWalletDialog
        open={walletOpen}
        wallet={wallet}
        contractorId={id}
        onClose={() => setWalletOpen(false)}
        onDone={() => { setWalletOpen(false); loadWallet(); }}
      />

      {/* Reason dialogs — every rejection and suspension must carry one. */}
      <Dialog open={Boolean(dialog)} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent className={`${CN_DIALOG_CONTENT_CLASS} max-w-md`}>
          <DialogHeader className="shrink-0 border-b border-gray-100 px-4 py-3.5 pr-12 text-left sm:px-5">
            <DialogTitle className="text-base">
              {dialog === "reject" ? "Reject this registration"
                : dialog === "suspend" ? "Suspend this contractor"
                  : "Reject this document"}
            </DialogTitle>
          </DialogHeader>
          <div className="px-4 py-4 sm:px-5">
            <p className="mb-2.5 text-sm text-gray-600">
              {dialog === "reject"
                ? "The contractor sees this reason and resubmits through the same form, so be specific about what to fix."
                : dialog === "suspend"
                  ? "They lose access immediately. The reason is recorded permanently."
                  : "The contractor sees this and can upload a replacement."}
            </p>
            <Textarea
              rows={3}
              placeholder="Reason…"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <DialogFooter className="shrink-0 gap-2 border-t border-gray-100 px-4 py-3 sm:px-5">
            <Button variant="outline" onClick={() => setDialog(null)} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant="danger"
              isLoading={busy}
              disabled={!reason.trim()}
              onClick={() => {
                if (dialog === "reject") {
                  act(() => constructionAdminApi.rejectContractor(id, reason), "Registration rejected");
                } else if (dialog === "suspend") {
                  act(() => constructionAdminApi.suspendContractor(id, reason), "Contractor suspended");
                } else {
                  act(() => constructionAdminApi.rejectDocument(dialog.doc._id, reason), "Document rejected");
                }
              }}
            >
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
