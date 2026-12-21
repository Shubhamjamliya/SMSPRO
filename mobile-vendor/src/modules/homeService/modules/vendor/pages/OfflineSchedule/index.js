import { confirmAsync, window } from "@/dom/browser";
import { A, Button, Div, H2, Label, Li, P, Span, Ul } from "@/dom/elements";
import { Form, Input, Textarea } from "@/dom/forms";
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from "@/modules/homeService/lib/router";
import {
  FiCalendar, FiClock, FiAlertCircle,
  FiRefreshCw, FiXCircle, FiPhone
} from "@/dom/react-icons";
import { toast } from "@/dom/toast";
import Header from "@/modules/homeService/modules/vendor/components/layout/Header";
import offlineRequestService from "@/modules/homeService/modules/vendor/services/offlineRequestService";
import api from "@/modules/homeService/services/api";
import { vendorTheme as themeColors } from "@/modules/homeService/theme";

const STATUS_STYLE = {
  pending: { label: 'Pending approval', cls: 'bg-amber-100 text-amber-800' },
  approved: { label: 'Approved — scheduled', cls: 'bg-orange-100 text-orange-800' },
  active: { label: 'Active (offline now)', cls: 'bg-purple-100 text-purple-800' },
  rejected: { label: 'Rejected', cls: 'bg-red-100 text-red-700' },
  cancelled: { label: 'Cancelled', cls: 'bg-gray-100 text-gray-600' },
  completed: { label: 'Completed', cls: 'bg-green-100 text-green-700' }
};

const formatRange = (req) => req.windowLabel || (() => {
  if (req.type === 'hours') {
    return `${req.startDate} · ${req.startTime} – ${req.endTime} (IST)`;
  }
  if (req.startDate === req.endDate) return `${req.startDate} · Full day (IST)`;
  return `${req.startDate} → ${req.endDate} · Full days (IST)`;
})();

export default function OfflineSchedule() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [data, setData] = useState({
    requests: [],
    activeRequest: null,
    pendingCount: 0,
    today: '',
    minSelectableDate: '',
    bookingSlots: [],
    slotConfig: null
  });

  const [type, setType] = useState('full_day');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  // Multi-select — vendor taps individual slot buttons (same grid style as the user-side "Select
  // Time Slot" picker) instead of one contiguous start/end range. Holds the selected slots' `start`
  // values (e.g. '10:00').
  const [selectedSlots, setSelectedSlots] = useState([]);
  const [reason, setReason] = useState('');
  const [supportPhone, setSupportPhone] = useState('');

  const bookingSlots = data.bookingSlots || [];
  const minDate = data.minSelectableDate || '';

  const toggleSlot = (start) => {
    setSelectedSlots((prev) => (prev.includes(start) ? prev.filter((s) => s !== start) : [...prev, start]));
  };

  // Preview of the contiguous windows the current picks will collapse into (adjacent picks merge)
  // — mirrors groupSlotStartsIntoRanges on the backend, purely for the "Offline window(s)" preview.
  const previewRanges = useMemo(() => {
    const indices = selectedSlots
      .map((s) => bookingSlots.findIndex((slot) => slot.start === s))
      .filter((idx) => idx !== -1)
      .sort((a, b) => a - b);
    const ranges = [];
    let rangeStart = null;
    let prev = null;
    for (const idx of indices) {
      if (rangeStart === null) rangeStart = idx;
      else if (idx !== prev + 1) {
        const startDisp = bookingSlots[rangeStart]?.startDisplay || bookingSlots[rangeStart]?.display?.split(' - ')[0] || bookingSlots[rangeStart]?.display;
        const endDisp = bookingSlots[prev]?.endDisplay || bookingSlots[prev]?.displayRange?.split(' - ')[1] || bookingSlots[prev]?.end;
        ranges.push({ start: startDisp, end: endDisp });
        rangeStart = idx;
      }
      prev = idx;
    }
    if (rangeStart !== null) {
      const startDisp = bookingSlots[rangeStart]?.startDisplay || bookingSlots[rangeStart]?.display?.split(' - ')[0] || bookingSlots[rangeStart]?.display;
      const endDisp = bookingSlots[prev]?.endDisplay || bookingSlots[prev]?.displayRange?.split(' - ')[1] || bookingSlots[prev]?.end;
      ranges.push({ start: startDisp, end: endDisp });
    }
    return ranges;
  }, [selectedSlots, bookingSlots]);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await offlineRequestService.getAll();
      if (res.success) {
        const slots = res.bookingSlots || [];
        setData({
          requests: res.requests || [],
          activeRequest: res.activeRequest || null,
          pendingCount: res.pendingCount || 0,
          today: res.today || '',
          minSelectableDate: res.minSelectableDate || '',
          bookingSlots: slots,
          slotConfig: res.slotConfig || null
        });
        setStartDate((prev) => prev || res.minSelectableDate || '');
        setEndDate((prev) => prev || res.minSelectableDate || '');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load offline schedule');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    api.get('/public/config').then((res) => {
      const phone = res.data?.settings?.supportPhone || res.data?.data?.settings?.supportPhone;
      if (phone) setSupportPhone(phone);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (type === 'hours' && startDate) setEndDate(startDate);
  }, [type, startDate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!startDate || !endDate) {
      toast.error('Please select dates');
      return;
    }
    if (type === 'hours' && selectedSlots.length === 0) {
      toast.error('Please select at least one slot');
      return;
    }
    try {
      setSubmitting(true);
      let res;
      if (type === 'hours') {
        res = await offlineRequestService.submitBatch({
          startDate,
          slotStarts: selectedSlots,
          reason: reason.trim()
        });
      } else {
        res = await offlineRequestService.submit({
          type,
          startDate,
          endDate,
          reason: reason.trim()
        });
      }
      if (res.success) {
        toast.success(res.message || 'Request submitted');
        setReason('');
        setSelectedSlots([]);
        await load();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit request');
    } finally {
      setSubmitting(false);
    }
  };

  const [cancellingId, setCancellingId] = useState(null);

  const handleCancelPending = async (id) => {
    if (!(await confirmAsync('Cancel this offline request? It will not be sent to admin for approval.'))) {
      return;
    }
    try {
      setCancellingId(id);
      const res = await offlineRequestService.cancelPending(id);
      if (res.success) {
        toast.success('Request cancelled');
        load();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not cancel request');
    } finally {
      setCancellingId(null);
    }
  };

  const inForcedOffline = data.activeRequest?.status === 'active';

  return (
    <Div className="min-h-screen pb-24" style={{ background: themeColors.backgroundGradient }}>
      <Header title="Schedule Offline" onBack={() => navigate(-1)} showOnlineToggle={false} />

      <Div className="px-4 pt-14 space-y-4 max-w-lg mx-auto">
        {/* Today cannot go offline — contact support */}
        <Div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 shadow-sm">
          <Div className="flex items-start gap-3">
            <FiAlertCircle className="shrink-0 mt-0.5 text-amber-600 w-5 h-5" />
            <Div>
              <P className="text-sm font-bold text-amber-900">Today ({data.today || '—'} IST) — offline not allowed</P>
              <P className="text-xs text-amber-800 mt-1 leading-relaxed">
                You cannot schedule yourself offline for today. For same-day offline, please contact support.
              </P>
              {supportPhone ? (
                <A
                  href={`tel:${supportPhone.replace(/\s/g, '')}`}
                  className="inline-flex items-center gap-1.5 mt-2 text-xs font-bold text-amber-700"
                >
                  <FiPhone className="w-3.5 h-3.5" />
                  Call Support: {supportPhone}
                </A>
              ) : (
                <P className="text-xs font-bold text-amber-700 mt-2">Contact support via Help &amp; Support</P>
              )}
            </Div>
          </Div>
        </Div>

        <Div className="rounded-2xl border border-purple-100 bg-white p-4 shadow-sm">
          <P className="text-sm text-gray-600 leading-relaxed">
            You stay <Span className="font-bold text-green-600">online</Span> by default when you open the app.
            To go offline, pick a <Span className="font-semibold">future date</Span> (from tomorrow onwards). Admin must approve before it applies.
          </P>
          {inForcedOffline && (
            <P className="mt-3 text-sm font-semibold text-purple-700 flex items-start gap-2">
              <FiAlertCircle className="shrink-0 mt-0.5" />
              You are currently offline per an approved schedule. Contact admin to cancel early.
            </P>
          )}
        </Div>

        <Form onSubmit={handleSubmit} className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm space-y-4">
          <H2 className="font-bold text-gray-900 flex items-center gap-2">
            <FiCalendar className="text-purple-600" />
            New offline request
          </H2>

          <Div className="flex gap-2 p-1 bg-gray-100 rounded-xl">
            {[
              { id: 'full_day', label: 'Full day(s)' },
              { id: 'hours', label: 'Specific hours' }
            ].map((opt) => (
              <Button
                key={opt.id}
                type="button"
                onClick={() => setType(opt.id)}
                className={`flex-1 py-2 rounded-lg text-xs font-bold transition ${
                  type === opt.id ? 'bg-white shadow text-purple-700' : 'text-gray-500'
                }`}
              >
                {opt.label}
              </Button>
            ))}
          </Div>

          <Div>
            <Label className="text-xs font-bold text-gray-500 uppercase">From date</Label>
            <Input
              type="date"
              required
              min={minDate}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="mt-1 w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm"
            />
            <P className="text-[10px] text-gray-400 mt-1">
              Earliest selectable: {minDate || '—'} (tomorrow IST)
            </P>
          </Div>

          {type === 'full_day' && (
            <Div>
              <Label className="text-xs font-bold text-gray-500 uppercase">To date</Label>
              <Input
                type="date"
                required
                min={startDate || minDate}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1 w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm"
              />
            </Div>
          )}

          {type === 'hours' && (
            <>
              {data.slotConfig && (
                <P className="text-[10px] text-gray-500 bg-gray-50 rounded-lg px-3 py-2">
                  Booking slots: {data.slotConfig.slotsStartTime} – {data.slotConfig.slotsEndTime}
                  {' · '}{data.slotConfig.slotIntervalGap} min intervals
                  {' '}(set by admin — updates automatically)
                </P>
              )}

              {bookingSlots.length === 0 ? (
                <P className="text-sm text-amber-600">No booking slots configured. Ask admin to set slots in Settings.</P>
              ) : (
                <Div className="space-y-3">
                  <Div>
                    <Div className="flex items-center justify-between">
                      <Label className="text-xs font-bold text-gray-500 uppercase">Select slot(s)</Label>
                      {selectedSlots.length > 0 && (
                        <Button
                          type="button"
                          onClick={() => setSelectedSlots([])}
                          className="text-[11px] font-bold text-purple-600"
                        >
                          Clear ({selectedSlots.length})
                        </Button>
                      )}
                    </Div>
                    <P className="text-[10px] text-gray-400 mt-0.5 mb-2">
                      Tap any slots you will NOT be available for — pick as many as you need, they don't have to be next to each other.
                    </P>
                    <Div className="grid grid-cols-2 gap-2">
                      {bookingSlots.map((slot) => {
                        const isSelected = selectedSlots.includes(slot.start);
                        return (
                          <Button
                            key={slot.start}
                            type="button"
                            onClick={() => toggleSlot(slot.start)}
                            className={`py-2.5 px-2 rounded-xl text-xs font-semibold border transition text-center flex items-center justify-center ${
                              isSelected
                                ? 'bg-purple-600 border-purple-600 text-white shadow-sm'
                                : 'bg-white border-gray-200 text-gray-700'
                            }`}
                          >
                            {slot.display}
                          </Button>
                        );
                      })}
                    </Div>
                  </Div>

                  {previewRanges.length > 0 && (
                    <Div className="rounded-xl bg-purple-50 border border-purple-100 px-3 py-2 text-xs text-purple-800 space-y-1">
                      <P className="font-bold flex items-center gap-1"><FiClock /> Offline window{previewRanges.length > 1 ? 's' : ''}:</P>
                      {previewRanges.map((r, i) => (
                        <P key={i}>{r.start} → {r.end}</P>
                      ))}
                    </Div>
                  )}
                </Div>
              )}
            </>
          )}

          <Div>
            <Label className="text-xs font-bold text-gray-500 uppercase">Reason (optional)</Label>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              maxLength={500}
              placeholder="e.g. Personal leave, festival..."
              className="mt-1 w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm resize-none"
            />
          </Div>

          <Button
            type="submit"
            disabled={submitting || loading || (type === 'hours' && bookingSlots.length === 0)}
            className="w-full py-3 rounded-xl text-white font-bold text-sm disabled:opacity-60"
            style={{ backgroundColor: themeColors.button }}
          >
            {submitting ? 'Submitting...' : 'Submit for admin approval'}
          </Button>
        </Form>

        <Div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
          <Div className="flex items-center justify-between mb-3">
            <H2 className="font-bold text-gray-900">Your requests</H2>
            <Button type="button" onClick={load} className="p-2 text-gray-400">
              <FiRefreshCw className={loading ? 'animate-spin' : ''} />
            </Button>
          </Div>

          {loading ? (
            <P className="text-sm text-gray-400 py-6 text-center">Loading...</P>
          ) : data.requests.length === 0 ? (
            <P className="text-sm text-gray-400 py-6 text-center">No offline requests yet</P>
          ) : (
            <Ul className="space-y-3">
              {data.requests.map((req) => {
                const st = STATUS_STYLE[req.status] || STATUS_STYLE.pending;
                return (
                  <Li key={req.id} className="border border-gray-100 rounded-xl p-3">
                    <Div className="flex items-start justify-between gap-2">
                      <Div>
                        <Span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-lg ${st.cls}`}>
                          {st.label}
                        </Span>
                        <P className="text-sm font-semibold text-gray-800 mt-2 flex items-center gap-1">
                          <FiClock className="text-gray-400" />
                          {formatRange(req)}
                        </P>
                        {req.reason && <P className="text-xs text-gray-500 mt-1">{req.reason}</P>}
                        {req.adminNote && (
                          <P className="text-xs text-gray-600 mt-1 bg-gray-50 rounded-lg p-2">
                            Admin: {req.adminNote}
                          </P>
                        )}
                      </Div>
                      {req.status === 'pending' && (
                        <Button
                          type="button"
                          onClick={() => handleCancelPending(req.id)}
                          disabled={cancellingId === req.id}
                          className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-600 text-[11px] font-bold disabled:opacity-60"
                        >
                          <FiXCircle className="w-3.5 h-3.5" />
                          {cancellingId === req.id ? 'Cancelling...' : 'Cancel'}
                        </Button>
                      )}
                    </Div>
                  </Li>
                );
              })}
            </Ul>
          )}
        </Div>
      </Div>
    </Div>
  );
}
