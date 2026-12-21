import { confirmAsync, window } from "@/dom/browser";
import { Button, Div, P, Span } from "@/dom/elements";
import React, { useEffect, useRef, useState } from 'react';
import { FiPlay, FiSquare, FiClock } from "@/dom/react-icons";
import api from "@/modules/homeService/services/api";

// Live service timer for MINUTE_BASED bookings (vendor booking details, after the visit is verified).
//   • Start  → the clock counts up from 00:00:00 against the minutes the customer booked
//   • Past the booked minutes → the extra time and its extra price show live (billed per started
//     10-minute block at the service's "Extra ₹/10 min" rate — same rule the server applies)
//   • End    → freezes the total; the extra is then billed with the work and collected from the
//     customer in the normal payment step.
// All times come from the server (booking.minuteTimer, booking.serverNow); this only renders them.

const BLOCK_SECONDS = 600;

const parseMinutes = (booking) => {
  for (const item of booking?.bookedItems || []) {
    const m = String(item?.card?.duration ?? '').match(/(\d+)/);
    if (m && Number(m[1]) > 0) return Number(m[1]);
  }
  return 0;
};

const pad = (n) => String(n).padStart(2, '0');
const clock = (sec) => `${pad(Math.floor(sec / 3600))}:${pad(Math.floor((sec % 3600) / 60))}:${pad(sec % 60)}`;
const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

const MinuteTimerCard = ({ booking, readOnly = false, busy = false, onStart, onEnd, audience = 'vendor' }) => {
  const isCustomer = audience === 'customer';
  const t = booking?.minuteTimer || {};
  const bookedMinutes = Number(t.bookedMinutes) || parseMinutes(booking);
  const bookedSec = bookedMinutes * 60;

  const started = !!t.startedAt;
  const ended = !!t.endedAt;
  const running = started && !ended;

  // Render against the SERVER's clock, not the device's — and measured fresh: booking.serverNow comes
  // off a booking response that may be cached/old, which skewed the clock by that age and made the
  // vendor's and customer's screens disagree. /public/time is never cached; half the round trip is
  // added so network delay doesn't skew it either. Re-measured every minute while the timer runs.
  const skewRef = useRef(0);
  useEffect(() => {
    if (booking?.serverNow) skewRef.current = Number(booking.serverNow) - Date.now(); // until the fresh read lands
    if (!running) return undefined;
    let cancelled = false;
    const sync = async () => {
      try {
        const t0 = Date.now();
        const res = await api.get('/public/time', { params: { _: t0 } });
        const t1 = Date.now();
        if (!cancelled && res.data?.now) skewRef.current = Number(res.data.now) + (t1 - t0) / 2 - t1;
      } catch { /* keep the previous skew */ }
    };
    sync();
    const id = setInterval(sync, 60000);
    return () => { cancelled = true; clearInterval(id); };
  }, [running, booking?.serverNow]);

  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!running) return undefined;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);

  const elapsed = ended
    ? Number(t.elapsedSeconds) || 0
    : started
      ? Math.max(0, Math.floor((now + skewRef.current - new Date(t.startedAt).getTime()) / 1000))
      : 0;

  const extraSec = Math.max(0, elapsed - bookedSec);
  const liveBlocks = extraSec > 0 ? Math.ceil(extraSec / BLOCK_SECONDS) : 0;
  const extraMinutes = ended ? Number(t.extraMinutes) || 0 : liveBlocks * 10;
  const extraCharge = ended ? Number(t.extraCharge) || 0 : liveBlocks * (Number(t.ratePer10) || 0);
  const overtime = extraMinutes > 0;
  const pct = bookedSec > 0 ? Math.min(100, (elapsed / bookedSec) * 100) : 0;

  // The customer only sees the timer once the vendor has started it.
  if (isCustomer && !started) return null;

  const confirmEnd = async () => {
    const msg = overtime
      ? `End the timer now?\n\nExtra time: ${extraMinutes} min\nExtra charge: ${inr(extraCharge)} (collected from the customer with the payment)`
      : 'End the timer now? The service finished within the booked time.';
    if ((await confirmAsync(msg))) onEnd?.();
  };

  return (
    <Div className="rounded-xl border border-gray-200 bg-white p-3.5 space-y-3 shadow-sm">
      <Div className="flex items-center justify-between">
        <Div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-gray-600">
          <FiClock className="w-3.5 h-3.5" /> Service timer
        </Div>
        <Span className="text-[11px] font-semibold text-gray-500">{bookedMinutes > 0 ? `${bookedMinutes} min booked` : 'Booked duration'}</Span>
      </Div>

      {!started && (
        <>
          <P className="text-xs text-gray-500 leading-relaxed">
            Start the timer when the work begins. Time beyond the booked {bookedMinutes || ''} minutes is charged extra and collected from the customer at payment.
          </P>
          {!readOnly && (
            <Button
              type="button"
              onClick={onStart}
              disabled={busy}
              className="w-full py-2.5 rounded-xl font-bold text-sm text-white flex items-center justify-center gap-2 active:scale-95 transition-all shadow-md disabled:opacity-60"
              style={{ background: 'linear-gradient(135deg, #10B981, #059669)', boxShadow: '0 4px 12px rgba(16,185,129,0.3)' }}
            >
              <FiPlay className="w-4 h-4" /> {busy ? 'Starting…' : 'Start'}
            </Button>
          )}
        </>
      )}

      {started && (
        <>
          <Div className="text-center">
            <Div className={`font-mono text-4xl font-black tabular-nums tracking-tight ${overtime ? 'text-red-600' : 'text-gray-900'}`}>{clock(elapsed)}</Div>
            <P className="text-[11px] text-gray-500 mt-1">
              {ended ? 'Service time' : (overtime ? 'Over the booked time' : `of ${bookedMinutes} min booked`)}
            </P>
          </Div>

          <Div className="h-2 rounded-full bg-gray-100 overflow-hidden">
            <Div className={`h-full rounded-full transition-all duration-500 ${overtime ? 'bg-red-500' : 'bg-emerald-500'}`} style={{ width: `${pct}%` }} />
          </Div>

          {overtime ? (
            <Div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 space-y-0.5">
              <P className="text-xs font-bold text-red-700">+{extraMinutes} min extra time</P>
              <P className="text-sm font-black text-red-700">{inr(extraCharge)} {isCustomer ? 'extra time charge' : 'extra to collect'}</P>
              {!ended && Number(t.ratePer10) > 0 && (
                <P className="text-[10px] text-red-500">{inr(t.ratePer10)} per 10 min · counted per started 10 minutes</P>
              )}
              {isCustomer && (
                <P className="text-[10px] text-red-500">
                  {ended
                    ? 'Added to your bill — pay it online or in cash to the professional.'
                    : 'Final amount is confirmed when the service ends. You can then pay online, or in cash to the professional.'}
                </P>
              )}
            </Div>
          ) : (
            ended && <P className="text-xs text-center font-semibold text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-lg py-2">Finished within the booked time — no extra charge</P>
          )}

          {running && !readOnly && (
            <Button
              type="button"
              onClick={confirmEnd}
              disabled={busy}
              className="w-full py-2.5 rounded-xl font-bold text-sm text-white flex items-center justify-center gap-2 active:scale-95 transition-all shadow-md disabled:opacity-60"
              style={{ background: 'linear-gradient(135deg, #EF4444, #DC2626)', boxShadow: '0 4px 12px rgba(239,68,68,0.3)' }}
            >
              <FiSquare className="w-4 h-4" /> {busy ? 'Ending…' : 'End'}
            </Button>
          )}
          {running && readOnly && !isCustomer && <P className="text-[11px] text-center text-gray-400">Timer running — the service provider controls it.</P>}
        </>
      )}
    </Div>
  );
};

export default MinuteTimerCard;
