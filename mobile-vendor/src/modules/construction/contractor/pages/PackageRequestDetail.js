import { confirmAsync, document, navigator, promptAsync, scrollIntoView, window } from "@/dom/browser";
import { A, Button, Div, H2, Label, Li, Ol, P, Span } from "@/dom/elements";
import { Input, Textarea } from "@/dom/forms";
import { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler } from "react-native";
import { useNavigate, useParams } from "@/dom/router";
import { toast } from "@/dom/toast";
import {
  ArrowLeft, Check, CheckCircle2, ClipboardCheck, Clock, KeyRound, MapPin, Navigation, Phone, Ruler,
} from "@/dom/lucide";
import contractorApi from "@/modules/construction/contractor/services/contractorApi";
import { dateTime, fullMoney } from "@/modules/construction/shared/format";
import { PhotoPicker } from "@/modules/construction/shared/FilePicker";
import ContractorShell from "@/modules/construction/contractor/components/ContractorShell";
import AmcQuoteForm from "@/modules/construction/contractor/components/AmcQuoteForm";
import MaterialsByFloor from "@/modules/construction/contractor/components/MaterialsByFloor";
import RouteCard from "@/modules/construction/contractor/components/RouteCard";
import QuoteChanges from "@/modules/construction/shared/QuoteChanges";
import QuoteScope from "@/modules/construction/shared/QuoteScope";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

const STEPS = [
  { key: "assigned", label: "Assigned" },
  { key: "on_the_way", label: "On the way" },
  { key: "arrived", label: "At site" },
  { key: "report_submitted", label: "Report sent" },
];

const ACCESS_OPTIONS = [
  { value: "easy", label: "Easy" },
  { value: "moderate", label: "Moderate" },
  { value: "difficult", label: "Difficult" },
];

const EMPTY_REPORT = {
  plotAreaSqft: "",
  builtUpAreaSqft: "",
  floorsPlanned: "",
  measurements: "",
  siteCondition: "",
  access: "",
  waterAvailable: null,
  electricityAvailable: null,
  recommendedScope: "",
  estimatedDurationDays: "",
  observations: "",
  notesForOffice: "",
  photos: [],
  materials: [],
};

/** The server's report back into form state: numbers as strings, blanks as empty. */
const toForm = (report, site) => {
  const next = { ...EMPTY_REPORT };
  // A report nobody has saved yet starts from what the customer entered when booking.
  if (!report?.savedAt) {
    if (site?.totalBuiltUpArea > 0) next.builtUpAreaSqft = String(site.totalBuiltUpArea);
    if (site?.floors > 0) next.floorsPlanned = String(site.floors);
  }
  if (!report) return next;
  Object.keys(EMPTY_REPORT).forEach((key) => {
    const value = report[key];
    if (value === null || value === undefined) return;
    next[key] = typeof value === "number" ? String(value) : value;
  });
  return next;
};

/** One optional coordinate read. A refusal or timeout just means "no location", never a blocked step. */
const readLocation = () =>
  new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 30000 },
    );
  });

const FLOOR_CHOICES = [
  { value: "1", label: "Ground only" },
  { value: "2", label: "G+1" },
  { value: "3", label: "G+2" },
  { value: "4", label: "G+3" },
];

/** 7 -> "1 week", 30 -> "1 month", 10 -> "10 days". */
const durationLabel = (days) => {
  if (days % 30 === 0) return `${days / 30} month${days === 30 ? "" : "s"}`;
  if (days % 7 === 0) return `${days / 7} week${days === 7 ? "" : "s"}`;
  return `${days} days`;
};

/** Add the chip's words to the text, or take them out again if they are already there. */
const toggleChip = (text, chip) => {
  const has = text.toLowerCase().includes(chip.toLowerCase());
  if (!has) return text.trim() ? `${text.trim().replace(/[,;]$/, "")}, ${chip}` : chip;
  const pattern = new RegExp(`(,\\s*)?${chip.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(,\\s*)?`, "i");
  return text.replace(pattern, (_, before, after) => (before && after ? ", " : "")).trim();
};

function Chips({ options, isOn, onTap, disabled }) {
  if (!options?.length) return null;
  return (
    <Div className="mb-2 flex flex-wrap gap-1.5">
      {options.map((o) => (
        <Button
          key={o.key}
          type="button"
          disabled={disabled}
          onClick={() => onTap(o)}
          className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
            isOn(o) ? "border-orange-500 bg-orange-50 text-orange-700" : "border-gray-300 text-gray-600"
          }`}
        >
          {o.label}
        </Button>
      ))}
    </Div>
  );
}

const inputClass =
  "w-full rounded-lg border border-gray-300 px-3 py-2.5 text-[14px] outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 disabled:bg-gray-50";

function Field({ label, required, hint, children }) {
  return (
    <Label className="block">
      <Span className="mb-1 block text-[13px] font-semibold text-gray-700">
        {label}
        {required ? <Span className="ml-0.5 text-red-500">*</Span> : null}
      </Span>
      {children}
      {hint ? <Span className="mt-1 block text-[11px] text-gray-400">{hint}</Span> : null}
    </Label>
  );
}

function YesNo({ value, onChange, disabled }) {
  return (
    <Div className="flex gap-2">
      {[[true, "Yes"], [false, "No"]].map(([v, label]) => (
        <Button
          key={label}
          type="button"
          disabled={disabled}
          onClick={() => onChange(value === v ? null : v)}
          className={`flex-1 rounded-lg border py-2 text-[13px] font-semibold transition-colors ${
            value === v ? "border-orange-500 bg-orange-50 text-orange-700" : "border-gray-300 text-gray-600"
          }`}
        >
          {label}
        </Button>
      ))}
    </Div>
  );
}

function Stepper({ stage }) {
  const current = Math.max(0, STEPS.findIndex((s) => s.key === stage));
  return (
    <Ol className="flex items-start">
      {STEPS.map((step, i) => {
        const done = i < current || stage === "report_submitted";
        const active = i === current && stage !== "report_submitted";
        return (
          <Li key={step.key} className="relative flex flex-1 flex-col items-center text-center">
            {i > 0 ? (
              <Span
                className={`absolute right-1/2 top-3.5 h-0.5 w-full -translate-y-1/2 ${
                  i <= current || stage === "report_submitted" ? "bg-orange-500" : "bg-gray-200"
                }`}
              />
            ) : null}
            <Span
              className={`relative z-1 flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold ${
                done
                  ? "bg-orange-500 text-white"
                  : active
                    ? "bg-white text-orange-600 ring-2 ring-orange-500"
                    : "bg-gray-100 text-gray-400"
              }`}
            >
              {done ? <Check className="h-3.5 w-3.5" /> : i + 1}
            </Span>
            <Span className={`mt-1.5 text-[10px] font-semibold leading-tight ${done || active ? "text-gray-800" : "text-gray-400"}`}>
              {step.label}
            </Span>
          </Li>
        );
      })}
    </Ol>
  );
}

/**
 * One booking, and everything the contractor does for its site visit:
 * accept it, start the journey, confirm arrival with the customer's OTP, then send the
 * measurements and photos to the office as the site visit report.
 */
export default function PackageRequestDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [materialOptions, setMaterialOptions] = useState([]);
  const [showQtyErrors, setShowQtyErrors] = useState(false);
  const [showRoute, setShowRoute] = useState(false);
  // Once the route has been opened after arrival it stays loaded, only hidden, so showing it again is instant.
  const [routeOpened, setRouteOpened] = useState(false);
  const reportRef = useRef(null);
  const [leavePrompt, setLeavePrompt] = useState(false);
  const lastStageRef = useRef(null);
  const [busy, setBusy] = useState("");
  const [otp, setOtp] = useState("");
  const [form, setForm] = useState({ ...EMPTY_REPORT });
  // Whether the contractor is mid-edit: a background refresh must never overwrite their typing.
  const formDirtyRef = useRef(false);

  const load = useCallback(async () => {
    try {
      const next = await contractorApi.getPackageRequest(id);
      setRequest(next);
      setForm((current) => (formDirtyRef.current ? current : toForm(next?.visit?.report, next?.site)));
    } catch (error) {
      toast.error(errorMessage(error, "Could not load this request"));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // The admin's rate card, names only. Empty on any failure: the contractor can still type items.
  useEffect(() => {
    contractorApi.getMaterialOptions(id).then(setMaterialOptions).catch(() => setMaterialOptions([]));
  }, [id]);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") load();
    };
    const timer = setInterval(refresh, 20000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load]);

  const run = async (name, fn, success) => {
    setBusy(name);
    try {
      const next = await fn();
      if (next) setRequest(next);
      if (success) toast.success(success);
      return next;
    } catch (error) {
      toast.error(errorMessage(error, "That did not work. Please try again."));
      await load();
      return null;
    } finally {
      setBusy("");
    }
  };

  // Once the OTP is confirmed the report is what comes next: bring it into view.
  const currentStage = request?.visit?.stage;
  // The standard report is being filled in: the page's own Save and Send replace the tab bar.
  const editingReport = Boolean(request) && request.package?.segment !== "amc" && currentStage === "arrived";

  useEffect(() => {
    const was = lastStageRef.current;
    lastStageRef.current = currentStage;
    if (was === "on_the_way" && currentStage === "arrived") {
      const timer = setTimeout(() => scrollIntoView(reportRef.current), 250);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [currentStage]);

  const setField = (key, value) => {
    formDirtyRef.current = true;
    setForm((f) => ({ ...f, [key]: value }));
  };

  const accept = () => run("accept", async () => {
    await contractorApi.acceptPackageRequest(id);
    return contractorApi.getPackageRequest(id);
  }, "It's yours — the customer's details are now shown");

  const confirmTheContract = async () => {
    const beforeCustomer = request.contract?.status === "pending_contractor";
    const result = await run(
      "contract-confirm",
      () => contractorApi.confirmPackageContract(id, request.contract?.revision),
      beforeCustomer ? "Confirmed — the quotation has gone to the customer" : "Confirmed — your site visit fee has been refunded",
    );
    if (result?.project?._id) {
      navigate(`/contractor/projects/${result.project._id}`);
    }
  };

  const declineTheContract = async () => {
    const beforeCustomer = request.contract?.status === "pending_contractor";
    const note = await promptAsync(beforeCustomer
      ? "Tell our team what is wrong with this quotation (optional). The customer has not seen it."
      : "Tell the customer why you can't take this on (optional). This does not refund your site visit fee.");
    if (note === null) return;
    await run("contract-decline", async () => {
      await contractorApi.declinePackageContract(id, note.trim());
      return contractorApi.getPackageRequest(id);
    }, beforeCustomer ? "Sent back to the office" : "Told the customer you can't take this on");
  };

  const decline = async () => {
    if (!(await confirmAsync("Pass on this request? It goes to other contractors."))) return;
    setBusy("decline");
    try {
      await contractorApi.declinePackageRequest(id, { reason: "other" });
      toast.success("Declined");
      navigate("/contractor/package-requests", { replace: true });
    } catch (error) {
      toast.error(errorMessage(error, "Could not decline this request"));
      setBusy("");
    }
  };

  const startJourney = () => run("start", async () => {
    const location = await readLocation();
    return contractorApi.startJourney(id, location);
  }, "The customer has been told you are on the way");

  const confirmArrival = () => run("otp", async () => {
    const location = await readLocation();
    const next = await contractorApi.confirmArrival(id, otp.trim(), location);
    setOtp("");
    return next;
  }, "Visit confirmed — you can fill in the site report");

  const buildReport = () => ({
    ...form,
    plotAreaSqft: form.plotAreaSqft,
    photos: form.photos,
    // Half-typed empty rows are dropped rather than failing the save.
    materials: form.materials
      .filter((m) => m.description.trim())
      .map(({ itemId, description, unit, quantity, notes, floor }) => ({ itemId, description, unit, quantity, notes, floor: floor || "" })),
  });

  const saveDraft = () => run("draft", async () => {
    const next = await contractorApi.saveVisitReport(id, buildReport(), false);
    formDirtyRef.current = false;
    return next;
  }, "Draft saved");

  // Leaving the report with edits that were never saved asks what to do with them.
  const leaveReport = () => {
    if (editingReport && formDirtyRef.current) setLeavePrompt(true);
    else navigate("/contractor/package-requests");
  };

  // Android back mid-report asks the same question as the arrow (the web asks on closing the tab).
  const leaveRef = useRef(leaveReport);
  useEffect(() => { leaveRef.current = leaveReport; });
  useEffect(() => {
    if (!editingReport) return undefined;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!formDirtyRef.current) return false;
      leaveRef.current();
      return true;
    });
    return () => sub.remove();
  }, [editingReport]);

  const saveAndLeave = async () => {
    const saved = await saveDraft();
    if (saved) {
      setLeavePrompt(false);
      navigate("/contractor/package-requests");
    }
  };

  const sendReport = async () => {
    if (form.materials.some((m) => m.description.trim() && !(Number(m.quantity) > 0))) {
      setShowQtyErrors(true);
      toast.error("Enter a quantity for every material");
      return;
    }
    if (!(await confirmAsync("Send this report to the office? You cannot change it afterwards."))) return;
    await run("submit", async () => {
      const next = await contractorApi.saveVisitReport(id, buildReport(), true);
      formDirtyRef.current = false;
      return next;
    }, "Report sent to the office");
  };

  if (loading) {
    return (
      <ContractorShell title="Site visit">
        <Div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Div key={i} className="h-28 animate-pulse rounded-xl bg-gray-100" />
          ))}
        </Div>
      </ContractorShell>
    );
  }

  if (!request) {
    return (
      <ContractorShell title="Site visit">
        <P className="py-16 text-center text-sm text-gray-500">This request is not available to you.</P>
        <Button
          type="button"
          onClick={() => navigate("/contractor/package-requests")}
          className="mx-auto block rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700"
        >
          Back to requests
        </Button>
      </ContractorShell>
    );
  }

  const stage = request.visit?.stage || "assigned";
  const mine = request.assignedToMe;
  const isAmc = request.package?.segment === "amc";
  const locked = stage === "report_submitted";
  const address = [request.site?.area, request.site?.city].filter(Boolean).join(", ");
  // The customer's pin gives turn-by-turn directions to the plot; without one, search the address text.
  const exact = request.siteExact;
  const mapsUrl = Number.isFinite(exact?.lat) && Number.isFinite(exact?.lng)
    ? `https://www.google.com/maps/dir/?api=1&destination=${exact.lat},${exact.lng}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(exact?.address || address)}`;

  return (
    <ContractorShell
      title="Site visit"
      subtitle={request.reference}
      onBack={editingReport ? leaveReport : undefined}
      bottomBar={editingReport ? (
        <Div className="flex gap-2">
          <Button
            type="button"
            onClick={saveDraft}
            disabled={Boolean(busy)}
            className="flex-1 rounded-xl border border-gray-300 py-3 text-[14px] font-semibold text-gray-700 disabled:opacity-50"
          >
            {busy === "draft" ? "Saving…" : "Save draft"}
          </Button>
          <Button
            type="button"
            onClick={sendReport}
            disabled={Boolean(busy)}
            className="flex flex-[1.4] items-center justify-center gap-1.5 rounded-xl bg-orange-500 py-3 text-[14px] font-semibold text-white disabled:bg-gray-200 disabled:text-gray-400"
          >
            <ClipboardCheck className="h-4 w-4" />
            {busy === "submit" ? "Sending…" : "Send to office"}
          </Button>
        </Div>
      ) : undefined}
    >
      <Button
        type="button"
        onClick={leaveReport}
        className="-mt-1 mb-3 inline-flex items-center gap-1 text-[13px] font-semibold text-gray-500"
      >
        <ArrowLeft className="h-4 w-4" /> All requests
      </Button>

      {/* Booking summary */}
      <Div className="rounded-xl border border-gray-200 p-4">
        <Div className="flex items-start justify-between gap-3">
          <Div className="min-w-0">
            <P className="truncate text-[16px] font-bold text-gray-900">{request.package?.name}</P>
            <P className="mt-0.5 text-[12px] capitalize text-gray-500">
              {request.package?.segment === "budget_service"
                ? "Budget Friendly service"
                : request.package?.segment === "amc"
                  ? `AMC plan · ${request.package?.durationMonths || 12} months`
                  : `${request.package?.segment} package`}
            </P>
          </Div>
          <Span className="shrink-0 rounded-full bg-orange-50 px-2.5 py-1 text-[11px] font-bold text-orange-700">
            {request.estimatedCost != null ? `≈ ${fullMoney(request.estimatedCost)}` : "Quoted after visit"}
          </Span>
        </Div>
        <Div className="mt-3 space-y-1.5 text-[13px] text-gray-600">
          <P className="flex items-start gap-1.5">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" />
            <Span>{address}</Span>
          </P>
          <P>
            {request.site?.totalBuiltUpArea > 0
              ? `${Number(request.site.totalBuiltUpArea).toLocaleString("en-IN")} sq.ft${request.site?.floors ? ` · ${request.site.floors} floor${request.site.floors === 1 ? "" : "s"}` : ""} · `
              : ""}
            {`wants to start: ${request.startWindow}`}
          </P>
          {request.package?.segment === "amc" ? (
            <Div className="rounded-lg bg-slate-50 px-3 py-2.5">
              {request.site?.propertyType ? (
                <P className="text-[12px] font-semibold text-slate-700">Property: {request.site.propertyType}</P>
              ) : null}
              <P className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Inspect for these services</P>
              <Div className="mt-1.5 flex flex-wrap gap-1">
                {(request.package?.services || []).map((name) => (
                  <Span key={name} className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 ring-1 ring-slate-200">{name}</Span>
                ))}
              </Div>
              <P className="mt-2 text-[11px] text-slate-500">
                Measure every room and area (length × width). The office prices your list from its rate card and quotes the customer.
              </P>
            </Div>
          ) : null}
          {request.notes ? <P className="text-gray-500">“{request.notes}”</P> : null}
          {mine && request.acceptanceFee > 0 ? (
            <P className={request.acceptanceFeeRefunded ? "text-emerald-700" : "text-gray-500"}>
              {request.acceptanceFeeRefunded
                ? `${fullMoney(request.acceptanceFee)} site visit fee refunded${request.cancelled ? " — booking cancelled." : " — the customer accepted the contract."}`
                : `${fullMoney(request.acceptanceFee)} site visit fee charged to your wallet.`}
            </P>
          ) : null}
        </Div>

        {mine && request.customer ? (
          <Div className="mt-3 rounded-lg bg-emerald-50 px-3 py-2.5">
            <P className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800">Customer</P>
            <P className="mt-0.5 text-[14px] font-semibold text-gray-900">{request.customer.name}</P>
            {exact?.address || exact?.landmark ? (
              <Div className="mt-1.5 text-[13px] leading-snug text-gray-700">
                {exact.address ? <P>{exact.address}</P> : null}
                {exact.landmark ? <P className="mt-0.5 font-medium">Landmark: {exact.landmark}</P> : null}
              </Div>
            ) : null}
            <Div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
              <A href={`tel:${request.customer.phone}`} className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-orange-600">
                <Phone className="h-3.5 w-3.5" />
                {request.customer.phone}
              </A>
              <A href={mapsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-orange-600">
                <Navigation className="h-3.5 w-3.5" />
                {Number.isFinite(exact?.lat) ? "Directions to the pin" : "Open in maps"}
              </A>
            </Div>
          </Div>
        ) : null}
      </Div>

      {!request.cancelled && (mine || request.canRespond) ? (() => {
        // Once the contractor is on site the route is no longer needed: a one-line summary
        // replaces it. The route is only built when asked for, then kept and hidden, not rebuilt.
        const onSite = stage === "arrived" || locked;
        const collapsed = onSite && !showRoute;
        return (
          <>
            {collapsed ? (
              <Div className="mt-4 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                <Div className="flex flex-1 items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-800" />
                  <Span className="text-[13px] font-semibold text-emerald-800">
                    Arrived{request.visit?.arrivedAt ? ` · ${dateTime(request.visit.arrivedAt)}` : ""}
                  </Span>
                </Div>
                <Button type="button" className="text-[12px] font-semibold text-emerald-700 underline"
                  onClick={() => { setRouteOpened(true); setShowRoute(true); }}>
                  Show route
                </Button>
              </Div>
            ) : null}
            {!onSite || routeOpened ? (
              <Div className={collapsed ? "hidden" : ""}>
                <RouteCard key={`${id}-${mine}`} requestId={id} visible={!collapsed} />
                {onSite ? (
                  <Button type="button" className="mt-2 self-start text-[12px] font-semibold text-gray-500 underline" onClick={() => setShowRoute(false)}>
                    Hide route
                  </Button>
                ) : null}
              </Div>
            ) : null}
          </>
        );
      })() : null}

      {/* Cancelled: nothing left to do. Not theirs yet: accept or pass */}
      {request.cancelled ? (
        <Div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4">
          <H2 className="text-[15px] font-bold text-red-800">Booking cancelled</H2>
          <P className="mt-1 text-[13px] text-red-700">Do not visit this site. There is nothing more to do here.</P>
        </Div>
      ) : !mine ? (
        <Div className="mt-4 rounded-xl border border-gray-200 p-4">
          {request.canRespond ? (
            <>
              <P className="text-[13px] text-gray-600">
                The customer has paid the visiting fee. The first contractor to accept gets the visit, and their name and
                number are shown once you do.
              </P>
              {request.acceptanceFee > 0 ? (
                <P className="mt-2 text-[13px] font-semibold text-amber-700">
                  Accepting charges {fullMoney(request.acceptanceFee)} from your wallet.
                </P>
              ) : null}
              <Div className="mt-3 flex gap-2">
                <Button
                  type="button"
                  onClick={accept}
                  disabled={Boolean(busy)}
                  className="flex-1 rounded-lg bg-orange-500 py-2.5 text-sm font-semibold text-white disabled:bg-gray-200 disabled:text-gray-400"
                >
                  {busy === "accept" ? "…" : "Take this visit"}
                </Button>
                <Button
                  type="button"
                  onClick={decline}
                  disabled={Boolean(busy)}
                  className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-600"
                >
                  Pass
                </Button>
              </Div>
            </>
          ) : (
            <P className="text-[13px] text-gray-500">
              {request.takenByOther ? "This visit was taken by another contractor." : "This request is no longer open to you."}
            </P>
          )}
        </Div>
      ) : (
        <>
          <Div className="mt-4 rounded-xl border border-gray-200 p-4">
            <Stepper stage={stage} />
          </Div>

          {/* Stage 1 — assigned */}
          {stage === "assigned" ? (
            <Div className="mt-4 rounded-xl border border-gray-200 p-4">
              <H2 className="text-[15px] font-bold text-gray-900">Ready to head out?</H2>
              <P className="mt-1 text-[13px] leading-relaxed text-gray-600">
                Tap start when you leave. The customer is notified that you are on the way, and gets a 6-digit OTP to give
                you when you reach the site.
              </P>
              <Button
                type="button"
                onClick={startJourney}
                disabled={Boolean(busy)}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-orange-500 py-3 text-[15px] font-semibold text-white disabled:bg-gray-200 disabled:text-gray-400"
              >
                <Navigation className="h-4 w-4" />
                {busy === "start" ? "Starting…" : "Start journey"}
              </Button>
            </Div>
          ) : null}

          {/* Stage 2 — on the way: confirm with the OTP */}
          {stage === "on_the_way" ? (
            <Div className="mt-4 rounded-xl border border-gray-200 p-4">
              <H2 className="flex items-center gap-2 text-[15px] font-bold text-gray-900">
                <KeyRound className="h-4 w-4 text-orange-500" /> Confirm you have reached the site
              </H2>
              <P className="mt-1 text-[13px] leading-relaxed text-gray-600">
                Ask the customer for the 6-digit OTP shown in their app, and enter it here to start the visit.
                {request.visit?.startedAt ? ` You set off at ${dateTime(request.visit.startedAt)}.` : ""}
              </P>
              <Input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="• • • • • •"
                className="mt-3 w-full rounded-xl border border-gray-300 py-3 text-center text-[22px] font-bold tracking-[0.5em] outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
              />
              {request.visit?.otpAttemptsLeft < 5 ? (
                <P className={`mt-1.5 text-center text-[12px] ${request.visit.otpAttemptsLeft ? "text-amber-600" : "text-red-600"}`}>
                  {request.visit.otpAttemptsLeft
                    ? `${request.visit.otpAttemptsLeft} attempt${request.visit.otpAttemptsLeft === 1 ? "" : "s"} left`
                    : "Locked — ask the customer to generate a new OTP in their app"}
                </P>
              ) : null}
              <Button
                type="button"
                onClick={confirmArrival}
                disabled={Boolean(busy) || otp.length !== 6 || request.visit?.otpAttemptsLeft === 0}
                className="mt-3 w-full rounded-xl bg-orange-500 py-3 text-[15px] font-semibold text-white disabled:bg-gray-200 disabled:text-gray-400"
              >
                {busy === "otp" ? "Checking…" : "Confirm visit"}
              </Button>
            </Div>
          ) : null}

          <Div ref={reportRef}>
          {/* Stage 3 (AMC) — at the site: room-wise measurements, priced later by the office */}
          {isAmc && (stage === "arrived" || locked) ? (
            <AmcQuoteForm requestId={id} locked={locked} report={request.visit?.report} onSent={load} />
          ) : null}

          {/* Stage 3 — at the site: the report */}
          {!isAmc && (stage === "arrived" || locked) ? (
            <Div className="mt-4 rounded-xl border border-gray-200 p-4">
              <H2 className="flex items-center gap-2 text-[15px] font-bold text-gray-900">
                <Ruler className="h-4 w-4 text-orange-500" /> Site visit report
              </H2>
              {locked ? (
                <Div className="mt-2 flex items-start gap-2 rounded-lg bg-emerald-50 px-3 py-2.5 text-[13px] text-emerald-800">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <Span>
                    Sent to the office{request.visit?.report?.submittedAt ? ` on ${dateTime(request.visit.report.submittedAt)}` : ""}.
                    They will review it and send the customer a contract.
                  </Span>
                </Div>
              ) : (
                <P className="mt-1 text-[13px] leading-relaxed text-gray-600">
                  Record what you measured and saw. The office prices the contract from this, so be exact. Save a draft as
                  you go; sending is final.
                </P>
              )}

              <Div className="mt-4 space-y-3.5">
                <Div className="grid grid-cols-2 gap-3">
                  <Field label={isAmc ? "Plot area (sq.ft, if known)" : "Plot area (sq.ft)"}>
                    <Input inputMode="decimal" className={inputClass} disabled={locked} value={form.plotAreaSqft}
                      onChange={(e) => setField("plotAreaSqft", e.target.value)} />
                  </Field>
                  <Field label="Built-up area (sq.ft)">
                    <Input inputMode="decimal" className={inputClass} disabled={locked} value={form.builtUpAreaSqft}
                      onChange={(e) => setField("builtUpAreaSqft", e.target.value)} />
                  </Field>
                </Div>
                <Field
                  label={isAmc ? "Floors in the property" : "Floors planned"}
                  hint={!request.visit?.report?.savedAt && form.builtUpAreaSqft === String(request.site?.totalBuiltUpArea || "")
                    ? "Filled in from the customer's booking. Correct it if the site is different." : undefined}
                >
                  <Chips
                    disabled={locked}
                    options={[...FLOOR_CHOICES.map((c) => ({ key: c.value, label: c.label, value: c.value })), { key: "other", label: "Other", value: "other" }]}
                    isOn={(o) => (o.value === "other" ? form.floorsPlanned !== "" && !FLOOR_CHOICES.some((c) => c.value === form.floorsPlanned) : form.floorsPlanned === o.value)}
                    onTap={(o) => setField("floorsPlanned", o.value === "other" ? "5" : o.value)}
                  />
                  {form.floorsPlanned !== "" && !FLOOR_CHOICES.some((c) => c.value === form.floorsPlanned) ? (
                    <Input inputMode="numeric" className={inputClass} disabled={locked} value={form.floorsPlanned}
                      onChange={(e) => setField("floorsPlanned", e.target.value)} />
                  ) : null}
                </Field>
                <Field label="Measurements" required hint={isAmc ? "Wall and floor areas that need work, pipe runs, anything you measured." : "Length × width of each area, boundaries, anything you measured."}>
                  <Textarea rows={3} className={inputClass} disabled={locked} value={form.measurements}
                    onChange={(e) => setField("measurements", e.target.value)} />
                </Field>
                <Field label={isAmc ? "Property condition" : "Site condition"} required hint={isAmc ? "For each covered service: pipes and taps, seepage or leakage, plaster cracks, paint condition…" : "Levelled or sloping, existing structure, soil, drainage…"}>
                  {!isAmc ? (
                    <Chips
                      disabled={locked}
                      options={(request.reportOptions?.siteConditions || []).map((c) => ({ key: c, label: c }))}
                      isOn={(o) => form.siteCondition.toLowerCase().includes(o.label.toLowerCase())}
                      onTap={(o) => setField("siteCondition", toggleChip(form.siteCondition, o.label))}
                    />
                  ) : null}
                  <Textarea rows={3} className={inputClass} disabled={locked} value={form.siteCondition}
                    onChange={(e) => setField("siteCondition", e.target.value)} />
                </Field>
                <Field label="Access to the site" required>
                  <Div className="flex gap-2">
                    {ACCESS_OPTIONS.map((o) => (
                      <Button
                        key={o.value}
                        type="button"
                        disabled={locked}
                        onClick={() => setField("access", o.value)}
                        className={`flex-1 rounded-lg border py-2 text-[13px] font-semibold transition-colors ${
                          form.access === o.value ? "border-orange-500 bg-orange-50 text-orange-700" : "border-gray-300 text-gray-600"
                        }`}
                      >
                        {o.label}
                      </Button>
                    ))}
                  </Div>
                </Field>
                <Div className="grid grid-cols-2 items-end gap-3">
                  <Field label="Water available?">
                    <YesNo value={form.waterAvailable} disabled={locked} onChange={(v) => setField("waterAvailable", v)} />
                  </Field>
                  <Field label="Electricity available?">
                    <YesNo value={form.electricityAvailable} disabled={locked} onChange={(v) => setField("electricityAvailable", v)} />
                  </Field>
                </Div>
                <Field label={isAmc ? "Repairs recommended" : "Recommended scope of work"}>
                  <Textarea rows={3} className={inputClass} disabled={locked} value={form.recommendedScope}
                    onChange={(e) => setField("recommendedScope", e.target.value)} />
                </Field>
                <Field label={isAmc ? "Days to complete the repairs" : "Estimated duration (days)"}>
                  <Chips
                    disabled={locked}
                    options={(request.reportOptions?.durations || []).map((d) => ({ key: String(d), label: durationLabel(d), value: String(d) }))}
                    isOn={(o) => form.estimatedDurationDays === o.value}
                    onTap={(o) => setField("estimatedDurationDays", o.value)}
                  />
                  <Input inputMode="numeric" className={inputClass} disabled={locked} value={form.estimatedDurationDays}
                    onChange={(e) => setField("estimatedDurationDays", e.target.value)} />
                </Field>
                {!isAmc ? (
                  <MaterialsByFloor
                    materials={form.materials}
                    onChange={(update) => {
                      formDirtyRef.current = true;
                      setForm((f) => ({ ...f, materials: update(f.materials) }));
                    }}
                    floorsPlanned={form.floorsPlanned}
                    options={materialOptions}
                    locked={locked}
                    showQtyErrors={showQtyErrors}
                  />
                ) : null}
                <Field label="Other observations">
                  <Textarea rows={2} className={inputClass} disabled={locked} value={form.observations}
                    onChange={(e) => setField("observations", e.target.value)} />
                </Field>
                <Field label="Note for the office" hint="Anything the customer said that affects the price or plan. The customer does not see this.">
                  <Textarea rows={2} className={inputClass} disabled={locked} value={form.notesForOffice}
                    onChange={(e) => setField("notesForOffice", e.target.value)} />
                </Field>
                <PhotoPicker
                  label="Site photos *"
                  hint={isAmc ? "Photos of each problem area, such as damp walls, leaking joints and cracked plaster." : "Photos of the plot from each side and anything unusual."}
                  folder="construction/site-visits"
                  values={form.photos}
                  disabled={locked}
                  onChange={(photos) => setField("photos", photos)}
                />
              </Div>

            </Div>
          ) : null}
          </Div>

          {/* After the report: where the contract stands */}
          {locked ? (
            <Div className="mt-4 rounded-xl border border-gray-200 p-4">
              <H2 className="flex items-center gap-2 text-[15px] font-bold text-gray-900">
                <Clock className="h-4 w-4 text-orange-500" /> Contract
              </H2>
              {request.contract ? (
                <>
                  <P className="mt-1.5 text-[13px] text-gray-600">
                    {request.contract.number} · {fullMoney(request.contract.price)} —{" "}
                    <Span className="font-semibold text-gray-900">
                      {{ pending_contractor: "waiting for your confirmation", sent: "waiting for the customer", accepted: "accepted by the customer", rejected: "declined by the customer", cancelled: "cancelled by the office" }[request.contract.status]}
                    </Span>
                  </P>

                  {request.contract.status === "pending_contractor" && request.contract.contractorConfirmation?.status === "pending" ? (
                    <Div className="mt-3 rounded-lg bg-amber-50 p-3">
                      <P className="text-[13px] font-semibold text-amber-900">Can you do the work at this price?</P>
                      <P className="mt-1 text-[12px] leading-relaxed text-amber-800">
                        The customer sees this quotation only after you confirm. Your site visit fee is refunded once they accept.
                      </P>
                      <QuoteChanges changes={request.contract.changes} className="mt-2.5 bg-white" />
                      <Div className="mt-2.5 space-y-2">
                        {request.contract.durationDays ? <P className="text-[12px] text-gray-700"><Span className="font-semibold">Duration: </Span>{request.contract.durationDays} days</P> : null}
                        {request.contract.advanceAmount > 0 ? <P className="text-[12px] text-gray-700"><Span className="font-semibold">Advance: </Span>{fullMoney(request.contract.advanceAmount)}</P> : null}
                        {request.contract.scope ? (
                          <Div>
                            <P className="text-[12px] font-semibold text-gray-700">Scope</P>
                            <P className="text-[12px] text-gray-700">{request.contract.scope}</P>
                          </Div>
                        ) : null}
                        <QuoteScope inclusions={request.contract.inclusions} exclusions={request.contract.exclusions} />
                        {request.contract.lineItems?.length ? (
                          <Div>
                            <P className="text-[12px] font-semibold text-gray-700">Items</P>
                            {request.contract.lineItems.map((line, index) => (
                              <Div key={index} className="flex justify-between gap-3">
                                <P className="flex-1 text-[12px] text-gray-700">{line.description} · {line.quantity} {line.unit}</P>
                                <Span className="shrink-0 text-[12px] tabular-nums text-gray-700">{fullMoney(line.amount)}</Span>
                              </Div>
                            ))}
                          </Div>
                        ) : null}
                        {request.contract.stages?.length ? (
                          <Div>
                            <P className="text-[12px] font-semibold text-gray-700">Payment stages</P>
                            {request.contract.stages.map((st, index) => (
                              <Div key={index} className="flex justify-between gap-3">
                                <P className="flex-1 text-[12px] text-gray-700">{st.name} ({st.percentage}%)</P>
                                <Span className="shrink-0 text-[12px] tabular-nums text-gray-700">{fullMoney(st.amount)}</Span>
                              </Div>
                            ))}
                          </Div>
                        ) : null}
                        {request.contract.terms ? (
                          <Div>
                            <P className="text-[12px] font-semibold text-gray-700">Terms</P>
                            <P className="text-[12px] text-gray-700">{request.contract.terms}</P>
                          </Div>
                        ) : null}
                      </Div>
                      <Div className="mt-2.5 flex gap-2">
                        <Button
                          type="button"
                          onClick={confirmTheContract}
                          disabled={Boolean(busy)}
                          className="flex-1 rounded-lg bg-emerald-600 py-2.5 text-[13px] font-semibold text-white disabled:opacity-50"
                        >
                          {busy === "contract-confirm" ? "…" : "Confirm"}
                        </Button>
                        <Button
                          type="button"
                          onClick={declineTheContract}
                          disabled={Boolean(busy)}
                          className="rounded-lg border border-amber-300 px-4 py-2.5 text-[13px] font-semibold text-amber-800"
                        >
                          Send back
                        </Button>
                      </Div>
                    </Div>
                  ) : null}

                  {request.contract.status === "accepted" && request.contract.contractorConfirmation?.status === "pending" ? (
                    <Div className="mt-3 rounded-lg bg-emerald-50 p-3">
                      <P className="text-[13px] font-semibold text-emerald-900">
                        The customer accepted — confirm to start work
                      </P>
                      <P className="mt-1 text-[12px] leading-relaxed text-emerald-800">
                        Your site visit fee is refunded the moment you confirm.
                      </P>
                      <Div className="mt-2.5 flex gap-2">
                        <Button
                          type="button"
                          onClick={confirmTheContract}
                          disabled={Boolean(busy)}
                          className="flex-1 rounded-lg bg-emerald-600 py-2.5 text-[13px] font-semibold text-white disabled:opacity-50"
                        >
                          {busy === "contract-confirm" ? "…" : "Confirm"}
                        </Button>
                        <Button
                          type="button"
                          onClick={declineTheContract}
                          disabled={Boolean(busy)}
                          className="rounded-lg border border-emerald-300 px-4 py-2.5 text-[13px] font-semibold text-emerald-800"
                        >
                          Can't take it
                        </Button>
                      </Div>
                    </Div>
                  ) : null}

                  {request.contract.contractorConfirmation?.status === "accepted" ? (
                    <P className="mt-2 text-[12px] font-semibold text-emerald-700">
                      Confirmed{request.acceptanceFeeRefunded ? " — your site visit fee was refunded." : "."}
                    </P>
                  ) : null}

                  {request.contract.contractorConfirmation?.status === "declined" ? (
                    <P className="mt-2 text-[12px] text-gray-500">
                      {request.contract.status === "pending_contractor" ? "You sent this back to the office" : "You told the customer you can't take this on"}
                      {request.contract.contractorConfirmation?.declineNote ? `: ${request.contract.contractorConfirmation.declineNote}` : "."}
                    </P>
                  ) : null}
                </>
              ) : (
                <P className="mt-1.5 text-[13px] text-gray-600">
                  The office is reviewing your report. You will be notified when they send the customer a contract.
                </P>
              )}
            </Div>
          ) : null}
        </>
      )}

      {leavePrompt ? (
        <Div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Save your report">
          <Button type="button" aria-label="Keep editing" className="absolute inset-0 bg-black/40" onClick={() => setLeavePrompt(false)} />
          <Div className="absolute inset-x-4 bottom-4 mx-auto max-w-sm rounded-2xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <H2 className="text-[16px] font-bold text-gray-900">Save your report before leaving?</H2>
            <P className="mt-1 text-[13px] text-gray-500">You have changes that are not saved yet. A draft keeps everything you entered.</P>
            <Div className="mt-4 space-y-2">
              <Button type="button" disabled={Boolean(busy)} onClick={saveAndLeave}
                className="w-full rounded-xl bg-orange-500 py-3 text-[14px] font-semibold text-white disabled:opacity-60">
                {busy === "draft" ? "Saving…" : "Save draft and leave"}
              </Button>
              <Button type="button" disabled={Boolean(busy)}
                onClick={() => { formDirtyRef.current = false; setLeavePrompt(false); navigate("/contractor/package-requests"); }}
                className="w-full rounded-xl border border-gray-300 py-3 text-[14px] font-semibold text-red-600">
                Leave without saving
              </Button>
              <Button type="button" onClick={() => setLeavePrompt(false)}
                className="w-full py-2 text-[13px] font-semibold text-gray-500">
                Keep editing
              </Button>
            </Div>
          </Div>
        </Div>
      ) : null}
    </ContractorShell>
  );
}
