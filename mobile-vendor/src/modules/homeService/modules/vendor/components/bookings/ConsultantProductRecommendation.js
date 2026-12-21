import { confirmAsync, window } from "@/dom/browser";
import { Button, Div, H3, P, Span } from "@/dom/elements";
import { Img } from "@/dom/media";
import { Input, Textarea } from "@/dom/forms";
import React, { useEffect, useMemo, useState } from 'react';
import { toast } from "@/dom/toast";
import api from "@/modules/homeService/services/api";

// IMAGE_CONSULTANT booking, consultant side.
// The customer booked only the consultation for a category. After reaching the home the consultant
// sees EVERY product of that category (zone prices), adds / removes items and sets quantities as the
// customer wants, then taps "Generate Final Bill". The customer confirms on their booking and pays
// online or in cash. If they do not want anything the booking closes as "consultation only".
// Backend: controllers/bookingControllers/consultantProductFlowController.js
const VISITED_STATUSES = ['visited', 'in_progress', 'work_done', 'work_done_submitted', 'final_settlement', 'completed'];

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

const ORDER_STAGE = {
  awaiting_customer: { tone: 'amber', title: 'Final bill sent', text: 'Waiting for the customer to confirm.' },
  awaiting_payment: { tone: 'amber', title: 'Customer is paying online', text: 'Payment is in progress on the customer app.' },
  cash_pending: { tone: 'blue', title: 'Collect cash', text: 'Customer confirmed the items and chose cash.' },
  paid: { tone: 'green', title: 'Paid online', text: 'Items booked. Booking completed.' },
  cash_collected: { tone: 'green', title: 'Cash collected', text: 'Items booked. Booking completed.' },
  declined: { tone: 'gray', title: 'No items booked', text: 'Consultation only.' },
  cancelled: { tone: 'gray', title: 'No items booked', text: 'Consultation only.' }
};
const TONES = {
  amber: 'bg-amber-50 border-amber-200 text-amber-800',
  blue: 'bg-orange-50 border-orange-200 text-orange-800',
  green: 'bg-emerald-50 border-emerald-200 text-emerald-800',
  gray: 'bg-gray-50 border-gray-200 text-gray-700'
};

export default function ConsultantProductRecommendation({ booking, onChanged }) {
  const rec = booking?.consultantRecommendation;
  const orderStatus = rec?.order?.status || 'none';
  const hasSent = !!(rec && rec.items && rec.items.length > 0);
  const locked = hasSent && ['awaiting_payment', 'cash_pending', 'paid', 'cash_collected'].includes(orderStatus);
  const consultationOnly = ['declined', 'cancelled'].includes(orderStatus) && !!rec?.submittedAt;

  const [catalog, setCatalog] = useState([]);
  const [loading, setLoading] = useState(false);
  const [qty, setQty] = useState({}); // productId -> quantity
  const [search, setSearch] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);

  const visited = VISITED_STATUSES.includes(booking?.status);
  const isImageBased = booking?.serviceId?.serviceType === 'image_base' || booking?.serviceType === 'image_base';
  const categoryId = booking?.categoryId?._id || booking?.categoryId;
  const zoneId = booking?.zoneId?._id || booking?.zoneId;
  const bookingId = booking?._id || booking?.id;
  const showPicker = visited && !locked && !consultationOnly && (!hasSent || editing);

  useEffect(() => {
    if (!showPicker || !categoryId) return undefined;
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const res = await api.get('/public/consultant-page', { params: { categoryId, zoneId: zoneId || undefined } });
        if (cancelled) return;
        const data = res.data?.data || {};
        const setLine = Number(data.page?.setPrice) > 0 ? [{
          _id: '__complete_set__',
          isSet: true,
          name: data.page?.setTitle || 'Complete set',
          price: Number(data.page.setPrice) || 0,
          images: data.page?.setImages?.[0] ? [{ url: data.page.setImages[0] }] : []
        }] : [];
        setCatalog([...setLine, ...(data.products || [])]);
      } catch {
        if (!cancelled) toast.error('Could not load the product catalog');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [showPicker, categoryId, zoneId]);

  // Editing an already sent bill starts from its items.
  useEffect(() => {
    if (editing && hasSent) {
      const next = {};
      rec.items.forEach((i) => { next[i.isSet ? '__complete_set__' : String(i.productId)] = i.quantity || 1; });
      setQty(next);
      setNote(rec.note || '');
    }
  }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps

  const chosen = useMemo(
    () => catalog.filter((p) => (qty[p._id] || 0) > 0).map((p) => ({ ...p, quantity: qty[p._id] })),
    [catalog, qty]
  );
  const total = chosen.reduce((s, p) => s + (Number(p.price) || 0) * p.quantity, 0);
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? catalog.filter((p) => String(p.name || '').toLowerCase().includes(q)) : catalog;
  }, [catalog, search]);

  const bump = (id, delta) => setQty((q) => ({ ...q, [id]: Math.max(0, Math.min(99, (q[id] || 0) + delta)) }));

  const sendBill = async () => {
    if (chosen.length === 0) { toast.error('Add at least one item to the bill'); return; }
    if (!(await confirmAsync(`Send the final bill of ${inr(total)} (${chosen.length} item${chosen.length > 1 ? 's' : ''}) to the customer?`))) return;
    try {
      setBusy(true);
      const res = await api.post(`/vendors/bookings/${bookingId}/consultant-products`, {
        items: chosen.map((p) => ({ isSet: p.isSet === true, productId: p.isSet ? undefined : p._id, quantity: p.quantity })),
        note
      });
      toast.success(res.data?.message || 'Final bill sent to the customer');
      setEditing(false);
      onChanged?.();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not send the final bill');
    } finally {
      setBusy(false);
    }
  };

  const completeWithoutProducts = async () => {
    if (!(await confirmAsync('Close this booking as consultation only? No items will be billed.'))) return;
    try {
      setBusy(true);
      const res = await api.post(`/vendors/bookings/${bookingId}/consultant-products`, { items: [], note, completeWithoutProducts: true });
      toast.success(res.data?.message || 'Consultation completed');
      onChanged?.();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not complete the consultation');
    } finally {
      setBusy(false);
    }
  };

  const setOrder = async (status) => {
    if (status === 'cash_collected' && !(await confirmAsync(`Confirm you received ${inr(rec?.order?.total)} in cash?`))) return;
    try {
      setBusy(true);
      const res = await api.put(`/vendors/bookings/${bookingId}/product-order/status`, { status });
      toast.success(res.data?.message || 'Updated');
      onChanged?.();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not update the order');
    } finally {
      setBusy(false);
    }
  };

  if (!isImageBased) return null;
  if (!visited && !hasSent) return null;

  const stage = ORDER_STAGE[orderStatus];

  return (
    <Div className="bg-white border border-indigo-100 rounded-2xl mb-6 shadow-sm overflow-hidden">
      <Div className="px-4 py-3 bg-gradient-to-r from-[#0F2444] to-[#1e3a8a] text-white">
        <H3 className="text-sm font-bold">Site visit · Items &amp; final bill</H3>
        <P className="text-[11px] text-white/70 mt-0.5">
          {showPicker
            ? 'Add what the customer wants from this category, set quantities, then generate the final bill.'
            : 'Bill status for this customer.'}
        </P>
      </Div>

      <Div className="p-4 space-y-4">
        {stage && (
          <Div className={`rounded-xl border px-3 py-2.5 ${TONES[stage.tone]}`}>
            <P className="text-xs font-bold">{stage.title}</P>
            <P className="text-[11px] mt-0.5">{stage.text}</P>
          </Div>
        )}

        {hasSent && !showPicker && (
          <Div className="space-y-2">
            <Div className="rounded-xl border border-gray-100 divide-y divide-gray-100">
              {rec.items.map((p, i) => (
                <Div key={i} className="flex items-center gap-2.5 p-2.5">
                  {p.image ? <Img src={p.image} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0" /> : <Div className="w-10 h-10 rounded-lg bg-gray-100 shrink-0" />}
                  <Div className="min-w-0 flex-1">
                    <P className="text-xs font-semibold text-gray-800 truncate">{p.name}</P>
                    <P className="text-[11px] text-gray-500">{p.quantity} × {inr(p.price)}</P>
                  </Div>
                  <Span className="text-xs font-bold text-gray-900">{inr(p.price * p.quantity)}</Span>
                </Div>
              ))}
            </Div>
            <Div className="flex justify-between text-sm font-bold text-gray-900 px-1">
              <Span>Final bill</Span><Span>{inr(rec.itemsTotal)}</Span>
            </Div>
            {rec.note ? <P className="text-xs text-gray-500 italic px-1">Note: {rec.note}</P> : null}

            {orderStatus === 'cash_pending' && (
              <Div className="flex gap-2 pt-1">
                <Button type="button" disabled={busy} onClick={() => setOrder('cash_collected')} className="flex-1 py-3 rounded-xl bg-emerald-600 text-white text-xs font-bold disabled:opacity-60">
                  Cash received {inr(rec.order?.total)} · Complete
                </Button>
                <Button type="button" disabled={busy} onClick={() => setOrder('cancelled')} className="px-4 py-3 rounded-xl bg-red-50 text-red-600 text-xs font-bold disabled:opacity-60">Cancel</Button>
              </Div>
            )}
            {!locked && !consultationOnly && (
              <Button type="button" onClick={() => setEditing(true)} className="text-xs font-bold text-indigo-700 underline px-1">Edit the bill</Button>
            )}
          </Div>
        )}

        {showPicker && (
          <Div className="space-y-3">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search items..."
              className="w-full border border-gray-200 bg-gray-50 rounded-xl px-3.5 py-2.5 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-300"
            />
            {loading ? (
              <P className="text-xs text-gray-400 py-6 text-center">Loading items…</P>
            ) : catalog.length === 0 ? (
              <P className="text-xs text-gray-500 py-6 text-center border border-dashed border-gray-300 rounded-xl">
                No items are available in this customer&apos;s zone.
              </P>
            ) : (
              <Div className="max-h-[26rem] overflow-y-auto rounded-2xl border border-gray-200 bg-white divide-y divide-gray-100 shadow-sm">
                {visible.map((p) => {
                  const n = qty[p._id] || 0;
                  return (
                    <Div key={p._id} className={`flex items-center gap-3 p-3 transition-colors ${n > 0 ? 'bg-indigo-50/40' : 'bg-white'}`}>
                      {p.images?.[0]?.url
                        ? <Img src={p.images[0].url} alt="" className="w-[72px] h-[60px] rounded-xl object-cover shrink-0" />
                        : <Div className="w-[72px] h-[60px] rounded-xl bg-gray-100 shrink-0" />}
                      <Div className="min-w-0 flex-1">
                        <P className="text-sm font-semibold text-gray-900 leading-tight">{p.name}</P>
                        {p.isSet && <Span className="inline-block mt-0.5 text-[9px] font-bold uppercase tracking-wide text-indigo-700 bg-indigo-100 rounded px-1.5 py-0.5">Complete set</Span>}
                        <P className="text-sm font-bold text-gray-800 mt-1">{Number(p.price) > 0 ? inr(p.price) : 'Included'}</P>
                      </Div>
                      <Div className="inline-flex items-stretch h-9 rounded-xl border border-gray-300 bg-gray-50 overflow-hidden shrink-0 divide-x divide-gray-300">
                        <Button type="button" aria-label="Decrease" disabled={n === 0} onClick={() => bump(p._id, -1)} className="w-9 flex items-center justify-center text-lg font-bold text-gray-800 active:bg-gray-200 disabled:opacity-30 transition-colors">−</Button>
                        <Span className="w-9 flex items-center justify-center bg-white text-sm font-bold text-gray-900 tabular-nums">{n}</Span>
                        <Button type="button" aria-label="Increase" onClick={() => bump(p._id, 1)} className="w-9 flex items-center justify-center text-lg font-bold text-gray-800 active:bg-gray-200 transition-colors">+</Button>
                      </Div>
                    </Div>
                  );
                })}
                {visible.length === 0 && <P className="text-xs text-gray-400 text-center py-4">No item matches your search.</P>}
              </Div>
            )}

            {chosen.length > 0 && (
              <Div className="rounded-2xl border border-gray-200 bg-white overflow-hidden shadow-sm">
                <Div className="flex items-center justify-between px-3.5 py-2 bg-gray-50 border-b border-gray-200">
                  <P className="text-[11px] font-bold uppercase tracking-wider text-gray-600">Bill preview</P>
                  <Span className="text-[11px] font-semibold text-gray-500">{chosen.length} item{chosen.length > 1 ? 's' : ''}</Span>
                </Div>
                <Div className="divide-y divide-dashed divide-gray-200">
                  {chosen.map((p) => (
                    <Div key={p._id} className="flex items-center gap-2 px-3.5 py-2.5">
                      <Div className="min-w-0 flex-1">
                        <P className="text-xs font-semibold text-gray-900 truncate">{p.name}</P>
                        <P className="text-[11px] text-gray-500">{p.quantity} × {inr(p.price)}</P>
                      </Div>
                      <Span className="text-xs font-bold text-gray-900 shrink-0">{inr((Number(p.price) || 0) * p.quantity)}</Span>
                      <Button type="button" aria-label="Remove item" onClick={() => setQty((q) => ({ ...q, [p._id]: 0 }))} className="w-6 h-6 rounded-full bg-red-50 text-red-500 text-xs font-bold flex items-center justify-center shrink-0">×</Button>
                    </Div>
                  ))}
                </Div>
                <Div className="flex items-center justify-between px-3.5 py-3 bg-[#0F2444] text-white">
                  <Span className="text-xs font-semibold uppercase tracking-wide text-white/80">Total payable</Span>
                  <Span className="text-lg font-extrabold">{inr(total)}</Span>
                </Div>
              </Div>
            )}

            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              maxLength={500}
              placeholder="Note for the customer (optional) - size, placement, finish"
              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs"
            />

            <Button
              type="button"
              onClick={sendBill}
              disabled={busy || chosen.length === 0}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 text-white text-sm font-bold shadow-md shadow-emerald-600/20 active:scale-[0.99] transition-all disabled:opacity-50 disabled:shadow-none"
            >
              {busy ? 'Sending…' : `Generate Final Bill${chosen.length ? ` · ${inr(total)}` : ''}`}
            </Button>
            <Div className="flex gap-2">
              {editing && (
                <Button type="button" onClick={() => setEditing(false)} className="px-4 py-2.5 rounded-xl bg-gray-100 text-xs font-bold text-gray-600">Cancel</Button>
              )}
              <Button
                type="button"
                onClick={completeWithoutProducts}
                disabled={busy}
                className="flex-1 py-2.5 rounded-xl border border-gray-300 text-gray-600 text-xs font-bold disabled:opacity-50"
              >
                Customer wants no items · Close as consultation only
              </Button>
            </Div>
          </Div>
        )}
      </Div>
    </Div>
  );
}
