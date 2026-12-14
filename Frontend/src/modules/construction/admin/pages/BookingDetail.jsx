import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowLeft, Briefcase, CreditCard, History, IndianRupee, Info, MapPin, Package, Phone, PieChart, UserCheck, User,
} from "lucide-react";
import { StatusBadge } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import constructionAdminApi from "../services/adminApi";
import AssignContractorDialog from "../components/AssignContractorDialog";
import CancelBookingDialog from "../components/CancelBookingDialog";
import { dateTime, fullMoney, shortDate } from "../../shared/format";
import { CN_ADMIN_PAGE_CLASS } from "../utils/adminTheme";
import { STATE, canAssign } from "../utils/bookingState";
import amcAdminApi from "@/modules/amc/admin/services/amcAdminApi";
import { inputDateTime, whenLabel } from "../../../amc/shared/schedule";

const cap = (value) => String(value || "").replace(/^\w/, (c) => c.toUpperCase());

function Card({ icon: Icon, title, children }) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-xs">
      <h2 className="flex items-center gap-2 border-b border-gray-100 pb-3 text-sm font-bold text-gray-900">
        <Icon className="h-4 w-4 text-[#FF6A00]" /> {title}
      </h2>
      <div className="pt-3">{children}</div>
    </section>
  );
}

function Label({ children }) {
  return <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">{children}</p>;
}

function Money({ rows }) {
  return rows.map((r) => (
    <div key={r.label} className="flex justify-between gap-3 py-1 text-sm">
      <span className="text-gray-500">{r.label}</span>
      <span className="tabular-nums text-gray-900">{fullMoney(r.value)}</span>
    </div>
  ));
}

/** When the visit is, and moving it. */
function VisitTime({ booking, onSaved }) {
  const { visitId, date } = booking.reschedule;
  const [value, setValue] = useState(inputDateTime(date));
  const [saving, setSaving] = useState(false);
  useEffect(() => setValue(inputDateTime(date)), [date]);

  const save = async () => {
    setSaving(true);
    try {
      await amcAdminApi.scheduleMembershipVisit(visitId, new Date(value).toISOString());
      toast.success("Time changed. The customer and contractor have been told.");
      await onSaved();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Could not change the time");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3 rounded-xl border border-orange-200 bg-orange-50/60 p-3">
      <div>
        <Label>{booking.schedule?.mode === "instant" ? "Instant booking" : "Visit time"}</Label>
        <p className="text-sm font-bold text-gray-900">{date ? whenLabel(date) : "Not set yet"}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="datetime-local"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-label="New visit time"
          className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm"
        />
        <Button size="sm" onClick={save} disabled={saving || !value || value === inputDateTime(date)}>
          {saving ? "Saving…" : date ? "Change time" : "Set time"}
        </Button>
      </div>
    </div>
  );
}

/** One booking with everything about it: service, place, people, money and what happened. */
export default function BookingDetail() {
  const { kind, id } = useParams();
  const navigate = useNavigate();
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [target, setTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    try {
      setBooking(await constructionAdminApi.getBooking(kind, id));
    } catch (error) {
      toast.error(error?.response?.data?.message || "Could not load this booking");
    } finally {
      setLoading(false);
    }
  }, [kind, id]);

  useEffect(() => {
    load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 15000);
    return () => clearInterval(timer);
  }, [load]);

  const back = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate(".."));

  if (loading || !booking) {
    return (
      <div className={CN_ADMIN_PAGE_CLASS}>
        <button type="button" onClick={back} className="inline-flex items-center gap-1 text-sm font-semibold text-gray-500">
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        <p className="py-16 text-center text-sm text-gray-500">{loading ? "Loading booking…" : "Booking not found."}</p>
      </div>
    );
  }

  const { location, customer, pricing } = booking;
  const hasPin = Number.isFinite(location.lat) && Number.isFinite(location.lng);
  const fullAddress = [location.address, location.area, location.city, location.state, location.pincode]
    .filter(Boolean)
    .filter((part, i, all) => i === 0 || !all[0].includes(part))
    .join(", ");
  const openServices = booking.services.filter((s) => !s.contractorName);
  const otherContact = customer.contactPhone && !customer.phone.endsWith(customer.contactPhone.slice(-10));

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-4">
        <div className="flex items-center gap-3">
          <button type="button" onClick={back} aria-label="Back" className="rounded-xl border border-gray-200 p-2 text-gray-600 hover:bg-gray-50">
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <p className="flex flex-wrap items-center gap-2 text-base font-bold text-gray-900">
              Booking details
              <span className="rounded-md bg-gray-100 px-2 py-0.5 font-mono text-xs text-gray-600">{booking.reference}</span>
              <StatusBadge tone={STATE[booking.state]?.tone} label={STATE[booking.state]?.label || booking.state} />
            </p>
            <p className="text-xs text-gray-500">
              Created {dateTime(booking.createdAt)} · {booking.type}
              {booking.note ? ` · ${booking.note}` : ""}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
        {canAssign(booking) ? (
          <div className="flex flex-wrap gap-2">
            {booking.kind === "visit" ? (
              <Button size="sm" onClick={() => setTarget({ row: booking, serviceId: "", serviceName: "" })}>
                <UserCheck className="mr-1.5 h-3.5 w-3.5" /> Assign contractor
              </Button>
            ) : openServices.map((s) => (
              <Button key={s.id} size="sm" onClick={() => setTarget({ row: booking, serviceId: s.id, serviceName: s.name })}>
                <UserCheck className="mr-1.5 h-3.5 w-3.5" /> Assign {openServices.length > 1 ? s.name : "contractor"}
              </Button>
            ))}
          </div>
        ) : null}
        {booking.cancellable ? (
          <Button size="sm" variant="outline" className="border-red-300 text-red-600 hover:bg-red-50" onClick={() => setCancelling(true)}>
            Cancel booking
          </Button>
        ) : null}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card icon={Info} title="Service and schedule details">
            {booking.reschedule ? <VisitTime booking={booking} onSaved={load} /> : null}
            <dl className="grid gap-4 sm:grid-cols-2">
              {booking.details.map((d) => (
                <div key={d.label}>
                  <Label>{d.label}</Label>
                  <dd className="mt-0.5 text-sm text-gray-900">{d.date ? shortDate(d.value) : cap(d.value)}</dd>
                </div>
              ))}
            </dl>
          </Card>

          <Card icon={Package} title="Booked items">
            <ul className="divide-y divide-gray-100">
              {booking.items.map((item, i) => (
                <li key={`${item.title}-${i}`} className="flex items-start justify-between gap-3 py-2">
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{item.title}</p>
                    {item.sub ? <p className="text-xs text-gray-500">{item.sub}</p> : null}
                  </div>
                  {item.amount ? <span className="text-sm font-semibold tabular-nums text-gray-900">{fullMoney(item.amount)}</span> : null}
                </li>
              ))}
            </ul>
          </Card>

          <Card icon={MapPin} title="Location and service address">
            <div className="flex flex-wrap justify-between gap-3">
              <div>
                <Label>Full address</Label>
                <p className="mt-0.5 text-sm text-gray-900">{fullAddress || "—"}</p>
                {location.landmark ? <p className="text-xs text-gray-500">Landmark: {location.landmark}</p> : null}
              </div>
              {hasPin ? (
                <div>
                  <Label>Coordinates</Label>
                  <p className="mt-0.5 text-xs text-gray-600">Lat: {location.lat}<br />Lng: {location.lng}</p>
                </div>
              ) : null}
            </div>
            {hasPin ? (
              <iframe
                title="Service location"
                className="mt-3 h-56 w-full rounded-xl border border-gray-200"
                loading="lazy"
                src={`https://maps.google.com/maps?q=${location.lat},${location.lng}&z=15&output=embed`}
              />
            ) : (
              <p className="mt-3 text-xs text-gray-400">No map pin was saved for this booking.</p>
            )}
          </Card>

          {booking.visits.length ? (
            <Card icon={Briefcase} title="Visits">
              <ul className="divide-y divide-gray-100">
                {booking.visits.map((v, i) => (
                  <li key={`${v.title}-${i}`} className="py-2.5">
                    <div className="flex flex-wrap justify-between gap-2">
                      <p className="text-sm font-semibold text-gray-900">{v.title}</p>
                      <span className="text-xs capitalize text-gray-500">
                        {[v.status, v.date ? shortDate(v.date) : "No date yet", v.contractor].filter(Boolean).join(" · ")}
                      </span>
                    </div>
                    {v.note ? <p className="mt-1 text-xs text-gray-600">{v.note}</p> : null}
                    {v.photos?.length ? (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {v.photos.map((url) => (
                          <a key={url} href={url} target="_blank" rel="noopener noreferrer">
                            <img src={url} alt="" className="h-16 w-16 rounded-lg border border-gray-200 object-cover" />
                          </a>
                        ))}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          <Card icon={History} title="What happened">
            <ol className="space-y-2.5">
              {booking.activity.map((a, i) => (
                <li key={`${a.text}-${i}`} className="flex gap-3 text-sm">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#FF6A00]" />
                  <div>
                    <p className="text-gray-900">{a.text}</p>
                    <p className="text-xs text-gray-400">{a.at ? dateTime(a.at) : ""}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="space-y-4">
          <Card icon={User} title="Parties involved">
            <Label>Customer</Label>
            <div className="mt-1.5 rounded-xl bg-gray-50 p-3">
              <p className="text-sm font-bold text-gray-900">{customer.name || "—"}</p>
              <p className="text-xs text-gray-600">{customer.phone}</p>
              {customer.email ? <p className="text-xs text-gray-600">{customer.email}</p> : null}
              {otherContact ? <p className="mt-1 text-xs text-gray-500">Visit for {customer.contactName} · {customer.contactPhone}</p> : null}
              {customer.phone ? (
                <a href={`tel:${customer.contactPhone || customer.phone}`} className="mt-2 flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-700">
                  <Phone className="h-3.5 w-3.5" /> Call customer
                </a>
              ) : null}
            </div>
            <div className="mt-4">
              <Label>Contractor</Label>
              {booking.contractors.length === 0 ? (
                <p className="mt-1 text-xs italic text-gray-500">No contractor has accepted yet.</p>
              ) : booking.contractors.map((c) => (
                <div key={`${c.id}-${c.role}`} className="mt-1.5 rounded-xl bg-gray-50 p-3">
                  <p className="text-sm font-bold text-gray-900">{c.name}</p>
                  <p className="text-xs text-gray-600">{[c.code, c.phone].filter(Boolean).join(" · ")}</p>
                  <p className="text-xs text-gray-500">{c.role}</p>
                  {c.phone ? (
                    <a href={`tel:${c.phone}`} className="mt-2 flex items-center justify-center gap-1.5 rounded-lg border border-gray-300 py-1.5 text-xs font-bold text-gray-700 hover:bg-white">
                      <Phone className="h-3.5 w-3.5" /> Call contractor
                    </a>
                  ) : null}
                </div>
              ))}
            </div>
          </Card>

          <Card icon={IndianRupee} title="Pricing and settlement">
            <Money rows={pricing.rows} />
            <div className="mt-2 flex justify-between border-t border-dashed border-gray-200 pt-2 text-sm font-bold">
              <span className="text-gray-900">{pricing.total.label}</span>
              <span className="tabular-nums text-emerald-700">{fullMoney(pricing.total.value)}</span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-gray-50 p-2.5">
                <Label>Payment method</Label>
                <p className="text-xs capitalize text-gray-900">{pricing.method}</p>
              </div>
              <div className="rounded-xl bg-gray-50 p-2.5">
                <Label>Payment status</Label>
                <p className="text-xs capitalize text-gray-900">{pricing.status}</p>
              </div>
            </div>
          </Card>

          <Card icon={CreditCard} title="Payment trail">
            {booking.trail.length === 0 ? (
              <p className="text-center text-xs text-gray-500">No payment has been recorded for this booking yet.</p>
            ) : (
              <ul className="space-y-2.5">
                {booking.trail.map((t, i) => (
                  <li key={`${t.title}-${i}`} className="flex justify-between gap-3">
                    <div>
                      <p className="text-sm text-gray-900">{t.title}</p>
                      <p className="text-xs text-gray-400">{[t.at ? dateTime(t.at) : "", t.sub].filter(Boolean).join(" · ")}</p>
                    </div>
                    <span className={`shrink-0 text-sm font-semibold tabular-nums ${t.amount < 0 ? "text-red-600" : "text-emerald-700"}`}>
                      {t.amount < 0 ? "−" : "+"}{fullMoney(Math.abs(t.amount))}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {booking.split.length ? (
            <Card icon={PieChart} title="Revenue split">
              <Money rows={booking.split} />
            </Card>
          ) : null}
        </div>
      </div>

      <AssignContractorDialog target={target} onClose={() => setTarget(null)} onDone={load} />
      <CancelBookingDialog booking={booking} open={cancelling} onClose={() => setCancelling(false)} onDone={load} />
    </div>
  );
}
