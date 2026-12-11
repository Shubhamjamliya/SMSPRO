import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { AlertTriangle, ArrowRight, IndianRupee, Percent, RotateCcw, Wallet } from "lucide-react";
import { PageHeader } from "@/shared/components/admin";
import { CN_ADMIN_PAGE_CLASS } from "@/modules/construction/admin/utils/adminTheme";
import { fullMoney, shortDate } from "@/modules/construction/shared/format";
import amcAdminApi from "../../services/amcAdminApi";
import { DateRangeBar, card, errorMessage, td, th, useDateRange } from "./shared";

const P = "/admin/amc/finance";

function Big({ icon: Icon, label, value, hint, tone, to }) {
  const tones = {
    green: "bg-emerald-50 text-emerald-600",
    red: "bg-red-50 text-red-600",
    violet: "bg-violet-50 text-violet-600",
    orange: "bg-orange-50 text-[#FF6A00]",
  };
  return (
    <Link to={to} className={`${card} block p-4 transition-shadow hover:shadow-md`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</p>
          <p className="mt-1.5 truncate text-2xl font-bold tabular-nums text-gray-900">{value}</p>
          <p className="mt-0.5 text-xs text-gray-500">{hint}</p>
        </div>
        <span className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${tones[tone]}`}>
          <Icon className="h-5 w-5" />
        </span>
      </div>
    </Link>
  );
}

const Line = ({ sign, label, value, hint, strong }) => (
  <div className={`flex items-center justify-between gap-3 py-2.5 ${strong ? "border-t-2 border-gray-900" : "border-t border-gray-100 first:border-0"}`}>
    <div>
      <p className={`text-sm ${strong ? "font-bold text-gray-900" : "font-medium text-gray-800"}`}>{label}</p>
      {hint ? <p className="text-xs text-gray-500">{hint}</p> : null}
    </div>
    <p className={`shrink-0 tabular-nums ${strong ? "text-lg font-bold text-gray-900" : "text-sm font-semibold text-gray-800"}`}>
      {sign ? `${sign} ` : ""}{fullMoney(value)}
    </p>
  </div>
);

/** The AMC office's money in plain words: what came in, what went back, tax, contractors, what is left. */
export default function FinanceOverview() {
  const range = useDateRange();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const { from, to } = range.query;

  useEffect(() => {
    let alive = true;
    setLoading(true);
    amcAdminApi
      .getFinanceSummary({ from, to })
      .then((d) => alive && setData(d))
      .catch((e) => toast.error(errorMessage(e, "Could not load the finance figures")))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [from, to]);

  const link = (path, extra = "") => {
    const query = [range.search, extra].filter(Boolean).join("&");
    return `${P}/${path}${query ? `?${query}` : ""}`;
  };
  const t = data?.totals;
  const sources = data?.bySource.filter((s) => s.collected || s.refunded || s.contractorPaid) || [];

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader eyebrow="AMC · Finance" title="Money overview" description="What came in, what went back, the GST in it and what is left with you." />
      <DateRangeBar range={range} />

      {loading && !data ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-gray-100" />)}
        </div>
      ) : !data ? (
        <p className="py-8 text-center text-sm text-gray-400">The figures could not be loaded.</p>
      ) : (
        <div className={`space-y-4 ${loading ? "opacity-60" : ""}`}>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Big icon={IndianRupee} tone="green" label="Money received" value={fullMoney(t.collected)} hint={`${t.payments} payment${t.payments === 1 ? "" : "s"}`} to={link("transactions", "kind=payment")} />
            <Big icon={RotateCcw} tone="red" label="Refunded" value={fullMoney(t.refunded)} hint={`${t.refunds} refund${t.refunds === 1 ? "" : "s"}`} to={link("refunds")} />
            <Big icon={Percent} tone="violet" label="GST to pay" value={fullMoney(t.gst)} hint="Already inside what customers paid" to={link("gst")} />
            <Big icon={Wallet} tone="orange" label="Your earning" value={fullMoney(t.earning)} hint="After refunds, GST and contractors" to={link("transactions")} />
          </div>

          <div className="grid gap-4 lg:grid-cols-5">
            <section className={`${card} p-4 lg:col-span-3`}>
              <h2 className="mb-1 text-sm font-semibold text-gray-900">How your earning is worked out</h2>
              <Line label="Money received" value={t.collected} />
              <Line sign="−" label="Refunds given back" value={t.refunded} />
              <Line sign="−" label="GST for the government" hint={t.gstReversed ? `${fullMoney(t.gstCollected)} collected, ${fullMoney(t.gstReversed)} returned on refunds` : null} value={t.gst} />
              <Line sign="−" label="Paid to contractors" value={t.contractorPaid} />
              <Line strong label="Left with you" value={t.earning} />
              <p className="mt-1 text-xs text-gray-500">
                Contractors are paid after they do the visit, so a period can show money received before its contractor payments.
              </p>
            </section>

            <section className={`${card} space-y-3 p-4 lg:col-span-2`}>
              <h2 className="text-sm font-semibold text-gray-900">Right now</h2>
              <div className="rounded-lg bg-blue-50 px-3 py-3">
                <p className="text-xs text-blue-900">Still to collect from customers</p>
                <p className="text-xl font-bold tabular-nums text-blue-900">{fullMoney(data.toCollect)}</p>
                <p className="text-xs text-blue-800/80">Balances after the advance, on running plans</p>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-violet-50 px-3 py-3">
                <div>
                  <p className="text-xs text-violet-900">GST rate on new sales</p>
                  <p className="text-xl font-bold tabular-nums text-violet-900">{data.gstPercent}%</p>
                </div>
                <Link to={link("gst")} className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:underline">
                  Change <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
              {data.failedPayouts > 0 ? (
                <p className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2.5 text-xs font-medium text-red-800">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  {data.failedPayouts} contractor payment{data.failedPayouts === 1 ? "" : "s"} did not reach the wallet. Open that member&apos;s plan to check.
                </p>
              ) : null}
            </section>
          </div>

          <section className={`${card} overflow-hidden`}>
            <h2 className="border-b border-gray-100 px-4 py-3 text-sm font-semibold text-gray-900">Where the money comes from</h2>
            {sources.length === 0 ? (
              <p className="py-8 text-center text-sm text-gray-400">No money has moved in this period.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px]">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className={`${th} text-left`}>Source</th>
                      {["Received", "Refunded", "GST", "To contractors", "Your earning"].map((h) => <th key={h} className={`${th} text-right`}>{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {[...sources, { key: "total", label: "Total", ...t }].map((s) => (
                      <tr key={s.key} className={`border-t border-gray-100 ${s.key === "total" ? "bg-gray-50 font-bold" : ""}`}>
                        <td className={td}>
                          {s.key === "total" ? s.label : <Link to={link("transactions", `source=${s.key}`)} className="font-medium hover:text-[#FF6A00]">{s.label}</Link>}
                        </td>
                        <td className={`${td} text-right`}>{fullMoney(s.collected)}</td>
                        <td className={`${td} text-right ${s.refunded ? "text-red-600" : ""}`}>{fullMoney(s.refunded)}</td>
                        <td className={`${td} text-right`}>{fullMoney(s.gst)}</td>
                        <td className={`${td} text-right`}>{fullMoney(s.contractorPaid)}</td>
                        <td className={`${td} text-right font-semibold`}>{fullMoney(s.earning)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className={card}>
            <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
              <h2 className="text-sm font-semibold text-gray-900">Latest refunds</h2>
              <Link to={link("refunds")} className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF6A00] hover:underline">
                View all <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            {data.recentRefunds.length === 0 ? (
              <p className="py-8 text-center text-sm text-gray-400">No refund in this period.</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {data.recentRefunds.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-gray-900">{r.customer || "Customer"}</p>
                      <p className="truncate text-xs text-gray-500">{r.label}{r.note ? ` — ${r.note}` : ""}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-semibold tabular-nums text-red-600">− {fullMoney(r.amount)}</p>
                      <p className="text-[11px] text-gray-400">{shortDate(r.date)} · {r.method}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
