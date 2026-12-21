// @native
import { env } from "@/dom/env";
import { Audio, Event, document, promptAsync, window } from "@/dom/browser";
import { A, Button, Div, H1, H3, H4, H5, Label, Main, P, Span } from "@/dom/elements";
import { Input, Textarea } from "@/dom/forms";
import { Frame } from "@/dom/frame";
import { Img } from "@/dom/media";
import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { getBookedDuration } from "@/modules/homeService/utils/bookedDuration";
import api from "@/modules/homeService/services/api";
import { useNavigate, useParams } from "@/modules/homeService/lib/router";
import html2pdf from "@/dom/html2pdf";
import { FiMapPin, FiClock, FiUser, FiPhone, FiMail, FiCalendar, FiNavigation, FiArrowRight, FiEdit, FiCheckCircle, FiCreditCard, FiX, FiCheck, FiTool, FiXCircle, FiAward, FiPackage, FiAlertCircle, FiPlus, FiTrash2, FiFileText, FiChevronUp, FiChevronDown } from "@/dom/react-icons";
import { motion, AnimatePresence } from "@/dom/motion";
import { vendorTheme as themeColors } from "@/modules/homeService/theme";
import { getCleanSupportPhone } from "@/modules/homeService/utils/phoneUtils";
import { formatTimeWithAmPm } from "@/modules/homeService/utils/timeSlotUtils";
import Header from "@/modules/homeService/modules/vendor/components/layout/Header";
import BottomNav from "@/modules/homeService/modules/vendor/components/layout/BottomNav";
import { FaRupeeSign } from "@/dom/react-icons";
import {
  getBookingById as vendorGetBookingById,
  updateBookingStatus as vendorUpdateBookingStatus,
  assignWorker as vendorAssignWorkerApi,
  startSelfJob as vendorStartSelfJob,
  vendorReached as vendorVendorReached,
  verifySelfVisit as vendorVerifySelfVisit,
  startMinuteTimer as vendorStartMinuteTimer,
  endMinuteTimer as vendorEndMinuteTimer,
  completeSelfJob as vendorCompleteSelfJob,
  requestCancel as vendorRequestCancel,
  cancelAccepted as vendorCancelAccepted,
  acceptReschedule as vendorAcceptReschedule,
  rejectReschedule as vendorRejectReschedule,
  approveWork as vendorApproveWork,
  rejectWork as vendorRejectWork,
  collectAddonCash as vendorCollectAddonCash
} from "@/modules/homeService/modules/vendor/services/bookingService";
import vendorBillService from "@/modules/homeService/services/vendorBillService";
import VisitSchedulePanel from "@/modules/homeService/components/common/VisitSchedulePanel";
import { CashCollectionModal, ConfirmDialog, WorkerPaymentModal, OtpVerificationModal, ReachedPhotoModal } from "@/modules/homeService/modules/vendor/components/common";
import VisitVerificationModal from "@/modules/homeService/modules/vendor/components/common/VisitVerificationModal";
import MinuteTimerCard from "@/modules/homeService/modules/vendor/components/common/MinuteTimerCard";
// Import shared WorkCompletionModal from worker directory or move to shared
import WorkCompletionModal from "@/modules/homeService/modules/vendor/components/common/WorkCompletionModal";
// import BillingModal from '../../components/bookings/BillingModal'; // Consumed by page now
import vendorWalletService from "@/modules/homeService/services/vendorWalletService";
import { vendorCatalogService, publicCatalogService } from "@/modules/homeService/services/catalogService";
import { toast } from "@/dom/toast";
import ConsultantProductRecommendation from "@/modules/homeService/modules/vendor/components/bookings/ConsultantProductRecommendation";
import { useAppNotifications } from "@/modules/homeService/hooks/useAppNotifications";
import { useLocationTracking } from "@/modules/homeService/hooks/useLocationTracking";
import { configService } from "@/modules/homeService/services/configService";
import { getWorkers } from "@/modules/homeService/modules/vendor/services/workerService";

import { currentInnerPath as __hsCurrentPath, goTo as __hsGoTo } from "@/modules/homeService/lib/router";

import { hsLocal, hsSession } from "@/modules/homeService/lib/storage";

const getStateCode = (stateName) => {
  if (!stateName) return '00';
  const codes = {
    'chhattisgarh': '22',
    'madhya pradesh': '23',
    'haryana': '06',
    'delhi': '07',
    'maharashtra': '27',
    'uttar pradesh': '09',
    'karnataka': '29',
    'tamil nadu': '33',
    'west bengal': '19',
    'gujarat': '24',
    'rajasthan': '08'
  };
  return codes[stateName.toLowerCase().trim()] || '00';
};

const numberToWords = (num) => {
  if (num === null || num === undefined || isNaN(num)) return '';
  const ones = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

  const convertLessThanOneThousand = (n) => {
    if (n === 0) return '';
    let temp = '';
    if (n >= 100) {
      temp += ones[Math.floor(n / 100)] + ' hundred ';
      n %= 100;
    }
    if (n >= 20) {
      temp += tens[Math.floor(n / 10)] + ' ';
      n %= 10;
    }
    if (n > 0) {
      temp += ones[n] + ' ';
    }
    return temp.trim();
  };

  const convert = (n) => {
    if (n === 0) return 'zero';
    let words = '';
    if (Math.floor(n / 10000000) > 0) {
      words += convertLessThanOneThousand(Math.floor(n / 10000000)) + ' crore ';
      n %= 10000000;
    }
    if (Math.floor(n / 100000) > 0) {
      words += convertLessThanOneThousand(Math.floor(n / 100000)) + ' lakh ';
      n %= 100000;
    }
    if (Math.floor(n / 1000) > 0) {
      words += convertLessThanOneThousand(Math.floor(n / 1000)) + ' thousand ';
      n %= 1000;
    }
    words += convertLessThanOneThousand(n);
    return words.trim();
  };

  const rounded = parseFloat(num).toFixed(2);
  const parts = rounded.split('.');
  const integerPart = parseInt(parts[0]) || 0;
  const decimalPart = parseInt(parts[1]) || 0;

  let result = convert(integerPart);
  if (decimalPart > 0) {
    result += ' point ' + convert(decimalPart);
  }
  return result + ' only';
};

// The web points these at a developer machine (localhost:5000).
const PHOTO_HOST = (env.VITE_API_BASE_URL || "").replace(/\/api(\/v\d+)?\/?$/, "");

export default function BookingDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const isWorker = (hsLocal.getItem('role') === 'worker' || __hsCurrentPath().startsWith('/worker'));

  const getBookingById = vendorGetBookingById;
  const updateBookingStatus = vendorUpdateBookingStatus;
  const assignWorkerApi = vendorAssignWorkerApi;
  const startSelfJob = vendorStartSelfJob;
  const vendorReached = vendorVendorReached;
  const verifySelfVisit = vendorVerifySelfVisit;
  const completeSelfJob = vendorCompleteSelfJob;
  const requestCancel = vendorRequestCancel;
  const cancelAccepted = vendorCancelAccepted;
  const acceptReschedule = vendorAcceptReschedule;
  const rejectReschedule = vendorRejectReschedule;
  const approveWork = vendorApproveWork;
  const rejectWork = vendorRejectWork;
  const collectAddonCash = vendorCollectAddonCash;
  const billService = vendorBillService;
  const bookingCacheKey = `vendor_booking_${id}`;
  const cashService = vendorWalletService;
  // loadBooking() gets triggered from many places (socket events, the app-wide 'vendorJobsUpdated'
  // event, every action's own follow-up refresh) and the backend can take several seconds to
  // respond under load. Without this, an older call that started before an action (e.g. marking
  // work done) but is still slow to resolve could land AFTER the newer one and overwrite the
  // just-updated state with stale data — the booking visibly reverting to an earlier stage.
  const loadBookingSeqRef = useRef(0);

  const isSelfJobBooking = (b = booking) => {
    if (!b) return false;
    const vendorSelf = b.isSelfJob === true || (b.assignedAt && !b.workerId);
    
    return b.assignedTo?.name === 'You (Self)' || isWorker;
  };
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [isPayWorkerModalOpen, setIsPayWorkerModalOpen] = useState(false);
  const [paySubmitting, setPaySubmitting] = useState(false);
  const [isVisitModalOpen, setIsVisitModalOpen] = useState(false);
  const [isWorkDoneModalOpen, setIsWorkDoneModalOpen] = useState(false);
  const [isOtpModalOpen, setIsOtpModalOpen] = useState(false);
  const [otpAction, setOtpAction] = useState('cash');
  const [isCashModalOpen, setIsCashModalOpen] = useState(false);
  const [isReachedModalOpen, setIsReachedModalOpen] = useState(false);
  const [reachedLoading, setReachedLoading] = useState(false);
  // Defense-in-depth alongside the backend fix (assignVendor/acceptBooking now pre-set
  // isSelfJob for a zero-worker vendor) — for any booking that predates that fix, or any other
  // path that leaves isSelfJob unset, this keeps the "Assign Worker" choice from ever being
  // offered to a vendor who has literally nobody to assign it to. See GlobalBookingAlert.jsx's
  // own hasActiveWorkers for the same pattern on the pre-accept popup.
  // null = still loading (button hidden), false = no workers, true = has workers
  const [hasWorkers, setHasWorkers] = useState(null);

  // Accordion Expand/Collapse states
  const [isOrderSummaryExpanded, setIsOrderSummaryExpanded] = useState(false);
  const [isCustomerInfoExpanded, setIsCustomerInfoExpanded] = useState(false);
  const [isLocationExpanded, setIsLocationExpanded] = useState(false);
  const [isPreferredTimeExpanded, setIsPreferredTimeExpanded] = useState(false);
  const [isPaymentSummaryExpanded, setIsPaymentSummaryExpanded] = useState(false);
  const [isTimelineExpanded, setIsTimelineExpanded] = useState(false);
  const [openDropdown, setOpenDropdown] = useState(null);
  const toggleDropdown = (key) => setOpenDropdown(prev => prev === key ? null : key);

  // Auto-open active stage accordion based on current booking status
  useEffect(() => {
    if (!booking?.status) return;
    const status = booking.status.toLowerCase();
    if (['requested', 'searching', 'bidding'].includes(status)) {
      setOpenDropdown('customer');
    } else if (['accepted', 'confirmed'].includes(status)) {
      setOpenDropdown('order');
    } else if (status === 'assigned') {
      setOpenDropdown('worker');
    } else if (['journey_started', 'visited', 'in_progress'].includes(status)) {
      setOpenDropdown('location');
    } else if (status === 'work_done') {
      setOpenDropdown('work_notes');
    } else if (['completed', 'payment_collected'].includes(status)) {
      setOpenDropdown('payment');
    }
  }, [booking?.status]);

  const [isAddonModalOpen, setIsAddonModalOpen] = useState(false);
  const [addonSearch, setAddonSearch] = useState('');
  const [addonCatalog, setAddonCatalog] = useState([]);
  const [selectedAddons, setSelectedAddons] = useState([]);
  const [existingBill, setExistingBill] = useState(null);
  const [addonLoading, setAddonLoading] = useState(false);
  const [activeAddonTab, setActiveAddonTab] = useState('services'); // 'services' or 'addons'
  const [categoryServices, setCategoryServices] = useState([]);

  const [companyDetails, setCompanyDetails] = useState({
    companyName: 'Doormeeets',
    companyGSTIN: '',
    companyPAN: '',
    companyAddress: '',
    companyCity: '',
    companyState: '',
    companyPincode: '',
    companyPhone: '',
    companyEmail: '',
    companyCIN: '',
    companyWebsite: '',
    vendorCgstPercentage: 2.5,
    vendorSgstPercentage: 2.5,
    sacCode: '998599'
  });

  const [supportPhone, setSupportPhone] = useState('');

  // Fetch public support phone from admin settings
  useEffect(() => {
    configService.getSettings().then(res => {
      if (res?.settings?.supportPhone) setSupportPhone(res.settings.supportPhone);
    }).catch(() => { });
  }, []);

  // See hasWorkers' own comment above.
  // Re-runs whenever `booking` changes so the category filter uses the correct categoryId
  // once the booking has finished loading (booking starts as null).
  useEffect(() => {
    if (isWorker) return;
    // Don't run until the booking is loaded — we need its categoryId / serviceCategory
    // to filter workers by category. Running with a null booking would treat all workers
    // as unmatched and incorrectly hide the button even for vendors who have workers.
    if (!booking) return;
    let cancelled = false;
    getWorkers().then(res => {
      if (cancelled) return;
      const list = res?.workers || res?.data || (Array.isArray(res) ? res : []);
      if (!Array.isArray(list) || list.length === 0) {
        setHasWorkers(false);
        return;
      }

      // Filter workers to only those whose serviceCategories match the booking's category.
      // This prevents "Assign Worker" from appearing when no eligible worker exists.
      const bookingCatId = booking?.categoryId?._id || booking?.categoryId;
      const bookingCatName = (booking?.serviceCategory || '').toLowerCase().trim();

      const matched = list.filter(w => {
        const cats = w.serviceCategories || [];
        // If the worker has no categories recorded, exclude them — they can't be matched.
        if (cats.length === 0) return false;
        // Primary: ObjectId match (most reliable)
        if (bookingCatId) {
          return cats.some(c => String(c._id || c) === String(bookingCatId));
        }
        // Fallback: name match (for older bookings without categoryId populated)
        if (bookingCatName) {
          return cats.some(c => (c.title || '').toLowerCase().trim() === bookingCatName);
        }
        // No category info on booking at all — show all workers to avoid hiding a real option.
        return true;
      });

      setHasWorkers(matched.length > 0);
    }).catch(() => {
      // Request failed — default to false (hide Assign Worker) since we cannot confirm
      // category-matched workers exist. The vendor can refresh if they believe workers are present.
      if (!cancelled) setHasWorkers(false);
    });
    return () => { cancelled = true; };
  }, [isWorker, booking]);

  useEffect(() => {
    if (isAddonModalOpen) {
      const loadAddonData = async () => {
        try {
          setAddonLoading(true);
          const [servicesRes, partsRes, billRes, catServicesRes] = await Promise.all([
            billService.getServiceCatalog().catch(() => ({ success: false })),
            billService.getPartsCatalog().catch(() => ({ success: false })),
            billService.getBill(id).catch(() => ({ success: false })),
            booking?.categoryId
              ? (publicCatalogService.getServices({
                    categoryId: booking.categoryId?._id || booking.categoryId,
                    zoneId: booking.zoneId?._id || booking.zoneId
                  })
                ).catch(() => ({ success: false }))
              : Promise.resolve({ success: true, services: [] })
          ]);

          // VendorServiceCatalog/VendorPartsCatalog both default customerPrice to 0 (not
          // undefined) for any entry that never had it explicitly set — `!== undefined` is
          // therefore ALWAYS true, so this always preferred customerPrice even when it was a
          // never-set 0, silently showing ₹0 instead of falling back to the real `price`. Every
          // add-on created via the admin's own form happens to mirror `price` into
          // `customerPrice` (see VendorServicesPage.jsx), which is what kept this from showing
          // up with today's catalog — but nothing enforces that on every path an entry could be
          // created through, so this is fixed to only trust customerPrice when it's a real,
          // positive value, and fall back to `price` (never to vendorPayoutBase — that's the
          // vendor's own cut of this, never the customer-facing amount) otherwise.
          const services = (servicesRes?.services || []).map(s => ({
            ...s,
            price: s.customerPrice > 0 ? s.customerPrice : s.price,
            isPart: false
          }));
          const parts = (partsRes?.parts || []).map(p => ({
            ...p,
            price: p.customerPrice > 0 ? p.customerPrice : p.price,
            isPart: true
          }));
          setAddonCatalog([...services, ...parts]);

          if (catServicesRes && catServicesRes.success && (catServicesRes.services || catServicesRes.data)) {
            let mappedCatServices = [];
            (catServicesRes.services || catServicesRes.data || []).forEach(s => {
              if (s.packages && s.packages.length > 0) {
                s.packages.forEach(pkg => {
                  mappedCatServices.push({
                    _id: s.id + '_' + String(pkg.title || pkg.name || 'pkg').replace(/\s+/g, '-'),
                    name: pkg.title || pkg.name || s.title,
                    image: pkg.imageUrl || pkg.icon || pkg.image || s.icon || s.image || s.iconUrl || '',
                    price: Number(pkg.price || pkg.originalPrice || s.basePrice || s.price || 0),
                    isPart: false,
                    isCategoryService: true,
                    // This tile's own `_id` above is synthetic (not a real Mongo id) and gets
                    // stripped before the save request reaches the server — realServiceId +
                    // packageTitle survive that strip and are what actually let the backend match
                    // this package's own configured vendorPayout instead of falling back to a
                    // flat default (see vendorBillController.js's add-on resolution).
                    realServiceId: s.id,
                    packageTitle: pkg.title || pkg.name || ''
                  });
                });
              } else if (s.variants && s.variants.length > 0) {
                // Has variants — Service.variants[] items carry their name on `.title`, not
                // `.name`. Reading the wrong field meant every variant here rendered as
                // "<parent service title> - undefined", which is what BUG-041 saw as the parent
                // category name repeating once per variant instead of each variant's own name.
                // Similarly, `v.extraPrice || ...` treated a genuine 0 extraPrice (very common —
                // most variants here are priced the same as the base service, not an add-on
                // markup) as "missing", silently falling through to the parent's basePrice for
                // every variant and making them look identically priced too.
                s.variants.forEach(v => {
                  const variantTitle = v.title || v.name || v.label || '';
                  const variantPrice = Number(v.extraPrice ?? v.price ?? v.customerPrice ?? 0);
                  const basePrice = Number(s.basePrice || s.price || 0);
                  mappedCatServices.push({
                    _id: String(s.id) + '_' + String(v._id || v.id || variantTitle || 'variant'),
                    name: variantTitle ? `${s.title} - ${variantTitle}` : (s.title || s.name),
                    image: v.imageUrl || v.iconUrl || v.image || s.icon || s.image || s.iconUrl || '',
                    price: variantPrice > 0 ? variantPrice : basePrice,
                    isPart: false,
                    isCategoryService: true,
                    // Same reasoning as the package branch above — this tile's synthetic `_id`
                    // gets stripped before saving, realServiceId + variantId are what survive.
                    realServiceId: s.id,
                    variantId: v._id || v.id || null
                  });
                });
              } else {
                mappedCatServices.push({
                  _id: s.id,
                  name: s.title || s.name,
                  image: s.icon || s.image || s.iconUrl || '',
                  price: Number(s.basePrice || s.price || 0),
                  isPart: false,
                  isCategoryService: true,
                  realServiceId: s.id
                });
              }
            });
            const seenIds = new Set();
            mappedCatServices = mappedCatServices.filter(item => {
              const key = String(item._id);
              if (seenIds.has(key)) return false;
              seenIds.add(key);
              return true;
            });
            setCategoryServices(mappedCatServices);
          }

          if (billRes && billRes.success && billRes.bill) {
            setExistingBill(billRes.bill);
            const savedAddons = (billRes.bill.services || [])
              .filter(s => !s.isOriginal)
              .map(s => ({
                catalogId: s.catalogId?._id || s.catalogId,
                name: s.name,
                price: s.price,
                quantity: s.quantity || 1,
                note: s.note || '',
                isPart: false
              }));
            const savedParts = (billRes.bill.parts || [])
              .map(p => ({
                catalogId: p.catalogId?._id || p.catalogId,
                name: p.name,
                price: p.price,
                quantity: p.quantity || 1,
                note: p.note || '',
                isPart: true
              }));
            setSelectedAddons([...savedAddons, ...savedParts]);
          } else {
            setExistingBill(null);
            setSelectedAddons([]);
          }
        } catch (err) {
          console.error("Failed to load addons data:", err);
          toast.error("Failed to load catalog services");
        } finally {
          setAddonLoading(false);
        }
      };
      loadAddonData();
    }
  }, [isAddonModalOpen, id, booking]);

  const handleSaveAddons = async () => {
    
    try {
      setAddonLoading(true);
      const services = selectedAddons.filter(a => !a.isPart).map(s => {
        const isValidId = /^[0-9a-fA-F]{24}$/.test(s.catalogId);
        if (!isValidId) {
          const { catalogId, ...rest } = s;
          return rest;
        }
        return s;
      });
      const parts = selectedAddons.filter(a => a.isPart);

      const res = await billService.createOrUpdateBill(id, {
        services: services,
        parts: [...(existingBill?.parts || []).filter(p => !p.catalogId), ...parts],
        customItems: existingBill?.customItems || [],
        transportCharges: existingBill?.transportCharges || 0
      });

      if (res.success) {
        const payment = res.payment;
        if (payment?.addonPaymentPending) {
          toast.success(`Services saved. Customer must pay ₹${payment.pendingAddonAmount?.toFixed(2)} for added services.`);
        } else if (payment && !['success', 'paid', 'completed', 'collected_by_vendor'].includes((payment.paymentStatus || '').toLowerCase())) {
          toast.success(`Services saved. Updated amount to pay: ₹${Number(payment.userPayableAmount || payment.finalAmount || 0).toFixed(2)}`);
        } else {
          toast.success('Add-on services saved successfully!');
        }
        setIsAddonModalOpen(false);
        loadBooking(); // Reload details to show updated totals
      } else {
        toast.error(res.message || "Failed to save add-ons");
      }
    } catch (err) {
      console.error("Failed to save addons:", err);
      toast.error("Failed to save add-on services");
    } finally {
      setAddonLoading(false);
    }
  };

  const handleRemoveService = async (serviceToRemove) => {
    try {
      toast.loading("Removing service...");
      const updatedServices = services.filter(s => s._id !== serviceToRemove._id && s.name !== serviceToRemove.name);

      const res = await billService.createOrUpdateBill(id, {
        services: updatedServices,
        parts: existingBill?.parts || [],
        customItems: existingBill?.customItems || [],
        transportCharges: existingBill?.transportCharges || 0
      });

      toast.dismiss();
      if (res.success) {
        toast.success("Service removed successfully!");
        loadBooking();
      } else {
        toast.error(res.message || "Failed to remove service");
      }
    } catch (err) {
      toast.dismiss();
      console.error("Failed to remove service:", err);
      toast.error("Failed to remove service");
    }
  };

  // Matches a catalog item (`_id`, real Mongo id or a composite one — see below) against a
  // selectedAddons entry (`catalogId`). catalogId alone isn't reliable: "Service" tiles in this
  // modal (item.isCategoryService) come from the category's own service list, not
  // VendorServiceCatalog, and carry a synthetic composite _id (e.g.
  // "<serviceId>_<package-or-variant-title>", built in loadAddonData) that isn't a real Mongo
  // ObjectId. handleSaveAddons strips catalogId for exactly these before sending to the server
  // (the backend does `VendorServiceCatalog.findById(item.catalogId)`, which throws on a
  // non-ObjectId string), so a saved bill's service line for one of these has no catalogId at
  // all on reload — only `name` survives the round trip. Prefer the id match when both sides
  // actually have one; fall back to name whenever either side doesn't. This is what made a
  // previously-added "Service" item still show as a bare "Add" button (never "Added", and its
  // trash icon never actually removed it) the next time this modal was reopened after a save.
  const isSameAddon = (saved, item) => {
    if (saved.catalogId && item._id) return saved.catalogId === item._id;
    return saved.name === item.name;
  };

  const handleToggleAddon = (item) => {
    setSelectedAddons(prev => {
      const exists = prev.find(a => isSameAddon(a, item));
      if (exists) {
        return prev.filter(a => !isSameAddon(a, item));
      }
      return [...prev, {
        catalogId: item._id,
        name: item.name,
        price: item.price,
        quantity: 1,
        note: '',
        isPart: !!item.isPart,
        // Previously dropped here entirely — the server's own isCategoryService branch (the one
        // that actually resolves this item's configured vendorPayoutBase) was unreachable without
        // it, silently paying every "Services" tab add-on off the flat default instead. See
        // vendorBillController.js's add-on resolution and the comment on isSameAddon above.
        isCategoryService: !!item.isCategoryService,
        realServiceId: item.realServiceId || null,
        variantId: item.variantId || null,
        packageTitle: item.packageTitle || null
      }];
    });
  };

  const handleUpdateAddonQty = (item, delta) => {
    setSelectedAddons(prev => prev.map(a => {
      if (isSameAddon(a, item)) {
        return { ...a, quantity: Math.max(1, a.quantity + delta) };
      }
      return a;
    }));
  };

  const handleUpdateAddonNote = (item, noteText) => {
    setSelectedAddons(prev => prev.map(a => {
      if (isSameAddon(a, item)) {
        return { ...a, note: noteText };
      }
      return a;
    }));
  };

  const getFilteredList = () => {
    const search = (addonSearch || '').toLowerCase();
    if (activeAddonTab === 'services') {
      return categoryServices.filter(s => (s.name || '').toLowerCase().includes(search));
    }

    const bookingCatId = String(booking?.categoryId?._id || booking?.categoryId || '');
    const bookingCatName = String(booking?.serviceCategory || booking?.categoryId?.title || '').toLowerCase();

    return addonCatalog.filter(s => {
      const catalogCatId = String(s.categoryId?._id || s.categoryId || '');
      const catalogCatName = String(s.categoryId?.title || s.category || '').toLowerCase();
      const catIdMatch = bookingCatId && catalogCatId && catalogCatId === bookingCatId;
      const catNameMatch = bookingCatName && catalogCatName && catalogCatName === bookingCatName;
      const isCategoryMatch = !bookingCatId && !bookingCatName ? true : (catIdMatch || catNameMatch);
      const isSearchMatch = (s.name || '').toLowerCase().includes(search);
      return isCategoryMatch && isSearchMatch;
    });
  };
  const filteredListToRender = getFilteredList();

  const [actionLoading, setActionLoading] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => { },
    type: 'warning'
  });

  const [canCancel, setCanCancel] = useState(false);
  const [cancelCountdown, setCancelCountdown] = useState(null);

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const response = await api.get('/public/config');
        if (response.data?.success && response.data?.settings) {
          setCompanyDetails({
            companyName: response.data.settings.companyName || 'Doormeeets',
            companyGSTIN: response.data.settings.companyGSTIN || '',
            companyPAN: response.data.settings.companyPAN || '',
            companyAddress: response.data.settings.companyAddress || '',
            companyCity: response.data.settings.companyCity || '',
            companyState: response.data.settings.companyState || '',
            companyPincode: response.data.settings.companyPincode || '',
            companyPhone: response.data.settings.companyPhone || '',
            companyEmail: response.data.settings.companyEmail || '',
            companyCIN: response.data.settings.companyCIN || '',
            companyWebsite: response.data.settings.companyWebsite || '',
            vendorCgstPercentage: response.data.settings.vendorCgstPercentage || 2.5,
            vendorSgstPercentage: response.data.settings.vendorSgstPercentage || 2.5,
            sacCode: response.data.settings.sacCode || '998599'
          });
        }
      } catch (error) {
        console.error('Failed to fetch public settings for vendor:', error);
      }
    };
    fetchSettings();
  }, []);

  const handleDownloadInvoice = async () => {
    if (!booking) return;

    // Use grandTotal from existingBill if available, else booking.finalAmount / booking.totalAmount
    const grandTotalVal = existingBill?.grandTotal || booking.finalAmount || booking.totalAmount || 0;

    const cgstRate = companyDetails.vendorCgstPercentage || 2.5;
    const sgstRate = companyDetails.vendorSgstPercentage || 2.5;
    const totalGstRate = cgstRate + sgstRate;

    const taxableValue = parseFloat((grandTotalVal / (1 + (totalGstRate / 100))).toFixed(2));
    const cgstAmount = parseFloat((taxableValue * (cgstRate / 100)).toFixed(2));
    const sgstAmount = parseFloat((taxableValue * (sgstRate / 100)).toFixed(2));

    const formattedDate = new Date(booking.createdAt).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });

    const custName = booking.userId?.name || 'Rohit Bisen';
    const invoiceNum = `PIM${booking.bookingNumber}`;

    const addr1 = booking.address?.addressLine1 || '';
    const addr2 = booking.address?.addressLine2 || '';
    const cityVal = booking.address?.city || '';
    const stateVal = booking.address?.state || '';
    const pinVal = booking.address?.pincode || '';
    const landVal = booking.address?.landmark || '';

    const custStateCode = getStateCode(stateVal);

    // Vendor details
    const vendorNameVal = booking.vendorId?.businessName || booking.vendorId?.name || 'Som Prakash Sahu';
    const vendorGSTINVal = booking.vendorId?.gstin || 'N/A';
    const vendorAddressVal = booking.vendorId?.address || 'Indore, Madhya Pradesh';
    const vendorStateVal = booking.vendorId?.state || stateVal;
    const vendorStateCode = getStateCode(vendorStateVal);

    const invoiceHtml = `
      <div style="font-family: Arial, sans-serif; padding: 40px; color: #333; line-height: 1.4; max-width: 800px; margin: 0 auto; background: #fff; box-sizing: border-box;">
        <!-- Header -->
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 30px;">
          <tr>
            <td style="vertical-align: top;">
              <!-- Typographic Logo -->
              <div style="font-weight: bold; font-size: 22px; color: #000; letter-spacing: -0.5px; text-transform: lowercase; display: inline-flex; align-items: center;">
                <span style="background: #000; color: #fff; padding: 2px 6px; margin-right: 4px; border-radius: 4px; font-size: 15px; font-weight: 800; text-transform: uppercase;">dm</span>${companyDetails.companyName.toLowerCase().replace('doormeeets', 'doormeets')}
              </div>
              <div style="font-size: 11px; color: #555; margin-top: 10px; line-height: 1.5;">
                <strong>${companyDetails.companyName}</strong><br/>
                ${companyDetails.companyAddress || 'Raipur, Chhattisgarh'}<br/>
                ${companyDetails.companyCity ? `${companyDetails.companyCity}, ` : ''}${companyDetails.companyState} - ${companyDetails.companyPincode}<br/>
                Email: ${companyDetails.companyEmail}<br/>
                Telephone: ${companyDetails.companyPhone}<br/>
                ${companyDetails.companyGSTIN ? `GSTIN: ${companyDetails.companyGSTIN}<br/>` : ''}
                ${companyDetails.companyCIN ? `CIN: ${companyDetails.companyCIN}<br/>` : ''}
                ${companyDetails.companyWebsite || `www.${companyDetails.companyName.toLowerCase().replace('doormeeets', 'doormeets')}.com`}
              </div>
            </td>
            <td style="text-align: right; vertical-align: top; width: 400px;">
              <h1 style="font-size: 18px; font-weight: 800; color: #000; margin: 0; text-transform: uppercase; line-height: 1.3;">
                TAX INVOICE/ORIGINAL TAX INVOICE<br/>
                <span style="font-size: 14px; font-weight: 600; color: #555;">(UC PARTNER INVOICE)</span>
              </h1>
            </td>
          </tr>
        </table>

        <!-- Customer & Service Provider Details -->
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 35px; font-size: 12px; border-top: 1px solid #eee; border-bottom: 1px solid #eee; padding: 20px 0;">
          <tr>
            <td style="width: 50%; vertical-align: top; padding: 15px 20px 15px 0; border-right: 1px solid #f0f0f0;">
              <div style="margin-bottom: 12px;">
                <span style="color: #666; display: block; font-size: 10px; text-transform: uppercase; font-weight: 700; margin-bottom: 2px;">Customer Name</span>
                <span style="font-size: 13px; font-weight: bold; color: #111;">${custName}</span>
              </div>

              <div style="margin-bottom: 12px;">
                <span style="color: #666; display: block; font-size: 10px; text-transform: uppercase; font-weight: 700; margin-bottom: 2px;">Invoice no.</span>
                <span style="font-size: 13px; font-weight: bold; color: #111;">${invoiceNum}</span>
              </div>

              <div style="margin-bottom: 12px;">
                <span style="color: #666; display: block; font-size: 10px; text-transform: uppercase; font-weight: 700; margin-bottom: 2px;">Delivery Address</span>
                <span style="font-size: 12px; color: #444; line-height: 1.4; display: block;">
                  ${addr1}<br/>
                  ${addr2 && addr2.trim().toLowerCase() !== `${cityVal}, ${stateVal}`.trim().toLowerCase() && addr2.trim().toLowerCase() !== `${cityVal}`.trim().toLowerCase() ? addr2 + '<br/>' : ''}
                  ${cityVal}, ${stateVal} - ${pinVal}<br/>
                  ${landVal ? 'Landmark: ' + landVal : ''}
                </span>
              </div>

              <div style="margin-bottom: 12px;">
                <span style="color: #666; display: block; font-size: 10px; text-transform: uppercase; font-weight: 700; margin-bottom: 2px;">Invoice Date</span>
                <span style="font-size: 12px; color: #111;">${formattedDate}</span>
              </div>

              <div style="margin-bottom: 12px;">
                <span style="color: #666; display: block; font-size: 10px; text-transform: uppercase; font-weight: 700; margin-bottom: 2px;">State Name & Code</span>
                <span style="font-size: 12px; color: #111;">${stateVal} (${custStateCode})</span>
              </div>

              <div style="margin-bottom: 12px;">
                <span style="color: #666; display: block; font-size: 10px; text-transform: uppercase; font-weight: 700; margin-bottom: 2px;">Place of Supply</span>
                <span style="font-size: 12px; color: #111;">${stateVal} (${custStateCode})</span>
              </div>

              ${booking.userGstNumber ? `
              <div style="margin-top: 12px; border-top: 1px dashed #eee; pt: 8px;">
                <span style="color: #666; display: block; font-size: 10px; text-transform: uppercase; font-weight: 700; margin-bottom: 2px;">Customer GSTIN</span>
                <span style="font-size: 12px; font-weight: bold; color: #111;">${booking.userGstNumber}</span>
              </div>
              ` : ''}
            </td>
            <td style="width: 50%; vertical-align: top; padding: 15px 0 15px 20px;">
              <div style="color: #000; font-size: 11px; font-weight: bold; text-transform: uppercase; margin-bottom: 15px; letter-spacing: 0.5px;">DELIVERY SERVICE PROVIDER</div>

              <div style="margin-bottom: 12px;">
                <span style="color: #666; display: block; font-size: 10px; text-transform: uppercase; font-weight: 700; margin-bottom: 2px;">Business GSTIN</span>
                <span style="font-size: 13px; font-weight: bold; color: #111;">${vendorGSTINVal}</span>
              </div>

              <div style="margin-bottom: 12px;">
                <span style="color: #666; display: block; font-size: 10px; text-transform: uppercase; font-weight: 700; margin-bottom: 2px;">Business Name</span>
                <span style="font-size: 12px; color: #111;">${vendorNameVal}</span>
              </div>

              <div style="margin-bottom: 12px;">
                <span style="color: #666; display: block; font-size: 10px; text-transform: uppercase; font-weight: 700; margin-bottom: 2px;">Address</span>
                <span style="font-size: 12px; color: #444; line-height: 1.4; display: block;">
                  ${vendorAddressVal}
                </span>
              </div>

              <div>
                <span style="color: #666; display: block; font-size: 10px; text-transform: uppercase; font-weight: 700; margin-bottom: 2px;">State Name & Code</span>
                <span style="font-size: 12px; color: #111;">${vendorStateVal} ${vendorStateCode}</span>
              </div>
            </td>
          </tr>
        </table>

        <!-- Table -->
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 40px; font-size: 12px;">
          <thead>
            <tr style="border-bottom: 2px solid #333; border-top: 2px solid #333;">
              <th style="text-align: left; padding: 10px 5px; font-weight: 800; text-transform: uppercase;">Items</th>
              <th style="text-align: right; padding: 10px 5px; font-weight: 800; text-transform: uppercase; width: 300px;">Taxable Value</th>
            </tr>
          </thead>
          <tbody>
            <tr style="border-bottom: 1px solid #eee;">
              <td style="padding: 20px 5px; vertical-align: top;">
                <span style="font-size: 14px; font-weight: bold; color: #111; display: block; margin-bottom: 4px;">
                  Service Charges - ${booking.serviceName}
                </span>
                <span style="color: #666;">SAC: ${companyDetails.sacCode}</span>
              </td>
              <td style="text-align: right; padding: 20px 5px; vertical-align: top;">
                <table style="width: 100%; border-collapse: collapse; font-size: 12px;">
                  <tr>
                    <td style="text-align: left; color: #666; padding: 3px 0;">Gross Amount</td>
                    <td style="text-align: right; font-weight: bold; color: #111;">Rs. ${grandTotalVal.toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td style="text-align: left; color: #666; padding: 10px 0 3px 0; font-weight: bold; border-top: 1px dashed #eee;">Taxable Value</td>
                    <td style="text-align: right; font-weight: bold; color: #111; padding: 10px 0 3px 0; border-top: 1px dashed #eee;">Rs. ${taxableValue.toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td colspan="2" style="text-align: right; font-size: 10px; color: #777; font-style: italic; padding-bottom: 12px;">
                      (${numberToWords(taxableValue)})
                    </td>
                  </tr>
                  <tr>
                    <td style="text-align: left; color: #666; padding: 3px 0; border-top: 1px dashed #eee; padding-top: 10px;">CGST @${cgstRate}%</td>
                    <td style="text-align: right; font-weight: bold; color: #111; padding: 3px 0; border-top: 1px dashed #eee; padding-top: 10px;">Rs. ${cgstAmount.toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td colspan="2" style="text-align: right; font-size: 10px; color: #777; font-style: italic; padding-bottom: 8px;">
                      (${numberToWords(cgstAmount)})
                    </td>
                  </tr>
                  <tr>
                    <td style="text-align: left; color: #666; padding: 3px 0; border-top: 1px dashed #eee; padding-top: 10px;">SGST @${sgstRate}%</td>
                    <td style="text-align: right; font-weight: bold; color: #111; padding: 3px 0; border-top: 1px dashed #eee; padding-top: 10px;">Rs. ${sgstAmount.toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td colspan="2" style="text-align: right; font-size: 10px; color: #777; font-style: italic; padding-bottom: 8px;">
                      (${numberToWords(sgstAmount)})
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr style="border-top: 2px solid #333; border-bottom: 2px solid #333; font-size: 14px; font-weight: 900;">
              <td style="padding: 15px 5px; text-transform: uppercase;">TOTAL AMOUNT</td>
              <td style="text-align: right; padding: 15px 5px; color: #000; font-size: 16px;">Rs. ${grandTotalVal.toFixed(2)}</td>
            </tr>
          </tbody>
        </table>

        <!-- Signature Section -->
        <table style="width: 100%; border-collapse: collapse; margin-top: 40px; font-size: 10px; color: #666; line-height: 1.5;">
          <tr>
            <td style="vertical-align: bottom; font-style: italic; width: 60%;">
              Under reverse charge applicability:<br/>
              1. This invoice is issued on behalf of the Service Provider. UC acts in the capacity of an Electronic Commerce operator as per Section 9(5) of the CGST Act, 2017.<br/>
              2. This invoice has been signed by UC only for limited purposes of complying as an Electronic Commerce Operator.
            </td>
            <td style="text-align: right; vertical-align: top; width: 40%;">
              <div style="border-bottom: 1px solid #ccc; height: 45px; margin-bottom: 8px;"></div>
              Signature of supplier/authorized representative
            </td>
          </tr>
        </table>
      </div>
    `;

    const opt = {
      margin: 10,
      filename: `UC-PartnerInvoice-${booking.bookingNumber}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
    };

    html2pdf().from(invoiceHtml).set(opt).save();
  };

  const formatTime = (seconds) => {
    if (seconds == null) return '';
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  useEffect(() => {
    if (!booking?.acceptedAt) {
      setCanCancel(false);
      setCancelCountdown(null);
      return;
    }

    const checkWindow = () => {
      const acceptedTime = new Date(booking.acceptedAt).getTime();
      const elapsedMs = Date.now() - acceptedTime;
      const remainingMs = (3 * 60 * 1000) - elapsedMs; // 3 minutes window

      const isCancellableStatus = ['confirmed', 'accepted', 'assigned'].includes(booking.status?.toLowerCase());

      if (remainingMs > 0 && isCancellableStatus) {
        setCancelCountdown(Math.ceil(remainingMs / 1000));
        setCanCancel(true);
      } else {
        setCancelCountdown(0);
        setCanCancel(false);
      }
    };

    checkWindow();
    const interval = setInterval(checkWindow, 1000);

    return () => clearInterval(interval);
  }, [booking?.acceptedAt, booking?.status]);

  useLayoutEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const root = document.getElementById('root');
    const bgStyle = themeColors.backgroundGradient;

    if (html) html.style.background = bgStyle;
    if (body) body.style.background = bgStyle;
    if (root) root.style.background = bgStyle;

    return () => {
      if (html) html.style.background = '';
      if (body) body.style.background = '';
      if (root) root.style.background = '';
    };
  }, []);

  // Load cached booking details immediately for instant 0ms render
  useEffect(() => {
    try {
      const cached = hsSession.getItem(bookingCacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        setBooking(parsed);
        setLoading(false);
      }
    } catch (e) {}
  }, [id, bookingCacheKey]);

  const loadBooking = async (showSpinner = true) => {
    // Socket events (booking_updated, work_done_submitted, etc.) call this several times a
    // minute to stay in sync — every prior call rebuilt `mappedBooking` as a brand new object
    // and pushed it into state unconditionally, so even a background refresh with nothing
    // actually changed still forced a full re-render (the "baar baar blink" on this page).
    // `shouldShowSpinner` also gates the loading flag so a silent background refresh never
    // flips this page back into its skeleton/loading state either.
    const hasCache = !!hsSession.getItem(bookingCacheKey);
    const shouldShowSpinner = showSpinner && !hasCache;
    const mySeq = ++loadBookingSeqRef.current;
    try {
      setError(null);
      console.log("[loadBooking] Fetching booking details for ID:", id);
      if (shouldShowSpinner) setLoading(true);
      let billData = null;

      const [bookingRes, billRes] = await Promise.all([
        getBookingById(id),
        billService.getBill(id).catch(() => ({ success: false }))
      ]);

      console.log("[loadBooking] getBookingById Response:", bookingRes);
      const apiData = bookingRes.data || bookingRes;
      console.log("[loadBooking] Extracted API data:", apiData);
      if (billRes && billRes.success) {
        billData = billRes.bill;
      }

      // Map API response to Component State structure
      const mappedBooking = {
        ...apiData,
        bill: billData || apiData.bill, // Prioritize fetched bill
        id: apiData._id || apiData.id,
        user: apiData.userId || apiData.user || { name: apiData.customerName || 'Customer', phone: apiData.customerPhone || 'Hidden' },
        customerName: apiData.userId?.name || apiData.customerName || 'Customer',
        customerPhone: apiData.userId?.phone || apiData.customerPhone || 'Hidden',
        serviceType: apiData.serviceId?.title || apiData.serviceName || apiData.serviceType || 'Service',
        items: apiData.bookedItems || [],
        location: {
          address: (() => {
            const a = apiData.address;
            if (!a) return 'Address not available';
            if (typeof a === 'string') return a;
            return `${a.addressLine2 ? a.addressLine2 + ', ' : ''}${a.addressLine1 || ''}, ${a.city || ''}`;
          })(),
          lat: apiData.address?.lat || 0,
          lng: apiData.address?.lng || 0,
          distance: apiData.distance ? `${parseFloat(apiData.distance).toFixed(1)} km` : 'N/A'
        },
        // Price Breakdown
        basePrice: parseFloat(apiData.basePrice || 0),
        tax: parseFloat(apiData.tax || (apiData.paymentMethod === 'plan_benefit' ? (apiData.basePrice || 0) * 0.18 : 0)),
        visitingCharges: parseFloat(apiData.visitingCharges || apiData.visitationFee || (apiData.paymentMethod === 'plan_benefit' ? 49 : 0)),
        discount: parseFloat(apiData.discount || 0),
        // Promo codes and loyalty point redemption are always Platform Marketing Expense — never
        // deducted from vendor earnings below, which read from vendorTotalEarning/vendorEarnings
        // exactly as before.
        promoApplied: !!apiData.promoApplied,
        promoCode: apiData.promoCode || null,
        promoDiscountAmount: parseFloat(apiData.promoDiscountAmount || 0),
        loyaltyPointsRedeemed: parseFloat(apiData.loyaltyPointsRedeemed || 0),
        loyaltyDiscountAmount: parseFloat(apiData.loyaltyDiscountAmount || 0),
        platformCommission: parseFloat(apiData.adminCommission || apiData.platformFee || apiData.commission || 0),
        finalAmount: parseFloat(apiData.finalAmount || 0),
        vendorEarnings: parseFloat(
          billData?.vendorTotalEarning ||
          apiData.vendorEarnings ||
          (apiData.paymentMethod === 'plan_benefit'
            ? (Number(apiData.basePrice || 0) * 0.7) // Fallback: 70% share from base
            : (apiData.finalAmount ? apiData.finalAmount - (apiData.commission || 0) : 0)
          )
        ),

        // Display Price (Vendor Earnings by default as requested)
        price: (parseFloat(apiData.vendorEarnings) || (apiData.finalAmount ? parseFloat(apiData.finalAmount) - (parseFloat(apiData.commission) || 0) : 0)).toFixed(2),

        timeSlot: {
          date: apiData.scheduledDate ? new Date(apiData.scheduledDate).toLocaleDateString() : 'Today',
          time: formatTimeWithAmPm(apiData.timeSlot?.start ? `${apiData.timeSlot.start}${apiData.timeSlot.end ? ` - ${apiData.timeSlot.end}` : ''}` : (apiData.scheduledTime || 'Flexible'))
        },
        status: apiData.status,
        description: apiData.description || apiData.notes || 'No description provided',
        assignedTo: apiData.isSelfJob
          ? { name: 'You (Self)' }
          : apiData.workerId
            ? { name: apiData.workerId.name, phone: apiData.workerId.phone }
            : null,
        isSelfJob: !!apiData.isSelfJob || (!!apiData.assignedAt && !apiData.workerId),
        workerResponse: apiData.workerResponse,
        workerResponseAt: apiData.workerResponseAt,
        paymentMethod: apiData.paymentMethod,
        paymentStatus: apiData.paymentStatus,
        cashCollected: apiData.cashCollected || false,
        workerPaymentStatus: apiData.workerPaymentStatus,
        finalSettlementStatus: apiData.finalSettlementStatus
      };

      // A newer loadBooking() call has already started since this one began — this response is
      // stale (e.g. an old pre-action snapshot arriving late from a slow request) and must not
      // overwrite whatever the newer call already applied or is about to apply.
      if (mySeq !== loadBookingSeqRef.current) return;

      try {
        hsSession.setItem(bookingCacheKey, JSON.stringify(mappedBooking));
      } catch (storageErr) {
        console.warn('Could not cache booking details, storage might be full:', storageErr);
      }
      // Skip the state update entirely when a background refresh's response is byte-for-byte
      // the same as what's already on screen — see the comment on `shouldShowSpinner` above.
      setBooking((prev) => (prev && JSON.stringify(prev) === JSON.stringify(mappedBooking) ? prev : mappedBooking));
    } catch (err) {
      if (mySeq !== loadBookingSeqRef.current) return;
      console.error("[loadBooking] Error mapping or fetching booking:", err);
      if (shouldShowSpinner) setError(err.response?.data?.message || err.message || 'Failed to load booking details');
    } finally {
      if (mySeq === loadBookingSeqRef.current && shouldShowSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    loadBooking(false);
    const handleRefresh = () => loadBooking(false);
    window.addEventListener('vendorJobsUpdated', handleRefresh);

    return () => {
      window.removeEventListener('vendorJobsUpdated', handleRefresh);
    };
  }, [id]);

  const handleConfirmCash = () => {
    setOtpAction('cash');
    setIsCashModalOpen(true);
  };

  // ADDED: Socket for Live Location Tracking in Details Page
  const socket = useAppNotifications('vendor');

  const isTrackingActive = (booking?.status === 'journey_started' || booking?.status === 'visited');
  useLocationTracking(socket, id, isTrackingActive, {
    distanceFilter: 10, // Only emit when moved 10+ meters
    interval: 3000,     // Minimum 3s between emissions
    enableHighAccuracy: true
  });

  const playAlertSound = () => {
    try {
      const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-84.wav');
      audio.volume = 0.5;
      audio.play();
    } catch (e) {
      console.warn('Failed to play alert sound:', e);
    }
  };

  // Listen for Real-Time Booking Updates (e.g. Online Payment)
  useEffect(() => {
    if (socket && id) {
      const handleBookingUpdate = (data) => {
        // Check if update is for this booking
        if (data.bookingId === id || data.relatedId === id || data._id === id) {

          // Update local state to trigger effects immediately
          setBooking(prev => {
            if (!prev) return prev;
            return {
              ...prev,
              ...data, // Merge updates
              status: data.status || prev.status,
              paymentStatus: data.paymentStatus || prev.paymentStatus
            };
          });

          // Also trigger a full reload to be safe/sync
          window.dispatchEvent(new Event('vendorJobsUpdated'));

          // Check if this update is a payment success, if so, trigger reload for fresh state.
          // PAYMENT_STATUS.SUCCESS (Backend/utils/constants.js) is the lowercase 'success' —
          // paymentController's addon-payment socket emit sends exactly that, so the uppercase
          // 'SUCCESS'/'paid' checks here never matched it and this toast silently never fired
          // for an addon payment (the booking data itself still updated fine via the merge
          // above, which isn't gated by this check — just the "payment received" toast was
          // missing, making a paid addon look unconfirmed to the vendor).
          const isPaymentSuccess =
            data.paymentStatus === 'success' ||
            data.paymentStatus === 'SUCCESS' ||
            data.paymentStatus === 'paid' ||
            data.type === 'payment_success';

          if (isPaymentSuccess) {
            toast.success('Online Payment Received!');
            // A hard page reload here used to be the biggest single blink on this page — it blew
            // away the whole app shell for a full reload just to pick up a payment status flip
            // the local merge above had already applied. The 'vendorJobsUpdated' dispatch a few
            // lines up already triggers a silent loadBooking(false) to sync the canonical record.
          }
        }
      };

      // Listen for worker workdone submission (for vendor view)
      const handleWorkDoneSubmitted = (data) => {
        if (data.bookingId === id) {
          playAlertSound();
          toast.success('Worker submitted work done details for approval!');
          window.dispatchEvent(new Event('vendorJobsUpdated'));
          loadBooking();
        }
      };

      // Listen for work approval/rejection (for worker view)
      const handleWorkApproved = (data) => {
        if (data.bookingId === id) {
          playAlertSound();
          toast.success('Your work has been approved by the vendor!');
          window.dispatchEvent(new Event('vendorJobsUpdated'));
          loadBooking();
        }
      };

      const handleWorkRejected = (data) => {
        if (data.bookingId === id) {
          playAlertSound();
          toast.error(`Your work has been rejected: ${data.reason || 'Please try again'}`);
          window.dispatchEvent(new Event('vendorJobsUpdated'));
          loadBooking();
        }
      };

      socket.on('booking_updated', handleBookingUpdate);
      socket.on('payment_success', handleBookingUpdate);
      socket.on('work_done_submitted', handleWorkDoneSubmitted);
      socket.on('work_approved', handleWorkApproved);
      socket.on('work_rejected', handleWorkRejected);

      // Listen for booking cancellation by user — redirect vendor immediately
      const handleBookingCancelled = (data) => {
        if (data.bookingId === id || data.bookingId === booking?._id || data.bookingId === booking?.id) {
          toast.error(data.message || 'This booking has been cancelled by the customer.');
          // Update local state to show cancelled status
          setBooking(prev => prev ? { ...prev, status: 'cancelled' } : prev);
          // Redirect to dashboard after short delay
          setTimeout(() => {
            navigate((isWorker ? '/worker/dashboard' : '/vendor/dashboard'));
          }, 2000);
        }
      };
      socket.on('booking_cancelled', handleBookingCancelled);

      return () => {
        socket.off('booking_updated', handleBookingUpdate);
        socket.off('payment_success', handleBookingUpdate);
        socket.off('work_done_submitted', handleWorkDoneSubmitted);
        socket.off('work_approved', handleWorkApproved);
        socket.off('work_rejected', handleWorkRejected);
        socket.off('booking_cancelled', handleBookingCancelled);
      };
    }
  }, [socket, id]);

  // Visit verification (OTP entry, geolocation, and the verifySelfVisit call) lives in
  // VisitVerificationModal, rendered below. The former handleVerifyVisit handler here was
  // unreachable and referenced an otpInput state that no longer exists.

  const handleApproveWork = async () => {
    setConfirmDialog({
      isOpen: true,
      title: 'Approve Work',
      message: 'Are you sure you want to approve this work completion request? The customer will receive their final bill and OTP to make payment.',
      type: 'info',
      onConfirm: async () => {
        setLoading(true);
        try {
          await approveWork(id);
          toast.success('Work approved successfully!');
          window.dispatchEvent(new Event('vendorJobsUpdated'));
          loadBooking();
        } catch (error) {
          console.error('Error approving work:', error);
          toast.error(error.response?.data?.message || 'Failed to approve work. Please try again.');
        } finally {
          setLoading(false);
        }
      }
    });
  };

  const handleRejectWorkPrompt = async () => {
    const reason = (await promptAsync('Please enter the reason for rejecting work completion:'));
    if (reason === null) return;
    if (!reason.trim()) {
      toast.error('Rejection reason is required');
      return;
    }

    setLoading(true);
    try {
      await rejectWork(id, reason);
      toast.success('Work completion request rejected successfully.');
      window.dispatchEvent(new Event('vendorJobsUpdated'));
      loadBooking();
    } catch (error) {
      console.error('Error rejecting work:', error);
      toast.error(error.response?.data?.message || 'Failed to reject work. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const getAvailableStatuses = (currentStatus, booking) => {
    // Check payment status
    const workerPaymentDone = booking?.workerPaymentStatus === 'PAID';
    const finalSettlementDone = booking?.finalSettlementStatus === 'DONE';
    const isSelfJob = isSelfJobBooking(booking);

    const statusFlow = {
      'confirmed': ['assigned', 'visited', 'journey_started'],
      'assigned': ['visited', 'journey_started'],
      'journey_started': ['visited'],
      'visited': ['in_progress', 'work_done'],
      'in_progress': ['work_done'],
      'work_done': ['completed', 'final_settlement'],
      'final_settlement': ['completed'],
      'completed': [],
    };
    return statusFlow[currentStatus] || [];
  };

  const canPayWorker = (booking) => {
    if (isWorker) return false;
    // If assigned to self, no worker payment needed
    if (isSelfJobBooking(booking)) return false;

    // Allow payment ONLY if booking is completed (Vendor Approved)
    const validStatus = booking?.status === 'completed';
    return validStatus && booking?.workerPaymentStatus !== 'PAID';
  };

  const canDoFinalSettlement = (booking) => {
    if (!booking) return false;

    // Check if the payment step is complete
    const isPaid = booking?.paymentStatus === 'success' || booking?.paymentStatus === 'paid' || booking?.paymentStatus === 'completed' || booking?.cashCollected || booking?.status?.toLowerCase() === 'payment_collected';
    const status = booking?.status?.toLowerCase() || '';
    const isWorkDone = status === 'work_done' || status === 'completed' || status === 'worker_paid' || status === 'payment_collected';

    // Check worker payment (enforce worker is paid before vendor can finalize unless doing job self)
    // If there is no workerId, it is a self-job done by the vendor itself.
    const isSelfJob = !booking?.workerId || booking?.isSelfJob || isSelfJobBooking(booking);
    const handleWorkerCheck = isSelfJob || booking?.workerPaymentStatus === 'PAID';

    // For a self-job, confirmCashCollection/collectSelfCash already takes the booking all the way
    // to 'completed' the moment the vendor verifies the customer's OTP — there's nothing left to
    // "finalize". This step only makes sense for a WORKER job, where the vendor still needs to
    // separately settle payment with the worker after the customer has paid. Without this guard,
    // a self-job that had already gone through the one legitimate OTP (Collect Cash) landed back
    // here needing a second, redundant one just to "close" a booking that was already closed.
    if (isSelfJob) return false;

    return isWorkDone && isPaid && handleWorkerCheck && booking?.finalSettlementStatus !== 'DONE';
  };

  const handleStatusChange = async (newStatus) => {
    if (!booking) return;

    const availableStatuses = getAvailableStatuses(booking.status, booking);
    if (!availableStatuses.includes(newStatus)) {
      toast.error(`Cannot change status from ${booking.status} to ${newStatus}. Please follow the proper flow.`);
      return;
    }

    setConfirmDialog({
      isOpen: true,
      title: 'Update Status',
      message: `Are you sure you want to change status to ${newStatus.replace('_', ' ')}?`,
      type: 'info',
      onConfirm: async () => {
        setLoading(true);
        try {
          await updateBookingStatus(id, newStatus);
          window.dispatchEvent(new Event('vendorJobsUpdated'));
          toast.success(`Status updated to ${newStatus.replace('_', ' ')} successfully!`);
          loadBooking();
        } catch (error) {
          console.error('Error updating status:', error);
          toast.error('Failed to update status. Please try again.');
        } finally {
          setLoading(false);
        }
      }
    });
  };

  const handleCancelBooking = async () => {
    const requiresRequest = !canCancel;

    if (requiresRequest) {
      const reason = (await promptAsync('Please enter the reason for requesting cancellation:'));
      if (reason === null) return; // Vendor cancelled
      if (!reason.trim()) {
        toast.error('Cancellation reason is required');
        return;
      }

      setLoading(true);
      try {
        await requestCancel(id, reason);
        toast.success('Cancellation request submitted successfully.');
        window.dispatchEvent(new Event('vendorJobsUpdated'));
        loadBooking();
      } catch (error) {
        console.error('Error requesting cancellation:', error);
        toast.error(error.response?.data?.message || 'Failed to submit cancellation request.');
      } finally {
        setLoading(false);
      }
      return;
    }

    setConfirmDialog({
      isOpen: true,
      title: 'Cancel Booking',
      message: 'Are you sure you want to cancel this booking? This will return the booking to the search pool. This action cannot be undone.',
      type: 'danger',
      onConfirm: async () => {
        setLoading(true);
        try {
          const response = await cancelAccepted(id);
          if (response.success) {
            toast.success('Booking cancelled successfully.');
            window.dispatchEvent(new Event('vendorJobsUpdated'));
            loadBooking();
          } else {
            toast.error(response.message || 'Failed to cancel booking.');
          }
        } catch (error) {
          console.error('Error cancelling booking:', error);
          toast.error(error.response?.data?.message || 'Failed to cancel booking.');
        } finally {
          setLoading(false);
        }
      }
    });
  };

  const handleAcceptReschedule = async () => {
    setLoading(true);
    try {
      const res = await acceptReschedule(id);
      if (res.success) {
        toast.success('Reschedule request accepted!');
        loadBooking();
      } else {
        toast.error(res.message || 'Failed to accept reschedule request');
      }
    } catch (err) {
      console.error(err);
      toast.error('Error accepting reschedule request');
    } finally {
      setLoading(false);
    }
  };

  const handleRejectReschedule = async () => {
    setLoading(true);
    try {
      const res = await rejectReschedule(id);
      if (res.success) {
        toast.success('Reschedule request rejected. Broadcast initiated.');
        navigate((isWorker ? '/worker/dashboard' : '/vendor/dashboard'));
      } else {
        toast.error(res.message || 'Failed to reject reschedule request');
      }
    } catch (err) {
      console.error(err);
      toast.error('Error rejecting reschedule request');
    } finally {
      setLoading(false);
    }
  };

  const handlePayWorkerClick = () => {
    setIsPayWorkerModalOpen(true);
  };

  const handlePayWorkerSubmit = async (payoutData) => {
    const { amount, notes, transactionId, screenshot, paymentMethod } = payoutData;

    try {
      setPaySubmitting(true);
      const res = await vendorWalletService.payWorker(
          booking.id || booking._id,
          amount,
          notes,
          transactionId,
          screenshot,
          paymentMethod
        );

      if (res.success) {
        toast.success(res.message || 'Payment recorded successfully');
        setIsPayWorkerModalOpen(false);
        // Refresh booking data
        loadBooking();
      } else {
        toast.error(res.message || 'Failed to record payment');
      }
    } catch (error) {
      toast.error('Failed to process payment');
    } finally {
      setPaySubmitting(false);
    }
  };

  const handleOpenOtpModal = async (actionType = 'settlement') => {
    setOtpAction(actionType);

    // Admin-created bookings skip customer OTP for vendor and admin.
    if (booking?.adminNoOtp) {
      // Settlement completion
      if (actionType === 'settlement') {
        try {
          setLoading(true);
          await updateBookingStatus(id, 'completed', {
            finalSettlementStatus: 'DONE',
            otp: '1234'
          });
          toast.success('Final settlement marked as done!');
          setIsOtpModalOpen(false);
          loadBooking();
        } catch (err) {
          console.error('Admin settlement bypass error:', err);
          toast.error(err.response?.data?.message || err.message || 'Settlement failed');
        } finally {
          setLoading(false);
        }
        return;
      }

      // Cash confirmation (if user somehow reaches OTP modal path)
      if (actionType === 'cash') {
        try {
          setLoading(true);
          const amount = booking?.finalAmount || booking?.price || 0;
          // NEVER derive "extra items to bill" from booking.workDoneDetails.items — that field is
          // a DISPLAY snapshot of the WHOLE bill (original service + any real add-ons), written at
          // self-job completion purely for showing "what's in this bill" elsewhere in the app, not
          // a queue of new items still to submit. Sending it here re-submits the original service
          // itself as if it were a brand-new add-on, which the backend's fold-in logic
          // (confirmCashCollection) has no way to distinguish from a genuine one — silently
          // duplicating that line on the bill. Genuine add-ons are already reflected in the
          // VendorBill by the time cash is collected (added via the dedicated Add Services flow),
          // so there is never anything real to pass here.
          const extras = [];
          await handleCashCollectionConfirm(amount, extras, '1234');
          toast.success('Payment verified successfully!');
          window.location.reload();
        } catch (err) {
          console.error('Admin cash bypass error:', err);
          toast.error(err.response?.data?.message || err.message || 'Payment verification failed');
        } finally {
          setLoading(false);
        }
        return;
      }
    }

    // If OTP was not generated/sent yet, initiate cash collection OTP so backend generates OTP, saves in DB & sends to user
    const hasOTP = booking?.customerConfirmationOTP || booking?.paymentOtp;
    if (!hasOTP) {
      try {
        setLoading(true);
        const finalAmt = booking?.finalAmount || parseFloat(booking?.price) || 0;
        // See the identical comment above — never source this from workDoneDetails.items.
        const items = [];
        const res = await cashService.initiateCashCollection(id, finalAmt, items);
        if (res && (res.success || res.booking)) {
          toast.success('OTP sent to customer!');
          const response = await getBookingById(id);
          const apiData = response.data || response;
          setBooking(prev => ({
            ...prev,
            customerConfirmationOTP: apiData.customerConfirmationOTP || res.booking?.customerConfirmationOTP,
            paymentOtp: apiData.paymentOtp || res.booking?.paymentOtp
          }));
        }
      } catch (err) {
        console.error('Error initiating OTP for customer:', err);
        toast.error(err.response?.data?.message || 'Failed to send OTP to customer');
      } finally {
        setLoading(false);
      }
    }
    setIsOtpModalOpen(true);
  };

  const handleFinalSettlement = async () => {
    if (!booking) return;

    setConfirmDialog({
      isOpen: true,
      title: 'Final Settlement',
      message: booking?.adminNoOtp
        ? 'Mark final settlement as done? This admin-created booking does not require customer OTP.'
        : 'Mark final settlement as done? We will send an OTP to the customer to verify and complete the booking.',
      type: 'warning',
      onConfirm: async () => {
        setConfirmDialog({ isOpen: false });
        await handleOpenOtpModal('settlement');
      }
    });
  };

  // MINUTE_BASED live service timer (see MinuteTimerCard.jsx): the server owns the clock and the
  // extra-time maths; these just call it and reload the booking.
  const [timerBusy, setTimerBusy] = useState(false);
  const handleStartTimer = async () => {
    try {
      setTimerBusy(true);
      const res = await vendorStartMinuteTimer(id);
      if (res.success) {
        toast.success('Timer started');
        await loadBooking(false);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to start the timer');
    } finally {
      setTimerBusy(false);
    }
  };
  const handleEndTimer = async () => {
    try {
      setTimerBusy(true);
      const res = await vendorEndMinuteTimer(id);
      if (res.success) {
        const extra = res.data?.minuteTimer;
        toast.success(extra?.extraCharge > 0 ? `Timer ended · extra ${extra.extraMinutes} min = ₹${extra.extraCharge}` : 'Timer ended');
        await loadBooking(false);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to end the timer');
    } finally {
      setTimerBusy(false);
    }
  };

  const handleCollectCashClick = () => {
    setOtpAction('cash');
    setIsCashModalOpen(true);
  };

  const handleCashCollectionConfirm = async (amount, extras, code) => {
    try {
      const res = await cashService.confirmCashCollection(id, amount, code, extras);
      if (res.success) {
        toast.success('Payment verified successfully!');
        window.location.reload();
      }
      return res;
    } catch (error) {
      console.error('Verify OTP error:', error);
      toast.error('Verification failed');
      throw error;
    }
  };

  const canCollectCash = (booking) => {
    // Hide if already collected or paid online
    if (booking?.cashCollected || booking?.paymentStatus === 'collected_by_vendor') {
      return false;
    }

    // Cash can be collected when booking is completed/work_done and payment was cash/at home
    const isSelfJob = isSelfJobBooking(booking);
    const validStatus = isSelfJob
      ? (booking?.status === 'work_done' || booking?.status === 'completed')
      : booking?.status === 'completed';

    if (!validStatus) return false;

    // CRITICAL FIX: Allow bill preparation for Plan Benefit bookings
    // Even if base is pre-paid (SUCCESS), vendor must generate final bill (for extras etc.)
    if (booking?.paymentMethod === 'plan_benefit') {
      return true;
    }

    const pStatus = booking?.paymentStatus?.toLowerCase() || '';
    if (pStatus === 'success' || pStatus === 'paid' || pStatus === 'completed') {
      return false;
    }

    // IMPORTANT: Only for Cash/Pay at Home methods OR Online if not paid yet.
    return (
      booking?.paymentMethod === 'cash' ||
      booking?.paymentMethod === 'pay_at_home' ||
      booking?.paymentMethod === 'online'
    );
  };

  if (error) {
    return (
      <Div className="min-h-screen flex flex-col items-center justify-center p-6 text-center" style={{ background: themeColors.backgroundGradient }}>
        <Div className="bg-white rounded-2xl p-6 shadow-xl max-w-sm w-full space-y-4">
          <Div className="text-red-500 text-5xl">⚠️</Div>
          <H3 className="text-lg font-bold text-gray-900">Failed to Load Details</H3>
          <P className="text-sm text-gray-500">{error}</P>
          
          <Button
            onClick={() => loadBooking(true)}
            className="w-full py-3 rounded-xl font-semibold text-white bg-[#347989] transition-colors"
          >
            Retry
          </Button>
        </Div>
      </Div>
    );
  }

  if (!booking) {
    return (
      <Div className="min-h-screen flex items-center justify-center" style={{ background: themeColors.backgroundGradient }}>
        <P className="text-gray-600">Loading...</P>
      </Div>
    );
  }

  const handleCallUser = () => {
    const phone = booking.user?.phone || booking.customerPhone;
    const isPhoneHidden = !phone || phone === 'Hidden' || phone === 'Phone hidden';
    if (isPhoneHidden) {
      // Call customer care when real phone is hidden (journey not started yet)
      const carePhone = getCleanSupportPhone(supportPhone);
      __hsGoTo(`tel:${carePhone}`);
    } else {
      __hsGoTo(`tel:${phone}`);
    }
  };

  const openBookingMap = () => {
    
    navigate(isWorker ? `/worker/booking/${booking.id || id}/map` : `/vendor/booking/${booking.id || id}/map`);
  };

  const handleViewTimeline = () => {
    
    navigate(isWorker ? `/worker/booking/${booking.id || booking._id || id}/timeline` : `/vendor/booking/${booking.id || booking._id || id}/timeline`);
  };

  const handleAssignWorker = () => {
    navigate((isWorker ? `/worker/booking/${booking.id}/assign-worker` : `/vendor/booking/${booking.id}/assign-worker`));
  };

  const handleAssignToSelf = async () => {
    setConfirmDialog({
      isOpen: true,
      title: 'Assign to Self',
      message: 'Are you sure you want to do this job yourself?',
      type: 'info',
      onConfirm: async () => {
        setLoading(true);
        try {
          const response = await assignWorkerApi(id, 'SELF');
          if (response && response.success) {
            toast.success('Assigned to yourself successfully');
            window.dispatchEvent(new Event('vendorJobsUpdated'));
            loadBooking(false);
          } else {
            throw new Error(response?.message || 'Failed to assign');
          }
        } catch (error) {
          console.error('Error assigning to self:', error);
          toast.error(error.response?.data?.message || error.message || 'Failed to assign to yourself');
        } finally {
          setLoading(false);
        }
      }
    });
  };

  const isStartJourneyDisabled = () => {
    if (!booking) return false;

    // One-off vendor override requested for this booking. Use the route itself
    // instead of the cached role because an old worker role can remain in hsLocal.
    const isVendorRoute = __hsCurrentPath().startsWith('/vendor/');
    if (isVendorRoute && (String(id) === '6ac4a9a91676c0d7efd2834b' || String(id) === '6abcc1c6a917a3265058abe2' || String(id) === '6abcc1c6c917c3265058abe2')) return false;

    // Multi-visit bookings: gate against the CURRENT visit's own scheduledDate, not
    // booking.scheduledDate — that field only ever describes the FIRST visit, so once visit 1
    // completes and the booking moves on, every later visit inherited an already-past date and
    // this unlocked immediately no matter how far out the next visit actually was.
    let schedDateSource = booking.scheduledDate;
    let isGatingOnLaterVisit = false;
    if (booking.visitSummary?.isMultiVisit && Array.isArray(booking.visits)) {
      const currentVisit = booking.visits.find(v => v.visitNumber === booking.visitSummary.currentVisitNumber);
      if (currentVisit?.scheduledDate) {
        schedDateSource = currentVisit.scheduledDate;
        isGatingOnLaterVisit = true;
      }
    }

    if (!schedDateSource) return false;
    // bookingType 'instant'/'ASAP' describes how the FIRST visit was requested — it says nothing
    // about later visits of a multi-visit booking, which each carry a real scheduledDate that
    // still has to be respected. This bypass used to fire for EVERY visit of an instant-booked
    // multi-visit job, so visit 2+ unlocked immediately no matter how far out its real date was —
    // only skip the gate when we're not gating against one of those later visits.
    if (!isGatingOnLaterVisit && (booking.bookingType === 'instant' || booking.scheduledTime === 'ASAP')) return false;

    try {
      const schedDateObj = new Date(schedDateSource);
      const timeStr = booking.scheduledTime || "";
      const timeMatch = timeStr.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);

      if (timeMatch) {
        let hours = parseInt(timeMatch[1], 10);
        const minutes = parseInt(timeMatch[2], 10);
        const ampm = timeMatch[3];

        if (ampm) {
          if (ampm.toUpperCase() === 'PM' && hours < 12) {
            hours += 12;
          }
          if (ampm.toUpperCase() === 'AM' && hours === 12) {
            hours = 0;
          }
        }

        schedDateObj.setHours(hours, minutes, 0, 0);
      }

      const now = new Date();
      const diffMs = schedDateObj.getTime() - now.getTime();
      const oneHourInMs = 60 * 60 * 1000;

      return diffMs > oneHourInMs;
    } catch (e) {
      console.error("Error checking journey start time:", e);
      return false;
    }
  };

  const handleStartJourney = async () => {
    // If self-job, call the start API first
    if (isSelfJobBooking(booking)) {
      try {
        setLoading(true);
        await startSelfJob(id);
        toast.success('Journey Started');
        // Refresh to update status
        const response = await getBookingById(id);
        const apiData = response.data || response;
        setBooking(prev => ({ ...prev, status: apiData.status }));
      } catch (error) {
        console.error('Error starting self journey:', error);
        toast.error('Failed to start journey');
        return;
      } finally {
        setLoading(false);
      }
    }

    openBookingMap();
  };

  const verifyAndCompleteJob = async (photos) => {
    // Guards BOTH paths below, not just the direct-complete one: the unpaid-addon path first
    // closes this modal and opens a separate confirm dialog, and `actionLoading` (which disables
    // the Complete Work button) previously wasn't set until INSIDE that dialog's onConfirm — a
    // gap where a fast double-tap on "Collect Cash?" could fire completeSelfJob twice.
    if (actionLoading) return;

    // Decide from the LATEST server state, not the copy this page loaded earlier: when the
    // customer pays an add-on online, the payment handler raises totalAmount to finalAmount on the
    // server, but this page's `booking` state can still hold the pre-payment numbers (finalAmount
    // > totalAmount), which made it ask the vendor to "collect cash" for an add-on that was
    // already paid online. Falls back to the local copy if the refetch fails.
    let latestBooking = booking;
    try {
      const fresh = await getBookingById(id);
      latestBooking = fresh?.data || fresh || booking;
    } catch (_err) {
      latestBooking = booking;
    }

    const isPaid = latestBooking?.paymentStatus === 'success' || latestBooking?.paymentStatus === 'paid' || latestBooking?.paymentStatus === 'completed' || latestBooking?.cashCollected;
    const pendingAddonAmount = latestBooking && latestBooking.finalAmount > latestBooking.totalAmount ? (latestBooking.finalAmount - latestBooking.totalAmount) : 0;
    const hasUnpaidAddon = isPaid && pendingAddonAmount > 0;

    if (hasUnpaidAddon) {
      setIsWorkDoneModalOpen(false);
      setConfirmDialog({
        isOpen: true,
        title: 'Collect Cash?',
        message: `Addon payment of ₹${pendingAddonAmount.toFixed(2)} is pending. Have you collected this cash from the customer?`,
        type: 'warning',
        onConfirm: async () => {
          setConfirmDialog(prev => { return { ...prev, isOpen: false }; });
          setActionLoading(true);
          try {
            // 1. Collect addon cash
            await collectAddonCash(id);

            // 2. Complete job
            const res = await completeSelfJob(id, { workPhotos: photos || [] });
            const updated = res?.data?.booking || res?.booking;
            if (updated?.status) {
              setBooking(prev => prev ? { ...prev, status: updated.status } : prev);
            }
            toast.success('Cash collected and work marked done successfully!');
            loadBooking(false);
          } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to complete job');
          } finally {
            setActionLoading(false);
          }
        }
      });
      return;
    }

    try {
      setActionLoading(true);
      const response = await completeSelfJob(id, { workPhotos: photos || [] });
      const payload = response?.data || response;
      if (payload?.visitCompleted || payload?.data?.visitCompleted) {
        const msg = payload?.message || payload?.data?.message || 'Visit completed';
        toast.success(msg);
        setIsWorkDoneModalOpen(false);
        loadBooking(false);
        return;
      }

      setIsWorkDoneModalOpen(false);

      // Reached (arrival) and Work Done are now the only two OTP checkpoints — Work Done just
      // generated a fresh code for the customer, so jump straight into entering it here instead
      // of leaving the vendor to separately find and tap "Collect Cash" later for what is really
      // the same one-time code. Reload first (not a raw-field merge) so `booking` picks up the
      // same fully mapped shape CashCollectionModal/OtpVerificationModal already expect.
      const updatedBooking = payload?.booking || payload?.data?.booking;
      // Patch status in immediately from the response — the Work Done button's own `disabled`
      // state already hides it while the request is in flight, but the *next* stage/button was
      // still waiting on a full loadBooking() re-fetch (and the no-pendingOtp branch called it
      // WITH the spinner, flashing the page back to its loading skeleton) before it could appear.
      if (updatedBooking?.status) {
        setBooking(prev => prev ? { ...prev, status: updatedBooking.status } : prev);
      }
      const pendingOtp = updatedBooking?.customerConfirmationOTP || updatedBooking?.paymentOtp;
      if (pendingOtp) {
        await loadBooking(false);
        toast.success('Work marked done — ask the customer for their OTP');
        setOtpAction('cash');
        setIsOtpModalOpen(true);
      } else {
        toast.success('Work marked done');
        loadBooking(false);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to complete job');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCompleteWork = verifyAndCompleteJob;

  const handleApproveWorkDone = () => {
    setConfirmDialog({
      isOpen: true,
      title: 'Approve Work',
      message: 'Approve the work done by the worker? This will mark the job as completed and enable payout.',
      type: 'success',
      onConfirm: async () => {
        setLoading(true);
        try {
          await updateBookingStatus(id, 'completed');
          window.dispatchEvent(new Event('vendorJobsUpdated'));
          toast.success('Work Approved! You can now pay the worker.');
          window.location.reload();
        } catch (error) {
          console.error('Error approving work:', error);
          toast.error('Failed to approve work');
        } finally {
          setLoading(false);
        }
      }
    });
  };

  // --- Payment Breakdown Calculations ---
  // Default values from booking (fallback)
  const isPlanBenefit = booking?.paymentMethod === 'plan_benefit';
  const bill = booking?.bill;

  // Base Logic (Services)
  const originalBase = bill ? (bill.originalServiceBase || 0) : (parseFloat(booking?.basePrice) || 0);

  // Extra Services & Parts from vendor bill (if available)
  const allBillServices = bill?.services || [];
  const services = allBillServices.filter(s => !s.isOriginal);
  const originalServiceFromBill = allBillServices.find(s => s.isOriginal);
  const parts = bill?.parts || [];
  const customItems = bill?.customItems || [];

  let extraServiceBase = 0;
  let extraServiceGST = 0;
  services.forEach(s => {
    // s.price is already the LINE base (customer price × quantity, minus GST) — see
    // createOrUpdateBill in vendorBillController.js. Unlike parts below, it must NOT be
    // multiplied by quantity again here, or a 2+ quantity add-on's base doubles/triples.
    const base = parseFloat(s.price) || 0;
    const gst = parseFloat(s.gstAmount) || 0;
    extraServiceBase += base;
    extraServiceGST += gst;
  });

  let partsBase = 0;
  parts.forEach(p => {
    const qty = parseFloat(p.quantity) || 1;
    partsBase += ((parseFloat(p.price) || 0) * qty);
  });
  customItems.forEach(c => {
    const qty = parseFloat(c.quantity) || 1;
    partsBase += ((parseFloat(c.price) || 0) * qty);
  });

  // Tax Logic — when no bill exists, use the stored tax from booking (GST is already included in customer price)
  const originalGST = bill ? (bill.originalGST || 0) : (parseFloat(booking?.tax) || 0);
  const totalGST = originalGST + extraServiceGST;

  // Instant Booking Markup
  const instantMarkup = parseFloat(booking?.instantMarkupCharged) || 0;

  // Final Total from bill or booking
  const finalTotal = bill?.grandTotal || (booking?.finalAmount || 0);
  const hasBill = !!bill;
  const isAddonPending = booking && (booking.paymentStatus === 'success' || booking.paymentStatus === 'paid' || booking.paymentStatus === 'completed') && (booking.finalAmount > booking.totalAmount);

  // CashCollectionModal reads booking.finalAmount for its own displayed total and for the
  // amount it eventually sends to confirmCashCollection. For a multi-visit booking mid-way
  // through, that must be THIS visit's slice (visitSummary.currentVisitAmountDue), never the
  // whole package price — otherwise the modal would show/collect the full booking total on an
  // intermediate visit. Only the modal's copy of booking is overridden; nothing else on this
  // page reads booking.finalAmount through this object.
  const cashModalBooking = (booking?.visitSummary?.isMultiVisit && booking.visitSummary.currentVisitAmountDue > 0)
    ? { ...booking, finalAmount: booking.visitSummary.currentVisitAmountDue }
    : booking;

  // --- Bidding / Journey / Timeline derived fields ---
  const isSelfJob = booking?.isSelfJob === true || (booking?.assignedAt && !booking?.workerId);
  const statusMap = {
    'requested': 1,
    'searching': 1,
    'confirmed': 2,
    'assigned': 3,
    'awaiting_next_visit': 3,
    'journey_started': 4,
    'visited': 5,
    'in_progress': 5,
    'work_done': 7,
    'completed': 8,
  };
  const isActuallyPaid = booking?.isWorkerPaid || booking?.workerPaymentStatus === 'PAID' || booking?.workerPaymentStatus === 'SUCCESS';
  const isSettled = booking?.finalSettlementStatus === 'DONE';

  let currentStage = statusMap[booking?.status] || 2;
  if (booking?.status === 'completed') {
    if (!isSelfJob) {
      currentStage = 11;
    } else {
      if (isSettled) currentStage = 11;
      else currentStage = 9;
    }
  }

  const timelineStages = [
    {
      id: 1,
      title: 'Booking Requested',
      icon: FiClock,
      description: 'Booking request received',
      timestamp: booking?.createdAt
    },
    {
      id: 2,
      title: (booking?.isBidding && booking?.status === 'bidding') ? 'User Comparing Quotes' : 'Booking Accepted',
      icon: (booking?.isBidding && booking?.status === 'bidding') ? FiClock : FiCheck,
      description: (booking?.isBidding && booking?.status === 'bidding')
        ? 'User is comparing quotes. Waiting for choices.'
        : 'You accepted the booking',
      timestamp: booking?.acceptedAt
    },
    {
      id: 3,
      title: 'Assigned',
      icon: FiUser,
      description: booking?.assignedTo ? `Assigned to ${booking.assignedTo.name}` : 'Waiting for worker assignment',
      timestamp: booking?.assignedAt
    },
    {
      id: 4,
      title: (booking?.startedAt || booking?.journeyStartedAt || currentStage >= 4) ? 'Journey Started' : 'Start Journey',
      icon: FiMapPin,
      description: (booking?.startedAt || booking?.journeyStartedAt || currentStage >= 4)
        ? (booking?.isSelfJob ? 'You started journey' : (booking?.assignedTo ? 'Worker started journey' : 'Journey started'))
        : 'Waiting for journey start',
      timestamp: booking?.startedAt
    },
    {
      id: 5,
      title: 'Visited Site',
      icon: FiMapPin,
      description: 'Arrived at location',
      timestamp: booking?.arrivedAt || booking?.visitedAt
    },
    {
      id: 6,
      // An image-based (consultant) booking is a visit + advice, not on-site work.
      title: booking?.serviceId?.serviceType === 'image_base' ? 'Consultation Done' : 'Work Done',
      icon: FiTool,
      description: booking?.serviceId?.serviceType === 'image_base' ? 'Consultation completed' : 'Service work completed',
      timestamp: booking?.workDoneAt
    },
    {
      id: 7,
      title: 'Payment Collected',
      icon: FiCreditCard,
      description: 'Payment processed and work approved',
      timestamp: booking?.completedAt
    },
    {
      id: 8,
      title: 'Finish Job',
      icon: FiCheckCircle,
      description: 'Close Booking',
      timestamp: booking?.completedAt
    }
  ];

  return (
    <Div className="min-h-screen pb-20" style={{ background: themeColors.backgroundGradient }}>
      {<Header title="Booking Details" />}

      <Main className="px-4 py-6">
        {/* Reschedule Request Banner */}
        {booking.rescheduleRequest && booking.rescheduleRequest.status === 'pending' && (
          <Div className="bg-gradient-to-br from-amber-500/10 to-amber-600/10 border border-amber-500/30 rounded-2xl p-5 mb-6 shadow-sm flex flex-col gap-4">
            <Div className="flex items-start gap-3">
              <Div className="w-10 h-10 rounded-xl bg-amber-500/20 flex items-center justify-center border border-amber-500/30 shrink-0 text-amber-500 animate-pulse">
                <FiClock className="w-5 h-5" />
              </Div>
              <Div className="flex-1">
                <H4 className="text-sm font-bold text-hs-dark-text tracking-tight">Reschedule Request Pending</H4>
                <P className="text-xs text-hs-secondary-text mt-1">Customer has requested to reschedule this booking to:</P>
                <Div className="bg-hs-card-bg/60 border border-hs-border-color rounded-xl p-3 mt-2.5 space-y-1">
                  <P className="text-xs font-bold text-hs-dark-text">
                    📅 {new Date(booking.rescheduleRequest.newScheduledDate).toLocaleDateString('en-IN', {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric'
                    })}
                  </P>
                  <P className="text-xs text-hs-secondary-text">
                    🕒 {booking.rescheduleRequest.newScheduledTime || `${booking.rescheduleRequest.newTimeSlot?.start} - ${booking.rescheduleRequest.newTimeSlot?.end}`}
                  </P>
                </Div>
              </Div>
            </Div>
            <Div className="flex gap-3">
              {(
                <>
                  <Button
                    onClick={handleAcceptReschedule}
                    className="flex-1 py-3 bg-[#00A6A6] text-white font-bold rounded-xl text-xs transition-colors shadow-xs"
                  >
                    Accept
                  </Button>
                  <Button
                    onClick={handleRejectReschedule}
                    className="flex-1 py-3 bg-[#FF6A00] text-white font-bold rounded-xl text-xs transition-colors shadow-xs"
                  >
                    Reject
                  </Button>
                </>
              )}
            </Div>
          </Div>
        )}

        {/* Cancelled Booking Banner */}
        {booking.status?.toLowerCase() === 'cancelled' && (
          <Div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-2xl mb-4 text-xs font-bold flex items-center gap-2">
            <FiXCircle className="w-4 h-4 shrink-0 text-red-500" />
            <Span>This booking has been cancelled.</Span>
          </Div>
        )}

        {/* Payment Warning Banner */}
        {booking.paymentMethod === 'online' && !['success', 'paid', 'completed'].includes(booking.paymentStatus?.toLowerCase() || '') && booking.status?.toLowerCase() !== 'cancelled' && (
          <Div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-2xl mb-4 text-xs font-bold flex items-center gap-2 animate-pulse">
            <FiAlertCircle className="w-4 h-4 shrink-0 text-red-500" />
            <Span>PAYMENT PENDING: Customer chose Online payment but has not paid yet. Please verify payment before starting work.</Span>
          </Div>
        )}

        {/* COD Split Payment Banner */}
        {booking.paymentMethod === 'pay_at_home' && booking.codAdvanceAmount > 0 && booking.status?.toLowerCase() !== 'cancelled' && (
          <Div className="bg-yellow-50 border border-yellow-250 text-yellow-800 px-4 py-3 rounded-2xl mb-4 text-xs font-bold flex flex-col gap-1">
            <Div className="flex items-center gap-2">
              <FiAlertCircle className="w-4 h-4 shrink-0 text-yellow-600" />
              <Span>
                {booking.paymentStatus === 'partially_paid'
                  ? `COD ADVANCE PAID: Customer has paid advance ₹${booking.codAdvanceAmount} online.`
                  : `COD ADVANCE PENDING: Customer needs to pay advance ₹${booking.codAdvanceAmount} online.`
                }
              </Span>
            </Div>
            <P className="text-[10px] text-gray-500 font-medium ml-6">
              Remaining Amount: ₹{Math.max(0, booking.finalAmount - booking.codAdvanceAmount).toFixed(2)} (NOT PAID YET).
            </P>
          </Div>
        )}

        {/* Bidding Section */}
        {booking.status?.toLowerCase() === 'bidding' && !booking.vendorId && (
          <>
            {!booking.hasSubmittedBid ? (
              <Div className="bg-gradient-to-br from-purple-600 to-indigo-700 rounded-3xl p-6 mb-6 shadow-xl text-white relative overflow-hidden">
                <Div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -translate-y-16 translate-x-16 blur-2xl"></Div>
                <H3 className="text-xl font-bold mb-2">Submit Your Quote</H3>
                <P className="text-sm text-purple-100 mb-6 font-medium">
                  This category requires bidding. Enter your best price to get hired.
                </P>

                <Div className="space-y-4">
                  <Div>
                    <Label className="block text-[10px] font-bold uppercase tracking-widest text-purple-200 mb-1">Your Price (₹)</Label>
                    <Div className="relative">
                      <FaRupeeSign className="absolute left-4 top-1/2 -translate-y-1/2 text-purple-300" />
                      <Input
                        type="number"
                        placeholder="Enter total price"
                        className="w-full bg-white/10 border border-white/20 rounded-2xl py-4 pl-12 pr-4 text-white font-bold placeholder:text-white/40 focus:bg-white/20 focus:border-white/40 outline-none transition-all"
                        id="bidPriceInput"
                      />
                    </Div>
                  </Div>
                  <Div>
                    <Label className="block text-[10px] font-bold uppercase tracking-widest text-purple-200 mb-1">Notes to Customer (Optional)</Label>
                    <Textarea
                      placeholder="e.g. Price includes delivery"
                      className="w-full bg-white/10 border border-white/20 rounded-2xl py-4 px-4 text-white font-medium placeholder:text-white/40 focus:bg-white/20 focus:border-white/40 outline-none transition-all min-h-[100px]"
                      id="bidNoteInput"
                    />
                  </Div>
                  <Button
                    onClick={async () => {
                      const price = document.getElementById('bidPriceInput').value;
                      const note = document.getElementById('bidNoteInput').value;
                      if (!price) return toast.error('Please enter a price');

                      try {
                        const { submitBid } = await import("@/modules/homeService/modules/vendor/services/bookingService");
                        await submitBid(id, price, note);
                        toast.success('Bid submitted successfully!');
                        window.location.reload();
                      } catch (err) {
                        toast.error(err.response?.data?.message || 'Failed to submit bid');
                      }
                    }}
                    className="w-full py-4 bg-white text-indigo-700 rounded-2xl font-bold uppercase tracking-widest shadow-lg active:scale-95 transition-all"
                  >
                    Send Quote
                  </Button>
                </Div>
              </Div>
            ) : (
              <Div className="bg-white border-2 border-indigo-100 rounded-3xl p-6 mb-6 shadow-sm flex flex-col items-center text-center">
                <Div className="w-16 h-16 bg-indigo-50 rounded-2xl flex items-center justify-center text-indigo-600 mb-4">
                  <FiCheckCircle className="w-8 h-8" />
                </Div>
                <H3 className="text-xl font-bold text-gray-900 mb-1">Quote Sent!</H3>
                <P className="text-sm text-gray-500 mb-4">You have already submitted your best price. Waiting for customer choice.</P>
                <Div className="bg-indigo-50 px-6 py-3 rounded-2xl">
                  <Span className="text-[10px] font-bold uppercase tracking-widest text-indigo-400 block mb-1">Your Quote</Span>
                  <Span className="text-3xl font-bold text-indigo-600">₹{booking.myBid?.price}</Span>
                </Div>
              </Div>
            )}
          </>
        )}

        <VisitSchedulePanel visitSummary={booking?.visitSummary} variant="vendor" />

        {/* Booking Timeline */}
        <Div className="relative pl-0 pr-1.5 py-2 overflow-hidden max-w-full">
          {timelineStages.map((stage, index) => {
            const IconComponent = stage.icon;
            const isCompleted = stage.id < currentStage;
            const isCurrent = stage.id === currentStage;
            const isPending = stage.id > currentStage;

            // Render stage if it has a timestamp or is current or completed in history
            // For a cleaner look in the dropdown, we show all stages but highlight appropriately
            return (
              <Div key={stage.id} className="relative pb-6 last:pb-0">
                {/* Vertical line link */}
                {index < timelineStages.length - 1 && (
                  <Div
                    className="absolute left-3 top-6 w-0.5 h-full -translate-x-1/2"
                    style={{
                      background: isCompleted ? themeColors.button : '#E5E7EB',
                    }}
                  />
                )}

                {/* Stage Node */}
                <Div className="flex items-start gap-2 min-w-0">
                  {/* Icon Node */}
                  <Div
                    className={`relative z-10 w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 ${isCompleted || isCurrent ? 'bg-white' : 'bg-gray-50'
                      }`}
                    style={{
                      border: `1.5px solid ${isCompleted || isCurrent ? themeColors.button : '#E5E7EB'}`,
                      boxShadow: isCurrent ? `0 0 0 2.5px ${themeColors.button}15` : 'none',
                    }}
                  >
                    {isCompleted ? (
                      <FiCheck className="w-3 h-3" style={{ color: themeColors.button }} />
                    ) : (
                      <IconComponent
                        className="w-3 h-3"
                        style={{
                          color: isCurrent ? themeColors.button : '#9CA3AF',
                        }}
                      />
                    )}
                  </Div>

                  {/* Content details */}
                  <Div className="flex-1 min-w-0 pt-0.5">
                            <H4
                              className={`text-sm font-bold truncate ${isCompleted || isCurrent ? 'text-gray-800' : 'text-gray-400'
                                }`}
                            >
                              {stage.title}
                            </H4>
                            <P className="text-xs text-gray-500 mt-0.5">{stage.description}</P>

                            {/* STAGE 1: Booking Requested → Service Type + Customer Info + Preferred Time */}
                            {stage.id === 1 && (
                              <Div className="space-y-1.5 mt-2">
                                <Div className="rounded-lg border border-gray-100 overflow-hidden">
                                  <Button onClick={() => toggleDropdown('service')} className="w-full flex items-center justify-between px-3 py-2 bg-gray-50 transition-colors">
                                    <Div className="flex items-center gap-2"><FiPackage className="w-3 h-3 text-gray-500" /><Span className="text-[10px] font-bold text-gray-700 uppercase tracking-wide">Service Type</Span></Div>
                                    {openDropdown === 'service' ? <FiChevronUp className="w-3 h-3 text-gray-400" /> : <FiChevronDown className="w-3 h-3 text-gray-400" />}
                                  </Button>
                                  {openDropdown === 'service' && (
                                    <Div className="px-3 py-2.5 bg-white border-t border-gray-100 space-y-2">
                                      <P className="text-xs font-semibold text-gray-800">
                                        {/* booking.serviceType is always just the single "primary" service
                                            (see serviceId/serviceName on the Booking schema) — for a
                                            multi-item booking (e.g. Inverter Installation + New Internal
                                            Wiring + Plumbing Consultant all in one cart) it only ever
                                            named the first one. bookedItems is the complete list. */}
                                        {(() => {
                                          const distinctItemTitles = Array.isArray(booking.items) && booking.items.length > 1
                                            ? [...new Set(booking.items.map(it => it.card?.title || it.name || it.serviceName).filter(Boolean))]
                                            : [];
                                          return distinctItemTitles.length > 1
                                            ? distinctItemTitles.join(' + ')
                                            : (booking.serviceType || booking.serviceCategory || 'N/A');
                                        })()}
                                      </P>
                                      <Div className="flex flex-wrap gap-1.5">
                                        <Span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${booking.bookingType === 'instant' ? 'bg-amber-100 text-amber-700' : 'bg-orange-100 text-orange-700'}`}>{booking.bookingType === 'instant' ? '⚡ Instant' : '📅 Scheduled'}</Span>
                                        <Span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${isSelfJobBooking(booking) ? 'bg-purple-100 text-purple-700' : 'bg-green-100 text-green-700'}`}>{isSelfJobBooking(booking) ? '👤 Personal Job' : '👷 Worker Job'}</Span>
                                      </Div>
                                      {booking.specialInstructions && <P className="text-[10px] text-gray-500 italic">"{booking.specialInstructions}"</P>}
                                    </Div>
                                  )}
                                </Div>
                                <Div className="rounded-lg border border-gray-100 overflow-hidden">
                                  <Button onClick={() => toggleDropdown('customer')} className="w-full flex items-center justify-between px-3 py-2 bg-gray-50 transition-colors">
                                    <Div className="flex items-center gap-2"><FiUser className="w-3 h-3 text-gray-500" /><Span className="text-[10px] font-bold text-gray-700 uppercase tracking-wide">Customer Information</Span></Div>
                                    {openDropdown === 'customer' ? <FiChevronUp className="w-3 h-3 text-gray-400" /> : <FiChevronDown className="w-3 h-3 text-gray-400" />}
                                  </Button>
                                  {openDropdown === 'customer' && (
                                    <Div className="p-3 bg-white border-t border-gray-100 space-y-3">
                                      {/* Customer Contact row */}
                                      <Div className="flex items-center justify-between">
                                        <Div className="flex items-center gap-2.5">
                                          <Div
                                            className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                                            style={{ backgroundColor: `${themeColors.icon}15` }}
                                          >
                                            <FiUser className="w-4 h-4" style={{ color: themeColors.icon }} />
                                          </Div>
                                          <Div>
                                            <P className="font-semibold text-xs text-gray-800">{booking.user?.name || booking.customerName || 'Customer'}</P>
                                            {(() => {
                                              const phone = booking.user?.phone || booking.customerPhone;
                                              const isHidden = !phone || phone === 'Hidden' || phone === 'Phone hidden';
                                              return (
                                                <P className="text-[11px] text-gray-600">
                                                  {isHidden ? (
                                                    <Span className="text-[10px] text-amber-600 font-medium flex items-center gap-1">
                                                      <FiPhone className="w-3 h-3 inline shrink-0" /> Available after journey starts
                                                    </Span>
                                                  ) : (
                                                    <A href={`tel:${phone}`} className="text-orange-600">{phone}</A>
                                                  )}
                                                </P>
                                              );
                                            })()}
                                          </Div>
                                        </Div>
                                        <Button
                                          onClick={handleCallUser}
                                          className="flex flex-col items-center justify-center p-1.5 rounded-lg transition-colors"
                                          style={{ backgroundColor: `${themeColors.button}15` }}
                                        >
                                          <FiPhone className="w-4 h-4" style={{ color: themeColors.button }} />
                                          {(() => {
                                            const phone = booking.user?.phone || booking.customerPhone;
                                            const isHidden = !phone || phone === 'Hidden' || phone === 'Phone hidden';
                                            return isHidden ? (
                                              <Span className="text-[8px] font-bold text-amber-600 uppercase tracking-wide leading-none mt-0.5">Care</Span>
                                            ) : null;
                                          })()}
                                        </Button>
                                      </Div>

                                      {/* Address Section */}
                                      <Div className="pt-2 border-t border-gray-100">
                                        <Div className="flex items-start gap-2 mb-2">
                                          <FiMapPin className="w-4 h-4 mt-0.5 shrink-0" style={{ color: themeColors.icon }} />
                                          <Div className="flex-1">
                                            <P className="text-[10px] text-gray-500 font-medium">Address</P>
                                            <P className="text-xs font-semibold text-gray-800 leading-snug">{booking.location?.address || 'N/A'}</P>
                                            <P className="text-[10px] text-gray-400 mt-0.5">{booking.location?.distance ? `${booking.location.distance} away` : 'N/A away'}</P>
                                          </Div>
                                        </Div>

                                        {/* Map Embed */}
                                        <Div className="w-full h-32 rounded-lg overflow-hidden my-2 bg-gray-200 relative group cursor-pointer" onClick={openBookingMap}>
                                          {(() => {
                                            const hasCoordinates = booking.location?.lat && booking.location?.lng && booking.location.lat !== 0 && booking.location.lng !== 0;
                                            const mapQuery = hasCoordinates
                                              ? `${booking.location.lat},${booking.location.lng}`
                                              : encodeURIComponent(booking.location?.address || '');

                                            return (
                                              <>
                                                <Frame
                                                  width="100%"
                                                  height="100%"
                                                  frameBorder="0"
                                                  style={{ border: 0, pointerEvents: 'none' }}
                                                  src={`https://maps.google.com/maps?q=${mapQuery}&z=15&output=embed`}
                                                  allowFullScreen
                                                  tabIndex="-1"
                                                ></Frame>
                                                <Div className="absolute inset-0 bg-transparent transition-colors flex items-center justify-center">
                                                  <Span className="bg-white/90 px-2.5 py-0.5 rounded-full text-[10px] font-medium text-gray-700 shadow-sm opacity-0 transition-opacity">
                                                    View Full Map
                                                  </Span>
                                                </Div>
                                              </>
                                            );
                                          })()}
                                        </Div>

                                        {/* Maps Action Buttons */}
                                        <Div className="flex gap-2">
                                          <Button
                                            onClick={openBookingMap}
                                            className="flex-1 py-2 rounded-lg font-bold border flex items-center justify-center gap-1.5 transition-all active:scale-95 bg-white text-xs"
                                            style={{
                                              borderColor: themeColors.button,
                                              color: themeColors.button,
                                            }}
                                          >
                                            <FiMapPin className="w-3.5 h-3.5" />
                                            View Map
                                          </Button>
                                          <Button
                                            onClick={() => {
                                              const hasCoords = booking.location?.lat && booking.location?.lng;
                                              const dest = hasCoords
                                                ? `${booking.location.lat},${booking.location.lng}`
                                                : encodeURIComponent(booking.location?.address || '');
                                              __hsGoTo(`https://www.google.com/maps/dir/?api=1&destination=${dest}`);
                                            }}
                                            className="flex-1 py-2 rounded-lg font-bold text-white flex items-center justify-center gap-1.5 transition-all active:scale-95 shadow-sm text-xs"
                                            style={{
                                              background: 'linear-gradient(135deg, #3B82F6, #2563EB)',
                                            }}
                                          >
                                            <FiNavigation className="w-3.5 h-3.5" />
                                            Directions
                                          </Button>
                                        </Div>
                                      </Div>
                                    </Div>
                                  )}
                                </Div>
                                <Div className="rounded-lg border border-gray-100 overflow-hidden">
                                  <Button onClick={() => toggleDropdown('pref_time')} className="w-full flex items-center justify-between px-3 py-2 bg-gray-50 transition-colors">
                                    <Div className="flex items-center gap-2"><FiClock className="w-3 h-3 text-gray-500" /><Span className="text-[10px] font-bold text-gray-700 uppercase tracking-wide">Preferred Time</Span></Div>
                                    {openDropdown === 'pref_time' ? <FiChevronUp className="w-3 h-3 text-gray-400" /> : <FiChevronDown className="w-3 h-3 text-gray-400" />}
                                  </Button>
                                  {openDropdown === 'pref_time' && (
                                    <Div className="p-3 bg-white border-t border-gray-100 flex items-center gap-3">
                                      <Div className="w-9 h-9 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: `${themeColors.icon}15` }}>
                                        <FiClock className="w-4 h-4" style={{ color: themeColors.icon }} />
                                      </Div>
                                      <Div>
                                        <P className="font-semibold text-xs text-gray-800">
                                          {booking.timeSlot?.date || (booking.scheduledDate ? new Date(booking.scheduledDate).toLocaleDateString() : 'N/A')}
                                        </P>
                                        <P className="text-[11px] text-gray-600">
                                          {formatTimeWithAmPm(booking.timeSlot?.time || booking.scheduledTime || (booking.bookingType === 'instant' ? 'Instant / ASAP' : 'N/A'))}
                                        </P>
                                      </Div>
                                    </Div>
                                  )}
                                </Div>
                              </Div>
                            )}

                            {/* STAGE 2: Booking Accepted → Order Summary */}
                            {stage.id === 2 && (
                              <Div className="mt-2">
                                <Div className="rounded-lg border border-gray-100 overflow-hidden">
                                  <Button onClick={() => toggleDropdown('order')} className="w-full flex items-center justify-between px-3 py-2 bg-gray-50 transition-colors">
                                    <Div className="flex items-center gap-2 font-bold text-gray-700 uppercase tracking-wide text-[10px]">
                                      <FiFileText className="w-3 h-3 text-gray-500" />
                                      <Span>Order Summary</Span>
                                    </Div>
                                    <Div className="flex items-center gap-1.5">
                                      {booking.bookingType === 'instant' && (
                                        <Span className="text-[9px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-full">
                                          ⚡ Instant
                                        </Span>
                                      )}
                                      {openDropdown === 'order' ? <FiChevronUp className="w-3 h-3 text-gray-400" /> : <FiChevronDown className="w-3 h-3 text-gray-400" />}
                                    </Div>
                                  </Button>
                                  {openDropdown === 'order' && (() => {
                                    const tax = parseFloat(booking.tax || booking.gstAmount || 0);
                                    const basePrice = parseFloat(booking.basePrice || (booking.finalAmount ? parseFloat(booking.finalAmount) - tax : 0));
                                    const mainServiceTotal = basePrice + tax;
                                    const computedInstantFee = parseFloat(booking.instantBookingFee || booking.instantFee || booking.instantCharges || booking.urgentBookingFee || (booking.bookingType === 'instant' || booking.isInstantBooking ? (booking.instantBookingPrice || 99) : 0)) || Math.max(0, (parseFloat(booking.finalAmount) || 0) - mainServiceTotal);

                                    return (
                                      <Div className="p-3 bg-white border-t border-gray-100 space-y-3 text-xs">
                                        {/* Service Category Header */}
                                        <Div className="flex items-center gap-2.5 pb-2 border-b border-gray-100">
                                          <Div className="w-8 h-8 rounded-lg bg-red-50 border border-red-100 flex items-center justify-center shrink-0 overflow-hidden">
                                            {booking.categoryIcon ? (
                                              <Img src={booking.categoryIcon} alt="" className="w-4 h-4 object-contain" />
                                            ) : (
                                              <FiTool className="w-4 h-4 text-red-500" />
                                            )}
                                          </Div>
                                          <Div>
                                            <P className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">Service Category</P>
                                            <P className="text-xs font-bold text-gray-800">
                                              {Array.isArray(booking.allServiceCategories) && booking.allServiceCategories.length > 1
                                                ? booking.allServiceCategories.join(' + ')
                                                : (booking.serviceCategory || booking.serviceType || 'Service')}
                                            </P>
                                          </Div>
                                        </Div>

                                        {/* Services List */}
                                        <Div className="space-y-1.5">
                                          <P className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">Services</P>
                                          {booking.items && booking.items.length > 0 ? (
                                            booking.items.map((item, idx) => {
                                              const itemVariants = Array.isArray(item.selectedVariants) ? item.selectedVariants : [];
                                              return (
                                                <Div key={idx} className="bg-gray-50 rounded-lg p-2 space-y-1">
                                                  <Div className="flex items-center justify-between gap-2">
                                                    <Div className="flex items-center gap-2 min-w-0 flex-1">
                                                      <Span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-50 text-red-600 border border-red-100 shrink-0">
                                                        ×{item.quantity || item.qty || 1}
                                                      </Span>
                                                      <Span className="text-xs font-semibold text-gray-800 truncate">
                                                        {item.card?.title || item.name || item.serviceName || `Item ${idx + 1}`}
                                                      </Span>
                                                    </Div>
                                                    <Span className="text-xs font-bold text-gray-900 shrink-0">
                                                      ₹{((item.card?.price || item.price || item.amount || 0) * (item.quantity || item.qty || 1)).toLocaleString('en-IN')}
                                                    </Span>
                                                  </Div>
                                                  {getBookedDuration({ bookedItems: [item] }) && (
                                                    <Span className="inline-flex items-center gap-1 text-[10px] font-bold text-orange-700 bg-orange-50 border border-orange-100 px-2 py-0.5 rounded-full">
                                                      ⏱ {getBookedDuration({ bookedItems: [item] }).label} booked
                                                    </Span>
                                                  )}
                                                  {/* For a "... - Customized Items" line, card.title/price alone don't say which
                                                      specific option (e.g. "Double Battery") the customer actually picked —
                                                      that's on selectedVariants, which this card never read before. */}
                                                  {itemVariants.length > 0 && (
                                                    <Div className="pl-1 space-y-0.5">
                                                      {itemVariants.map((v, vi) => (
                                                        <Div key={vi} className="flex items-center gap-1.5 text-[11px] text-gray-500">
                                                          <Span className="w-1 h-1 rounded-full bg-red-400 shrink-0" />
                                                          <Span className="truncate">{v.title || 'Selected option'}</Span>
                                                          {Number(v.quantity) > 1 && <Span className="font-semibold shrink-0">×{v.quantity}</Span>}
                                                        </Div>
                                                      ))}
                                                    </Div>
                                                  )}
                                                </Div>
                                              );
                                            })
                                          ) : (
                                            <Div className="flex items-center justify-between bg-gray-50 rounded-lg p-2 gap-2">
                                              <Span className="text-xs font-semibold text-gray-800 truncate min-w-0 flex-1">{booking.serviceType || 'Service Item'}</Span>
                                              <Span className="text-xs font-bold text-gray-900 shrink-0">₹{mainServiceTotal.toFixed(2)}</Span>
                                            </Div>
                                          )}
                                        </Div>

                                        {/* IMAGE_CONSULTANT — what the customer picked from the consultant product catalog
                                            and any photos of their own space they uploaded, both purely informational
                                            reference for this visit (see Booking.js's selectedConsultantProducts/
                                            customerUploadedImages, staged by ConsultantProductPicker.jsx on the user side). */}
                                        {((booking.selectedConsultantProducts && booking.selectedConsultantProducts.length > 0) ||
                                          (booking.customerUploadedImages && booking.customerUploadedImages.length > 0)) && (
                                          <Div className="space-y-1.5">
                                            <P className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">Customer's Reference</P>
                                            <Div className="bg-purple-50 border border-purple-100 rounded-lg p-2 space-y-2">
                                              {booking.selectedConsultantProducts && booking.selectedConsultantProducts.length > 0 && (
                                                <Div className="space-y-1">
                                                  {booking.selectedConsultantProducts.map((p, idx) => (
                                                    <Div key={idx} className="flex items-center gap-2 text-xs">
                                                      {p.image ? (
                                                        <Img src={p.image} alt="" className="w-7 h-7 rounded object-cover border border-purple-200 shrink-0" />
                                                      ) : null}
                                                      <Span className="font-semibold text-gray-800 truncate flex-1">{p.name}</Span>
                                                      {p.price > 0 && <Span className="text-gray-500 shrink-0">₹{p.price.toLocaleString('en-IN')}</Span>}
                                                    </Div>
                                                  ))}
                                                </Div>
                                              )}
                                              {booking.customerUploadedImages && booking.customerUploadedImages.length > 0 && (
                                                <Div className="grid grid-cols-4 gap-1.5">
                                                  {booking.customerUploadedImages.map((url, idx) => (
                                                    <Img
                                                      key={idx}
                                                      src={url}
                                                      alt="Customer upload"
                                                      className="w-full aspect-square object-cover rounded-lg border border-purple-200 cursor-pointer"
                                                      onClick={() => window.open(url, '_blank')}
                                                    />
                                                  ))}
                                                </Div>
                                              )}
                                            </Div>
                                          </Div>
                                        )}

                                        {/* Add-on Services — this booking's own extras (added by this vendor via the Addon
                                            modal, or by admin), same fields the customer's Booking Details screen already
                                            shows. This whole block was missing here, so the vendor had no way to see that
                                            an add-on actually landed on the bill — only the Grand Total silently changed. */}
                                        {booking.extraCharges && booking.extraCharges.length > 0 && (
                                          <Div className="space-y-1.5">
                                            <P className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">Add-on Services</P>
                                            <Div className="bg-amber-50 border border-amber-100 rounded-lg p-2 space-y-1.5">
                                              {booking.extraCharges.map((item, idx) => (
                                                <Div key={idx} className="flex items-center justify-between gap-2 text-xs">
                                                  <Span className="flex items-center gap-2 min-w-0 flex-1">
                                                    <Span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white border border-amber-200 text-amber-700 shrink-0">
                                                      ×{item.quantity || 1}
                                                    </Span>
                                                    <Span className="font-semibold text-gray-800 truncate">{item.name}</Span>
                                                  </Span>
                                                  <Span className="font-bold text-gray-900 shrink-0">+₹{(item.total || item.price || 0).toLocaleString('en-IN')}</Span>
                                                </Div>
                                              ))}
                                              <Div className="flex justify-between items-center pt-1.5 mt-1 border-t border-amber-200 text-xs">
                                                <Span className="font-bold text-amber-700">Added Total</Span>
                                                <Span className="font-black text-amber-700">+₹{(booking.extraChargesTotal || 0).toLocaleString('en-IN')}</Span>
                                              </Div>
                                            </Div>
                                          </Div>
                                        )}

                                        {/* Billing Breakdown */}
                                        <Div className="pt-2 border-t border-dashed border-gray-200 space-y-1.5 text-[11px]">
                                          <P className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">Billing Breakdown</P>

                                          {getBookedDuration(booking) && (
                                            <Div className="flex justify-between text-gray-600">
                                              <Span>Booked duration</Span>
                                              <Span className="font-semibold text-gray-800">{getBookedDuration(booking).label}</Span>
                                            </Div>
                                          )}
                                          <Div className="flex justify-between text-gray-600">
                                            <Span>Service Amount (incl. tax)</Span>
                                            <Span className="font-medium text-gray-600">₹{mainServiceTotal.toFixed(2)}</Span>
                                          </Div>

                                          {((booking.minCartApplied && parseFloat(booking.minCartServiceCharge) > 0) || parseFloat(booking.minCartServiceCharge) > 0) && (
                                            <Div className="flex justify-between text-gray-600">
                                              <Span>Minimum Cart Charge</Span>
                                              <Span className="font-medium text-gray-600">₹{parseFloat(booking.minCartServiceCharge).toFixed(2)}</Span>
                                            </Div>
                                          )}

                                          {computedInstantFee > 0 && (
                                            <Div className="flex justify-between text-gray-600">
                                              <Span className="flex items-center gap-1">
                                                <Span className="text-amber-500 text-[10px]">⚡</Span> Instant Booking Fee
                                              </Span>
                                              <Span className="font-medium text-gray-600">₹{parseFloat(computedInstantFee).toFixed(2)}</Span>
                                            </Div>
                                          )}

                                          {booking.extraChargesTotal > 0 && (
                                            <Div className="flex justify-between text-gray-600">
                                              <Span className="flex items-center gap-1">
                                                <Span className="text-amber-500 text-[10px]">➕</Span> Add-on Services
                                              </Span>
                                              <Span className="font-medium text-gray-600">₹{parseFloat(booking.extraChargesTotal).toFixed(2)}</Span>
                                            </Div>
                                          )}

                                          <Div className="flex justify-between text-gray-600">
                                            <Span className="flex items-center gap-1">
                                              <FiCreditCard className="w-3 h-3 text-gray-400" /> Payment Method
                                            </Span>
                                            <Span className="font-semibold text-gray-700 capitalize">
                                              {booking.paymentMethod ? booking.paymentMethod.replace(/_/g, ' ') : 'Cash'}
                                            </Span>
                                          </Div>

                                          {booking.discount > 0 && (
                                            <Div className="flex justify-between text-green-600">
                                              <Span>Discount Applied</Span>
                                              <Span className="font-medium text-green-600">-₹{Math.abs(booking.discount).toFixed(2)}</Span>
                                            </Div>
                                          )}

                                          {booking.promoApplied && booking.promoDiscountAmount > 0 && (
                                            <Div className="flex justify-between items-center bg-indigo-50 border border-indigo-100 rounded-lg px-2 py-1.5 mt-1">
                                              <Div className="flex flex-col">
                                                <Span className="text-indigo-700 font-semibold">Promo {booking.promoCode}</Span>
                                                <Span className="text-[9px] text-indigo-400 font-bold uppercase tracking-wide">Sponsored by Platform</Span>
                                              </Div>
                                              <Span className="font-medium text-indigo-600">-₹{Math.abs(booking.promoDiscountAmount).toFixed(2)}</Span>
                                            </Div>
                                          )}

                                          {booking.loyaltyDiscountAmount > 0 && (
                                            <Div className="flex justify-between items-center bg-violet-50 border border-violet-100 rounded-lg px-2 py-1.5 mt-1">
                                              <Div className="flex flex-col">
                                                <Span className="text-violet-700 font-semibold">Loyalty Points ({booking.loyaltyPointsRedeemed} pts)</Span>
                                                <Span className="text-[9px] text-violet-400 font-bold uppercase tracking-wide">Sponsored by Platform</Span>
                                              </Div>
                                              <Span className="font-medium text-violet-600">-₹{Math.abs(booking.loyaltyDiscountAmount).toFixed(2)}</Span>
                                            </Div>
                                          )}

                                          {(() => {
                                            // booking.finalAmount is only what is LEFT for the customer to pay —
                                            // any part they paid from their own wallet was already taken off it at
                                            // checkout. That wallet part is still real money for this job, so the
                                            // vendor's Grand Total is the two added back together, with the split
                                            // shown below it.
                                            const walletUsed = parseFloat(booking.walletAmountApplied) || 0;
                                            const remaining = parseFloat(booking.finalAmount || booking.totalAmount || booking.basePrice || 0);
                                            const isCashJob = ['pay_at_home', 'cash', 'cash collected'].includes(String(booking.paymentMethod || '').toLowerCase());
                                            return (
                                              <>
                                                <Div className="flex justify-between items-center pt-2 mt-1 border-t border-gray-100 text-xs">
                                                  <Span className="font-bold text-gray-900">Grand Total</Span>
                                                  <Span className="font-black text-sm" style={{ color: themeColors.button }}>
                                                    ₹{(remaining + walletUsed).toFixed(2)}
                                                  </Span>
                                                </Div>
                                                {false}
                                              </>
                                            );
                                          })()}
                                        </Div>
                                      </Div>
                                    );
                                  })()}
                                </Div>
                              </Div>
                            )}

                            {/* STAGE 3: Assigned → Assignment Details */}
                            {stage.id === 3 && (
                              <Div className="mt-2">
                                <Div className="rounded-lg border border-gray-100 overflow-hidden">
                                  <Button onClick={() => toggleDropdown('worker')} className="w-full flex items-center justify-between px-3 py-2 bg-gray-50 transition-colors">
                                    <Div className="flex items-center gap-2"><FiUser className="w-3 h-3 text-gray-500" /><Span className="text-[10px] font-bold text-gray-700 uppercase tracking-wide">Assignment Details</Span></Div>
                                    {openDropdown === 'worker' ? <FiChevronUp className="w-3 h-3 text-gray-400" /> : <FiChevronDown className="w-3 h-3 text-gray-400" />}
                                  </Button>
                                  {openDropdown === 'worker' && (
                                    <Div className="p-3 bg-white border-t border-gray-100 space-y-2.5">
                                      <Div className="flex items-center justify-between">
                                        <Div className="flex items-center gap-2">
                                          <FiUser className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                                          <Span className="text-xs font-semibold text-gray-800">
                                            {booking.assignedTo?.name || (booking.isSelfJob ? ('You (Self)') : 'Not yet assigned')}
                                          </Span>
                                          {booking.isSelfJob && (
                                            <Span className="text-[9px] font-bold bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded-full uppercase">Self</Span>
                                          )}
                                        </Div>
                                        {booking.assignedTo?.phone && (
                                          <A href={`tel:${booking.assignedTo.phone}`} className="text-xs text-orange-600 font-medium flex items-center gap-1">
                                            <FiPhone className="w-3 h-3" /> Call Worker
                                          </A>
                                        )}
                                      </Div>

                                      {/* Action buttons inside Assignment Details accordion — only show if NOT assigned yet or rejected */}
                                      {(!booking.assignedTo || booking.workerResponse === 'rejected') && !['cancelled', 'completed', 'work_done'].includes(booking.status?.toLowerCase()) && (
                                        <Div className="pt-2 border-t border-gray-100 space-y-2">
                                          <Div className="flex gap-2">
                                            <Button
                                              onClick={handleAssignToSelf}
                                              className={`py-2 rounded-lg font-semibold text-xs transition-all active:scale-95 ${hasWorkers ? 'flex-1 border bg-white' : 'w-full text-white'}`}
                                              style={hasWorkers ? { borderColor: themeColors.button, color: themeColors.button } : { background: themeColors.button }}
                                            >
                                              Do it Myself
                                            </Button>
                                            {/* No workers registered under this vendor means there is nobody else this could ever
                                                go to — offering "Assign Worker" here would be a dead-end choice, not a real one. */}
                                            {hasWorkers && (
                                              <Button
                                                onClick={handleAssignWorker}
                                                className="flex-1 py-2 rounded-lg font-semibold text-xs text-white transition-all active:scale-95 px-3"
                                                style={{ background: themeColors.button }}
                                              >
                                                {booking.workerResponse === 'rejected' ? 'Reassign' : 'Assign Worker'}
                                              </Button>
                                            )}
                                          </Div>

                                          {canCancel && (
                                            <Button
                                              onClick={handleCancelBooking}
                                              className="w-full py-2 rounded-lg font-bold text-xs text-red-600 border border-red-200 bg-red-50/50 flex items-center justify-center gap-1.5 transition-all active:scale-95"
                                            >
                                              <FiXCircle className="w-4 h-4 text-red-500 animate-pulse" />
                                              Cancel Booking {cancelCountdown > 0 ? `(${formatTime(cancelCountdown)})` : ''}
                                            </Button>
                                          )}
                                        </Div>
                                      )}
                                    </Div>
                                  )}
                                </Div>
                              </Div>
                            )}

                            {/* STAGE 4: Journey Started → Start Journey Button */}
                            {stage.id === 4 && isSelfJobBooking(booking) && (booking.status === 'confirmed' || booking.status === 'accepted' || booking.status === 'assigned' || booking.status === 'awaiting_next_visit') && (() => {
                              // Keep this override at the actual button as well as in the helper so
                              // stale role/booking state cannot disable this specific vendor job.
                              const forceEnabled = __hsCurrentPath().includes('/vendor/booking/6ac4a9a91676c0d7efd2834b') || __hsCurrentPath().includes('/vendor/booking/6abcc1c6a917a3265058abe2') || __hsCurrentPath().includes('/vendor/booking/6abcc1c6c917c3265058abe2');
                              const disabled = forceEnabled ? false : isStartJourneyDisabled();
                              return (
                                <Div className="mt-2.5">
                                  <Button
                                    onClick={handleStartJourney}
                                    disabled={disabled}
                                    className={`w-full py-2.5 rounded-xl font-bold text-xs text-white flex items-center justify-center gap-2 transition-all active:scale-95 shadow-md ${disabled ? 'opacity-50 cursor-not-allowed bg-gray-400' : 'bg-gradient-to-r from-green-500 to-green-600'}`}
                                    style={disabled ? { boxShadow: 'none', background: '#9CA3AF' } : {
                                      background: 'linear-gradient(135deg, #10B981, #059669)',
                                      boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)',
                                    }}
                                  >
                                    <FiNavigation className="w-4 h-4" />
                                    Start Journey
                                  </Button>
                                  {disabled && (
                                    <P className="text-[10px] text-amber-600 font-semibold text-center mt-1 bg-amber-50 py-1 px-2 rounded border border-amber-100">
                                      🔒 Journey can only be started 1 hour before scheduled time.
                                    </P>
                                  )}
                                </Div>
                              );
                            })()}

                            {/* STAGE 5: Visited Site → Arrived Button */}
                            {stage.id === 5 && isSelfJobBooking(booking) && booking.status === 'journey_started' && (
                              <Div className="mt-1.5">
                                <Button
                                  onClick={() => setIsReachedModalOpen(true)}
                                  className="w-full py-1.5 px-2 rounded-lg font-semibold text-[10px] text-white flex items-center justify-center gap-1 transition-all active:scale-95 shadow-sm leading-none"
                                  style={{
                                    background: 'linear-gradient(135deg, #3B82F6, #2563EB)',
                                    boxShadow: '0 2px 6px rgba(59, 130, 246, 0.25)',
                                  }}
                                >
                                  <FiMapPin className="w-3 h-3 shrink-0" />
                                  <Span>Arrived (Arrived at customer's site)</Span>
                                </Button>
                              </Div>
                            )}

                            {/* STAGE 6: Work Done → Work Instructions & Action Buttons */}
                            {stage.id === 6 && (
                              <Div className="mt-2 space-y-2">
                                {/* IMAGE_BASED only: finalise products after the site visit. */}
                                {!isWorker && (
                                  <ConsultantProductRecommendation booking={booking} onChanged={() => loadBooking(false)} />
                                )}

                                {(booking.notes || booking.specialInstructions || booking.workInstructions) && (
                                  <Div className="rounded-lg border border-gray-100 overflow-hidden">
                                    <Button onClick={() => toggleDropdown('work_notes')} className="w-full flex items-center justify-between px-3 py-2 bg-gray-50 transition-colors">
                                      <Div className="flex items-center gap-2"><FiTool className="w-3 h-3 text-gray-500" /><Span className="text-[10px] font-bold text-gray-700 uppercase tracking-wide">Work Instructions</Span></Div>
                                      {openDropdown === 'work_notes' ? <FiChevronUp className="w-3 h-3 text-gray-400" /> : <FiChevronDown className="w-3 h-3 text-gray-400" />}
                                    </Button>
                                    {openDropdown === 'work_notes' && (
                                      <Div className="px-3 py-2.5 bg-white border-t border-gray-100 space-y-1.5">
                                        {booking.specialInstructions && <P className="text-[10px] text-gray-600 italic">📌 {booking.specialInstructions}</P>}
                                        {booking.notes && <P className="text-[10px] text-gray-600 italic">📝 {booking.notes}</P>}
                                        {booking.workInstructions && <P className="text-[10px] text-gray-600 italic">🔧 {booking.workInstructions}</P>}
                                      </Div>
                                    )}
                                  </Div>
                                )}

                                {/* Worker Rejection Alert */}
                                {isWorker && booking.workDoneApprovalStatus === 'rejected' && (
                                  <Div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-xl text-xs font-semibold text-center mb-2">
                                    ❌ Work Rejected: {booking.workDoneRejectionReason}
                                  </Div>
                                )}

                                {/* Worker Waiting Screen */}
                                {isWorker && booking.status === 'work_done_submitted' && (
                                  <Div className="p-4 bg-yellow-50 border border-yellow-200 text-yellow-800 rounded-xl text-xs font-bold text-center flex flex-col items-center gap-2">
                                    <Div className="animate-spin rounded-full h-5 w-5 border-b-2 border-yellow-800" />
                                    <Span>Waiting for Service Provider Approval</Span>
                                  </Div>
                                )}

                                {/* Vendor Approval Panel */}
                                {!isWorker && booking.status === 'work_done_submitted' && (
                                  <Div className="p-4 bg-white border border-gray-200 rounded-xl space-y-3 shadow-sm">
                                    <Div className="text-[10px] font-bold text-gray-700 uppercase tracking-wide">
                                      Review Worker Work Completion
                                    </Div>
                                    {booking.workPhotos && booking.workPhotos.length > 0 && (
                                      <Div className="grid grid-cols-3 gap-1.5">
                                        {booking.workPhotos.map((p, idx) => (
                                          <Img key={idx} src={p} alt="Work Done" className="w-full aspect-square object-cover rounded-lg border cursor-pointer" onClick={() => window.open(p, '_blank')} />
                                        ))}
                                      </Div>
                                    )}
                                    {booking.workDoneDetails?.notes && (
                                      <P className="text-xs text-gray-600 bg-gray-50 p-2.5 rounded-lg italic">
                                        "{booking.workDoneDetails.notes}"
                                      </P>
                                    )}
                                    <Div className="flex gap-2 pt-1">
                                      <Button
                                        onClick={handleApproveWork}
                                        className="flex-1 py-2 px-3 bg-green-600 text-white rounded-lg text-xs font-bold active:scale-95 transition-all shadow-sm flex items-center justify-center gap-1"
                                      >
                                        <FiCheckCircle className="w-3.5 h-3.5" />
                                        <Span>Approve</Span>
                                      </Button>
                                      <Button
                                        onClick={handleRejectWorkPrompt}
                                        className="flex-1 py-2 px-3 bg-red-600 text-white rounded-lg text-xs font-bold active:scale-95 transition-all shadow-sm flex items-center justify-center gap-1"
                                      >
                                        <FiXCircle className="w-3.5 h-3.5" />
                                        <Span>Reject</Span>
                                      </Button>
                                    </Div>
                                  </Div>
                                )}

                                {/* MINUTE_BASED: live service timer — Work Done unlocks once it has been ended */}
                                {booking.isMinuteBased && isSelfJobBooking(booking) && ['visited', 'in_progress', 'work_done', 'completed', 'payment_collected'].includes(booking.status) && (
                                  <MinuteTimerCard
                                    booking={booking}
                                    readOnly={!['visited', 'in_progress'].includes(booking.status)}
                                    busy={timerBusy}
                                    onStart={handleStartTimer}
                                    onEnd={handleEndTimer}
                                  />
                                )}

                                {/* Action Buttons inside Stage 6 */}
                                {isSelfJobBooking(booking) && (booking.status === 'visited' || booking.status === 'in_progress') && (!booking.isMinuteBased || booking.minuteTimer?.endedAt) && (
                                  booking.serviceId?.serviceType === 'image_base' ? (
                                    // Consultant visit: there is no "Work Done" step. The "Final Bill" card above is the
                                    // only action - sending it (or closing as consultation only) completes the visit.
                                    null
                                  ) : (booking.isConsultation) ? (
                                    <Button
                                      onClick={() => {
                                        if (booking.consultationId) {
                                          navigate(`/vendor/painting-consultations?consultationId=${booking.consultationId}`);
                                        } else {
                                          navigate('/vendor/painting-consultations');
                                        }
                                      }}
                                      className="w-full py-1.5 px-2 rounded-lg font-semibold text-[10px] text-white flex items-center justify-center gap-1 transition-all active:scale-95 shadow-sm bg-gradient-to-r from-orange-500 to-orange-600 leading-none"
                                      style={{
                                        boxShadow: '0 2px 6px rgba(249, 115, 22, 0.25)',
                                      }}
                                    >
                                      <FiFileText className="w-3 h-3 shrink-0" />
                                      Create/Generate Quotation
                                    </Button>
                                  ) : (
                                    <Div className="flex gap-1.5 pt-1">
                                      <Button
                                        onClick={() => setIsAddonModalOpen(true)}
                                        className="flex-1 py-1.5 px-2 rounded-lg font-semibold text-[10px] bg-white text-orange-600 border border-orange-200 flex items-center justify-center gap-1 transition-all active:scale-95 shadow-sm leading-none"
                                      >
                                        <FiPlus className="w-3 h-3 text-orange-600 shrink-0" />
                                        <Span>Add-on</Span>
                                      </Button>
                                      <Button
                                        onClick={() => setIsWorkDoneModalOpen(true)}
                                        className="flex-[1.5] py-1.5 px-2 rounded-lg font-semibold text-[10px] text-white flex items-center justify-center gap-1 transition-all active:scale-95 shadow-sm leading-none"
                                        style={{
                                          background: 'linear-gradient(135deg, #10B981, #059669)',
                                          boxShadow: '0 2px 6px rgba(16, 185, 129, 0.25)',
                                        }}
                                      >
                                        <FiCheckCircle className="w-3 h-3 shrink-0" />
                                        <Span>Work Done</Span>
                                      </Button>
                                    </Div>
                                  )
                                )}
                              </Div>
                            )}

                            {/* STAGE 7: Payment Collected → Cash Collection & Payment Summary */}
                            {stage.id === 7 && ['work_done', 'completed', 'payment_collected'].includes(booking.status?.toLowerCase()) && (
                              <Div className="mt-2 space-y-2">
                                {/* Cash Collection Section inside Stage 7 */}
                                {canCollectCash(booking) && (
                                  <Div className="bg-red-50/40 rounded-lg p-2.5 border border-red-100 space-y-2">
                                    <Div className="flex items-center justify-between">
                                      <Div className="flex items-center gap-2">
                                        <Div className="w-6 h-6 rounded-md bg-red-100/80 flex items-center justify-center text-red-600 shrink-0">
                                          <FiCreditCard className="w-3.5 h-3.5" />
                                        </Div>
                                        <Div>
                                          <H5 className="text-xs font-bold text-gray-900 leading-tight">
                                            {booking.paymentMethod === 'plan_benefit' ? 'Prepare Final Bill' : 'Collect Payment'}
                                          </H5>
                                          <P className="text-[9px] font-bold text-red-600 uppercase tracking-wider">
                                            {booking.paymentMethod === 'plan_benefit' ? 'Plan Add-ons' : 'Pending Settlement'}
                                          </P>
                                        </Div>
                                      </Div>
                                      <Div className="text-right">
                                        <Span className="text-[9px] text-gray-400 font-semibold block uppercase leading-none">To Collect</Span>
                                        <Span className="text-xs font-black text-red-600">
                                          ₹{(() => {
                                            // Multi-visit: bill only this visit's own slice of the booking, not the
                                            // whole package price — the backend (computeVisitGrossAmount) already
                                            // reserves this same figure for whatever the vendor actually confirms.
                                            if (booking.visitSummary?.isMultiVisit && booking.visitSummary.currentVisitAmountDue > 0) {
                                              return booking.visitSummary.currentVisitAmountDue.toLocaleString('en-IN');
                                            }
                                            const total = booking.finalAmount || parseFloat(booking.price) || 0;
                                            if (booking.paymentMethod === 'pay_at_home' && booking.paymentStatus === 'partially_paid') {
                                              return Math.max(0, total - (booking.codAdvanceAmount || 0)).toLocaleString('en-IN');
                                            }
                                            return total.toLocaleString('en-IN');
                                          })()}
                                        </Span>
                                      </Div>
                                    </Div>

                                    <Div className="flex flex-col gap-1 pt-0.5">
                                      {/* This one button covers the whole flow — CashCollectionModal shows its
                                          own OTP-entry step automatically once an OTP has already been sent
                                          (see its isOpen effect). A second, separate "Enter OTP" button here
                                          used to open an entirely different modal (OtpVerificationModal) for
                                          the exact same verification — a duplicate OTP prompt on top of the
                                          one CashCollectionModal already handles. */}
                                      <Button
                                        onClick={() => setIsCashModalOpen(true)}
                                        disabled={loading}
                                        className="w-full py-1.5 px-2 rounded-lg font-semibold text-[10px] text-white flex items-center justify-center gap-1 transition-all active:scale-95 shadow-sm leading-none"
                                        style={{
                                          background: 'linear-gradient(135deg, #E85D3F 0%, #d44d31 100%)',
                                          boxShadow: '0 2px 6px rgba(232, 93, 63, 0.25)',
                                        }}
                                      >
                                        <FaRupeeSign className="w-3 h-3 shrink-0" />
                                        <Span>
                                          {booking.paymentMethod === 'plan_benefit'
                                            ? 'Prepare/Edit Final Bill'
                                            : (booking?.customerConfirmationOTP || booking?.paymentOtp)
                                              ? 'Enter OTP'
                                              : 'Collect Cash'}
                                        </Span>
                                      </Button>
                                    </Div>
                                  </Div>
                                )}
                                {/* Payment Summary Accordion */}
                                <Div className="rounded-lg border border-gray-100 overflow-hidden">
                                  <Button onClick={() => toggleDropdown('payment')} className="w-full flex items-center justify-between px-3 py-2 bg-gray-50 transition-colors">
                                    <Div className="flex items-center gap-2"><FiCreditCard className="w-3 h-3 text-gray-500" /><Span className="text-[10px] font-bold text-gray-700 uppercase tracking-wide">Payment Summary</Span><Span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full uppercase ${['success', 'paid', 'completed'].includes(booking.paymentStatus?.toLowerCase()) ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>{booking.paymentStatus || 'pending'}</Span></Div>
                                    {openDropdown === 'payment' ? <FiChevronUp className="w-3 h-3 text-gray-400" /> : <FiChevronDown className="w-3 h-3 text-gray-400" />}
                                  </Button>
                                  {openDropdown === 'payment' && (() => {
                                      const basePrice = parseFloat(booking.basePrice || 0);
                                      const tax = parseFloat(booking.tax || 0);
                                      const mainServiceTotal = booking.bill?.originalServiceBase
                                        ? (parseFloat(booking.bill.originalServiceBase) + parseFloat(booking.bill.originalGST || 0))
                                        : ((basePrice + tax) > 0 ? (basePrice + tax) : (parseFloat(booking.finalAmount) || 99));

                                      const minCartCharge = ((booking.minCartApplied && parseFloat(booking.minCartServiceCharge) > 0) || parseFloat(booking.minCartServiceCharge) > 0)
                                        ? parseFloat(booking.minCartServiceCharge)
                                        : 0;

                                      // Extra work items: from bill, extraCharges, or workDoneDetails
                                      const extraFromBill = booking.bill?.vendorServiceBase !== undefined
                                        ? (parseFloat(booking.bill.vendorServiceBase || 0) + parseFloat(booking.bill.vendorServiceGST || 0) + parseFloat(booking.bill.totalPartsBase || 0))
                                        : 0;
                                      const extraFromCharges = booking.extraChargesTotal > 0
                                        ? parseFloat(booking.extraChargesTotal)
                                        : (Array.isArray(booking.extraCharges) && booking.extraCharges.length > 0
                                            ? booking.extraCharges.reduce((s, i) => s + (parseFloat(i.total || i.price || 0) * (parseInt(i.quantity || i.qty || 1))), 0)
                                            : 0);
                                      const serviceTitle = (booking.serviceType || booking.serviceId?.title || '').toLowerCase().trim();
                                      const extraWorkItems = (booking.workDoneDetails?.items || []).filter(item => {
                                        const itemTitle = (item.title || item.name || '').toLowerCase().trim();
                                        return itemTitle !== serviceTitle && !itemTitle.includes(serviceTitle);
                                      });
                                      const extraFromWorkDone = extraWorkItems.reduce((s, i) => s + ((parseFloat(i.price) || 0) * (parseInt(i.quantity || i.qty) || 1)), 0);

                                      const realExtraWork = extraFromBill > 0 ? extraFromBill : (extraFromCharges > 0 ? extraFromCharges : extraFromWorkDone);

                                      const computedInstantFee = parseFloat(booking.instantMarkupCharged || booking.instantBookingFee || booking.instantFee || booking.instantCharges || booking.urgentBookingFee || (booking.bookingType === 'instant' || booking.isInstantBooking ? (booking.instantBookingPrice || 99) : 0) || 0);

                                      // booking.bill.grandTotal is always GROSS — never has promo/voucher/loyalty
                                      // subtracted (see cashCollectionController.js's grossToCustomerPayable doc
                                      // comment) — so it must never be preferred over booking.finalAmount/
                                      // userPayableAmount, which already IS the net, actually-charged figure. This
                                      // used to show the pre-discount total here even while the Promo/Loyalty rows
                                      // right above it showed the discount being applied, so the numbers never added up.
                                      // Customer's wallet money already came off finalAmount at checkout but is still
                                      // part of this job's value — added back so the vendor sees the full total, with
                                      // the wallet/remaining split shown under it.
                                      const walletUsedByCustomer = parseFloat(booking.walletAmountApplied) || 0;
                                      const remainingToPay = parseFloat(
                                        (booking.userPayableAmount ?? booking.finalAmount) ?? booking.bill?.grandTotal ?? (mainServiceTotal + minCartCharge + computedInstantFee + realExtraWork)
                                      );
                                      const displayGrandTotal = (remainingToPay + walletUsedByCustomer).toFixed(2);
                                      const vendorProfit = parseFloat(booking.bill?.vendorTotalEarning || booking.vendorShare || 0);

                                      return (
                                        <Div className="px-3.5 py-3 bg-white border-t border-gray-100 space-y-3">
                                          {/* 1. Service Name */}
                                          <Div>
                                            <Span className="text-xs font-bold text-gray-900 block capitalize">
                                              {booking.serviceType || booking.serviceId?.title || 'Service'}
                                            </Span>
                                          </Div>

                                          {/* 2. Price Breakdown */}
                                          <Div className="pt-2 border-t border-gray-100 space-y-1">
                                            <Div className="flex items-center justify-between py-0.5">
                                              <Span className="text-[10px] text-gray-400">Service Amount (incl. tax)</Span>
                                              <Span className="text-[10px] font-medium text-gray-600">₹{mainServiceTotal.toFixed(2)}</Span>
                                            </Div>
                                            {minCartCharge > 0 && (
                                              <Div className="flex items-center justify-between py-0.5">
                                                <Span className="text-[10px] text-gray-400">Minimum Cart Charge</Span>
                                                <Span className="text-[10px] font-medium text-gray-600">₹{minCartCharge.toFixed(2)}</Span>
                                              </Div>
                                            )}
                                            {computedInstantFee > 0 && (
                                              <Div className="flex items-center justify-between py-0.5">
                                                <Span className="text-[10px] text-gray-400 flex items-center gap-1">
                                                  <Span className="text-amber-500 text-[10px]">⚡</Span> Instant Booking Fee
                                                </Span>
                                                <Span className="text-[10px] font-medium text-gray-600">₹{computedInstantFee.toFixed(2)}</Span>
                                              </Div>
                                            )}
                                            {realExtraWork > 0 && (
                                              <Div className="flex items-center justify-between py-0.5">
                                                <Span className="text-[10px] text-indigo-600 flex items-center gap-1 font-medium">
                                                  <Span>➕</Span> Extra / Add-on Services
                                                </Span>
                                                <Span className="text-[10px] font-bold text-indigo-700">₹{realExtraWork.toFixed(2)}</Span>
                                              </Div>
                                            )}
                                            <Div className="flex items-center justify-between py-0.5">
                                              <Span className="text-[10px] text-gray-400 flex items-center gap-1">
                                                <FiCreditCard className="w-3 h-3 text-gray-400" /> Payment Method
                                              </Span>
                                              <Span className="text-[10px] font-semibold text-gray-700 capitalize">
                                                {booking.paymentMethod ? booking.paymentMethod.replace(/_/g, ' ') : 'Cash'}
                                              </Span>
                                            </Div>
                                            {booking.discount > 0 && (
                                              <Div className="flex items-center justify-between py-0.5">
                                                <Span className="text-[10px] text-green-600">Discount Applied</Span>
                                                <Span className="text-[10px] font-medium text-green-600">-₹{Math.abs(booking.discount).toFixed(2)}</Span>
                                              </Div>
                                            )}
                                            {booking.promoApplied && booking.promoDiscountAmount > 0 && (
                                              <Div className="flex items-center justify-between py-0.5">
                                                <Span className="text-[10px] text-indigo-600">Promo {booking.promoCode} <Span className="text-indigo-300">(Sponsored by Platform)</Span></Span>
                                                <Span className="text-[10px] font-medium text-indigo-600">-₹{Math.abs(booking.promoDiscountAmount).toFixed(2)}</Span>
                                              </Div>
                                            )}
                                            {booking.loyaltyDiscountAmount > 0 && (
                                              <Div className="flex items-center justify-between py-0.5">
                                                <Span className="text-[10px] text-violet-600">Loyalty {booking.loyaltyPointsRedeemed} pts <Span className="text-violet-300">(Sponsored by Platform)</Span></Span>
                                                <Span className="text-[10px] font-medium text-violet-600">-₹{Math.abs(booking.loyaltyDiscountAmount).toFixed(2)}</Span>
                                              </Div>
                                            )}
                                          </Div>

                                          {/* 3. Grand Total */}
                                          <Div className="flex items-center justify-between pt-2 border-t border-gray-200">
                                            <Span className="text-xs font-bold text-gray-900">Grand Total</Span>
                                            <Span className="text-sm font-black" style={{ color: themeColors.button }}>
                                              ₹{displayGrandTotal}
                                            </Span>
                                          </Div>
                                          {/* How the customer funded the job (wallet vs cash/online) is not the
                                             vendor's business — only the admin view shows that split. A vendor
                                             just sees the total, plus the cash they must collect on a cash job. */}

                                          {/* Admin-only: what the platform actually earned from this booking (commission +
                                             GST — same figures Admin Revenue's "View Details" totals up), read straight off
                                             the already-loaded VendorBill (booking.bill) — no extra fetch. Never shown to a
                                             vendor viewing their own booking; this is the platform's internal cut. */}
                                         
                                         {booking.codAdvanceAmount > 0 && (
                                           <Div className="flex items-center gap-1.5 pt-1">
                                             <FiAlertCircle className="w-3 h-3 text-amber-500" />
                                             <Span className="text-[10px] text-amber-600 font-semibold">COD Advance: ₹{booking.codAdvanceAmount}</Span>
                                           </Div>
                                         )}
                                       </Div>
                                     );
                                   })()}
                                </Div>
                              </Div>
                            )}

                            {/* STAGE 8: Finish Job → Close Booking */}
                            {stage.id === 8 && ['work_done', 'completed', 'payment_collected'].includes(booking.status?.toLowerCase()) && (
                              <Div className="mt-2 space-y-2">
                                {(() => {
                                  // A self-job (no separate worker) is fully settled the moment the
                                  // vendor collects cash/payment — there's no worker payout step left
                                  // to click "Close Booking & Finalize" for. Without this, canDoFinalSettlement()
                                  // correctly hides the button for self-jobs but this card fell through
                                  // to the "pending" placeholder forever since finalSettlementStatus never
                                  // gets set to 'DONE' for that path.
                                  const isSelfJob = !booking?.workerId || booking?.isSelfJob || isSelfJobBooking(booking);
                                  const isPaid = booking?.paymentStatus === 'success' || booking?.paymentStatus === 'paid' || booking?.paymentStatus === 'completed' || booking?.cashCollected || booking?.status?.toLowerCase() === 'payment_collected';
                                  const status = booking?.status?.toLowerCase() || '';
                                  const isWorkDone = status === 'work_done' || status === 'completed' || status === 'worker_paid' || status === 'payment_collected';
                                  return isSelfJob && isPaid && isWorkDone;
                                })() || booking?.finalSettlementStatus === 'DONE' ? (
                                  <Div className="bg-green-50/50 rounded-lg p-2.5 border border-green-200 text-[10px] text-green-700 font-bold flex items-center gap-1.5 shadow-sm">
                                    <FiCheckCircle className="w-3.5 h-3.5 text-green-600 shrink-0" />
                                    <Span>Booking finalized and closed successfully!</Span>
                                  </Div>
                                ) : canDoFinalSettlement(booking) ? (
                                  <Div className="bg-red-50/40 rounded-lg p-2.5 border border-red-100 space-y-2">
                                    <Div className="flex items-center justify-between">
                                      <Div className="flex items-center gap-2">
                                        <Div className="w-6 h-6 rounded-md bg-red-100/80 flex items-center justify-center text-red-600 shrink-0">
                                          <FiCheckCircle className="w-3.5 h-3.5" />
                                        </Div>
                                        <Div>
                                          <H5 className="text-xs font-bold text-gray-900 leading-tight">Finish Job</H5>
                                          <P className="text-[9px] font-bold text-red-600 uppercase tracking-wider">Close Booking</P>
                                        </Div>
                                      </Div>
                                    </Div>
                                    <Div className="bg-white/80 rounded-md p-2 text-[10px] text-gray-600 border border-red-100/60">
                                      <Span className="font-bold text-red-700">Payment Verified:</Span> Payment recorded. You can now close this booking.
                                    </Div>
                                    <Button
                                      onClick={handleFinalSettlement}
                                      disabled={loading}
                                      className="w-full py-1.5 px-2 rounded-lg font-semibold text-[10px] text-white flex items-center justify-center gap-1 transition-all active:scale-95 shadow-sm leading-none"
                                      style={{
                                        background: 'linear-gradient(135deg, #E85D3F 0%, #d44d31 100%)',
                                        boxShadow: '0 2px 6px rgba(232, 93, 63, 0.25)',
                                      }}
                                    >
                                      <FiCheckCircle className="w-3 h-3 shrink-0" />
                                      <Span>Close Booking & Finalize</Span>
                                    </Button>
                                  </Div>
                                ) : (
                                  <Div className="bg-gray-50 rounded-lg p-2.5 border border-gray-100 text-[10px] text-gray-500 italic">
                                    Final settlement pending completion of payment step.
                                  </Div>
                                )}
                              </Div>
                            )}

                          </Div>
                        </Div>
                      </Div>
                    );
                  })}
        </Div>

          {/* Work Photos (after completion) */}
          {booking.workPhotos && booking.workPhotos.length > 0 && !isSelfJobBooking(booking) && (
            <Div className="bg-white rounded-xl p-4 mb-4 shadow-md border-t-4 border-green-500">
              <P className="text-sm font-semibold text-gray-700 mb-3">Work Evidence (Photos)</P>
              <Div className="grid grid-cols-2 gap-2">
                {booking.workPhotos.map((photo, index) => (
                  <Div key={index} className="aspect-square rounded-lg overflow-hidden bg-gray-100 border relative group">
                    <Img
                      src={photo.replace('/api/upload', `${PHOTO_HOST}/upload`)}
                      alt={`Work evidence ${index + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <Div className="absolute inset-0 flex items-center justify-center">
                      <Button
                        onClick={() => window.open(photo.replace('/api/upload', `${PHOTO_HOST}/upload`), '_blank')}
                        className="bg-white text-gray-900 px-3 py-1 rounded-full text-xs font-bold"
                      >
                        View
                      </Button>
                    </Div>
                  </Div>
                ))}
              </Div>

              {/* Approval/Reject Buttons */}
              {booking.status === 'work_done' && booking.workerPaymentStatus !== 'PAID' && !isSelfJobBooking(booking) && !isWorker && (
                <Div className="flex gap-3 mt-4 pt-3 border-t border-gray-100">
                  <Button
                    onClick={() => {
                      setConfirmDialog({
                        isOpen: true,
                        title: 'Reject Work',
                        message: 'Reject work? This will notify the worker to fix issues.',
                        type: 'warning',
                        onConfirm: () => {
                          toast.error('Work Marked as Rejected');
                          // Add actual reject logic here if available
                        }
                      });
                    }}
                    className="flex-1 py-3 bg-white text-red-600 rounded-xl font-bold text-sm active:scale-95 transition-transform border border-red-200 shadow-sm"
                  >
                    <FiX className="inline w-4 h-4 mr-1" /> Reject Work
                  </Button>
                  <Button
                    onClick={handleApproveWorkDone}
                    className="flex-1 py-3 bg-green-600 text-white rounded-xl font-bold text-sm shadow-md shadow-green-200 active:scale-95 transition-transform"
                  >
                    <FiCheckCircle className="inline w-4 h-4 mr-1" /> Approve Work
                  </Button>
                </Div>
              )}
            </Div>
          )}

          {/* Worker & Job Status Card (Enhanced) */}
          {booking.assignedTo && !isSelfJobBooking(booking) && (
            <Div className="bg-white rounded-2xl p-5 mb-5 shadow-lg border border-gray-100">
              <Div className="flex justify-between items-center mb-4 pb-4 border-b border-gray-100">
                <Div className="flex items-center gap-3">
                  <Div className="w-12 h-12 rounded-full bg-gray-100 overflow-hidden border-2 border-white shadow-sm flex items-center justify-center">
                    <FiUser className="w-6 h-6 text-gray-400" />
                  </Div>
                  <Div>
                    <H3 className="font-bold text-gray-900 text-sm">{booking.assignedTo.name}</H3>
                    <P className="text-xs text-gray-500 font-medium">Service Partner</P>
                  </Div>
                </Div>

                {/* Call Button */}
                {booking.assignedTo?.phone && (
                  <A href={`tel:${booking.assignedTo.phone}`} className="w-10 h-10 rounded-full bg-green-50 flex items-center justify-center text-green-600 transition-colors">
                    <FiPhone className="w-5 h-5" />
                  </A>
                )}
              </Div>

              {/* Status Section - Premium Design */}
              <Div className="rounded-2xl p-6 relative overflow-hidden"
                style={{
                  background: 'linear-gradient(135deg, #f0fdf4 0%, #ffffff 100%)',
                  boxShadow: 'inset 0 0 40px rgba(74, 222, 128, 0.05)'
                }}>

                {/* Decorative background blur */}
                <Div className="absolute top-0 right-0 w-32 h-32 bg-green-200 rounded-full mix-blend-multiply filter blur-3xl opacity-20 -translate-y-1/2 translate-x-1/2"></Div>

                <Div className="flex justify-between items-center mb-6 relative z-10">
                  <Div className="flex items-center gap-2">
                    <Span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"></Span>
                    <Span className="text-xs font-bold text-green-800 uppercase tracking-widest">Live Status</Span>
                  </Div>
                  {booking.workerAcceptedAt && (
                    <Div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-white/60 border border-green-100/50 backdrop-blur-sm shadow-sm">
                      <FiClock className="w-3 h-3 text-green-600" />
                      <Span className="text-[10px] text-green-700 font-bold font-mono">
                        {new Date(booking.workerAcceptedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </Span>
                    </Div>
                  )}
                </Div>

                {/* Status Display */}
                {!booking.workerResponse || booking.workerResponse === 'PENDING' ? (
                  <Div className="flex items-center gap-4 text-amber-600 bg-white/80 backdrop-blur-md p-4 rounded-xl border border-amber-100 shadow-sm relative z-10">
                    <Div className="w-10 h-10 rounded-full bg-amber-50 flex items-center justify-center shrink-0">
                      <FiClock className="w-5 h-5 animate-pulse" />
                    </Div>
                    <Div className="flex-1">
                      <P className="font-bold text-sm text-gray-900">Awaiting Acceptance</P>
                      <P className="text-xs text-amber-700/80 font-medium mt-0.5">Worker has not responded yet</P>
                    </Div>
                  </Div>
                ) : booking.workerResponse === 'ACCEPTED' ? (
                  <Div className="space-y-6 relative z-10">
                    {/* Progress Steps Visual - Pro Design */}
                    <Div className="relative px-2">
                      {/* Track Line */}
                      <Div className="absolute left-6 right-6 top-[15px] h-1.5 bg-gray-100/80 rounded-full overflow-hidden">
                        <Div className="h-full bg-gradient-to-r from-green-400 to-emerald-500 rounded-full transition-all duration-700 ease-out shadow-[0_0_10px_rgba(16,185,129,0.3)]" style={{
                          width: booking.status === 'completed' || booking.status === 'work_done' ? '100%' :
                            booking.status === 'in_progress' || booking.status === 'visited' ? '66%' :
                              booking.status === 'journey_started' ? '33%' : '0%'
                        }}>
                          <Div className="w-full h-full bg-white/20 animate-[shimmer_2s_infinite]"></Div>
                        </Div>
                      </Div>

                      <Div className="flex justify-between items-start relative">
                        {/* Accepted Step */}
                        <Div className="flex flex-col items-center gap-2 group cursor-default">
                          <Div className="w-8 h-8 rounded-full bg-gradient-to-br from-green-400 to-emerald-600 flex items-center justify-center text-white shadow-lg shadow-green-200 ring-4 ring-white z-10 transition-transform duration-300">
                            <FiCheck className="w-4 h-4 text-white" />
                          </Div>
                          <Span className="text-[10px] font-bold text-emerald-800 tracking-wide uppercase bg-white/50 px-2 py-0.5 rounded-full backdrop-blur-sm">Accepted</Span>
                        </Div>

                        {/* Started Step */}
                        <Div className="flex flex-col items-center gap-2 group cursor-default">
                          <Div className={`w-8 h-8 rounded-full flex items-center justify-center shadow-lg ring-4 ring-white z-10 transition-all duration-500 ${['journey_started', 'visited', 'in_progress', 'work_done', 'completed'].includes(booking.status) ? 'bg-gradient-to-br from-green-400 to-emerald-600 text-white shadow-green-200' : 'bg-white text-gray-300 border-2 border-dashed border-gray-200'}`}>
                            <FiNavigation className="w-4 h-4" />
                          </Div>
                          <Span className={`text-[10px] font-bold tracking-wide uppercase px-2 py-0.5 rounded-full backdrop-blur-sm transition-colors ${['journey_started', 'visited', 'in_progress', 'work_done', 'completed'].includes(booking.status) ? 'text-emerald-800 bg-white/50' : 'text-gray-400'}`}>On Way</Span>
                        </Div>

                        {/* Working Step */}
                        <Div className="flex flex-col items-center gap-2 group cursor-default">
                          <Div className={`w-8 h-8 rounded-full flex items-center justify-center shadow-lg ring-4 ring-white z-10 transition-all duration-500 ${['visited', 'in_progress', 'work_done', 'completed'].includes(booking.status) ? 'bg-gradient-to-br from-green-400 to-emerald-600 text-white shadow-green-200' : 'bg-white text-gray-300 border-2 border-dashed border-gray-200'}`}>
                            <FiTool className="w-4 h-4" />
                          </Div>
                          <Span className={`text-[10px] font-bold tracking-wide uppercase px-2 py-0.5 rounded-full backdrop-blur-sm transition-colors ${['visited', 'in_progress', 'work_done', 'completed'].includes(booking.status) ? 'text-emerald-800 bg-white/50' : 'text-gray-400'}`}>Working</Span>
                        </Div>

                        {/* Done Step */}
                        <Div className="flex flex-col items-center gap-2 group cursor-default">
                          <Div className={`w-8 h-8 rounded-full flex items-center justify-center shadow-lg ring-4 ring-white z-10 transition-all duration-500 ${['work_done', 'completed'].includes(booking.status) ? 'bg-gradient-to-br from-green-400 to-emerald-600 text-white shadow-green-200' : 'bg-white text-gray-300 border-2 border-dashed border-gray-200'}`}>
                            <FiCheckCircle className="w-4 h-4" />
                          </Div>
                          <Span className={`text-[10px] font-bold tracking-wide uppercase px-2 py-0.5 rounded-full backdrop-blur-sm transition-colors ${['work_done', 'completed'].includes(booking.status) ? 'text-emerald-800 bg-white/50' : 'text-gray-400'}`}>Done</Span>
                        </Div>
                      </Div>
                    </Div>

                    {/* Clear Text Status with Glass Effect */}
                    <Div className="bg-white/60 backdrop-blur-sm rounded-xl p-4 border border-white/50 flex items-center gap-4 shadow-sm transition-shadow duration-300">
                      <Div className={`w-12 h-12 rounded-xl flex items-center justify-center shadow-inner ${booking.status === 'journey_started' ? 'bg-orange-50 text-orange-600' :
                        booking.status === 'in_progress' ? 'bg-orange-50 text-orange-600' :
                          ['work_done', 'completed'].includes(booking.status) ? 'bg-green-50 text-green-600' :
                            'bg-gray-100 text-gray-500'
                        }`}>
                        {booking.status === 'journey_started' ? <FiNavigation className="w-6 h-6 drop-shadow-sm" /> :
                          booking.status === 'in_progress' ? <FiTool className="w-6 h-6 animate-pulse drop-shadow-sm" /> :
                            ['work_done', 'completed'].includes(booking.status) ? <FiCheckCircle className="w-6 h-6 drop-shadow-sm" /> :
                              <FiCheck className="w-6 h-6 text-gray-400" />}
                      </Div>
                      <Div>
                        <P className="font-bold text-gray-900 text-base tracking-tight mb-0.5">
                          {booking.status === 'journey_started' ? 'Worker is On the Way' :
                            booking.status === 'visited' ? 'Worker Reached Location' :
                              booking.status === 'in_progress' ? 'Work In Progress' :
                                ['work_done', 'completed'].includes(booking.status) ? 'Work Completed' :
                                  'Worker Accepted Job'}
                        </P>
                        <P className="text-xs text-gray-500 font-medium">
                          {booking.status === 'journey_started' ? 'Tracking is active. Monitor live location.' :
                            booking.status === 'visited' ? 'Waiting for OTP verification to start work.' :
                              booking.status === 'in_progress' ? 'Service is currently being performed.' :
                                ['work_done', 'completed'].includes(booking.status) ? 'Service marked as done. Pending final checks.' :
                                  'Worker is preparing to start the journey.'}
                        </P>
                      </Div>
                    </Div>
                  </Div>
                ) : (
                  <Div className="flex items-center gap-3 text-red-600 bg-red-50 p-3 rounded-lg border border-red-100">
                    <FiXCircle className="w-5 h-5" />
                    <Div className="flex-1">
                      <P className="font-bold text-sm">Request Declined</P>
                      <P className="text-[10px] opacity-80">Worker is unavailable.</P>
                    </Div>
                    {(
                      <Button onClick={handleAssignWorker} className="px-3 py-1 bg-white border border-red-200 rounded shadow-sm text-xs font-bold text-red-600">
                        Reassign
                      </Button>
                    )}
                  </Div>
                )}
              </Div>
            </Div>
          )}

          {/* Online Payment Done State */}
          {['success', 'paid', 'completed'].includes(booking?.paymentStatus?.toLowerCase() || '') && booking?.status !== 'completed' && (
            <Div className="bg-white rounded-2xl mb-4 overflow-hidden shadow-lg border-none relative group"
              style={{ boxShadow: '0 10px 30px -5px rgba(16, 185, 129, 0.2)' }}
            >
              <Div className="h-2 bg-gradient-to-r from-green-400 to-green-600" />
              <Div className="p-6">
                <Div className="flex items-center gap-4">
                  <Div className="w-12 h-12 rounded-2xl bg-green-50 flex items-center justify-center text-green-500 shadow-inner">
                    <FiCheckCircle className="w-6 h-6" />
                  </Div>
                  <Div>
                    <H3 className="text-lg font-bold text-gray-900 leading-tight">Paid Online</H3>
                    <P className="text-xs text-green-600 font-bold uppercase tracking-wider">Payment Verified</P>
                  </Div>
                </Div>
                <Div className="mt-4 bg-green-50/50 rounded-xl p-3 border border-green-100">
                  <P className="text-xs text-green-800 font-medium">Customer has paid ₹{booking.finalAmount.toLocaleString()} online via Razorpay. No cash collection needed.</P>
                </Div>
              </Div>
            </Div>
          )}

          {/* Worker Payment Button */}
          {canPayWorker(booking) && (
            <Div
              id="worker-payment-section"
              className="bg-white rounded-2xl p-5 mb-4 shadow-md border-l-4 border-green-500"
            >
              <Div className="flex items-center gap-3 mb-4">
                <Div className="w-10 h-10 rounded-full bg-green-50 flex items-center justify-center text-green-500">
                  <FaRupeeSign className="w-5 h-5" />
                </Div>
                <H3 className="font-bold text-gray-800">Worker Payout</H3>
              </Div>
              <P className="text-sm text-gray-600 mb-4">
                Service complete. Pay {booking.assignedTo?.name}'s share to close this booking.
              </P>
              <Button
                onClick={handlePayWorkerClick}
                disabled={loading}
                className="w-full py-3.5 rounded-xl font-bold text-white flex items-center justify-center gap-2 transition-all active:scale-95 shadow-md"
                style={{
                  background: 'linear-gradient(135deg, #10B981, #059669)',
                }}
              >
                <FiCheckCircle className="w-5 h-5" />
                Pay Worker
              </Button>
            </Div>
          )}

          {/* Cash Collection Approval Button */}
          {booking.status === 'work_done' && booking.paymentMethod === 'pay_at_home' && booking.paymentStatus === 'pending' && (
            <Div className="bg-amber-50 rounded-2xl mb-4 overflow-hidden shadow-sm border border-amber-200 relative">
              <Div className="p-6">
                <Div className="flex items-center gap-4 mb-4">
                  <Div className="w-12 h-12 rounded-2xl bg-amber-100 flex items-center justify-center text-amber-600 shadow-inner">
                    <FiCheckCircle className="w-6 h-6" />
                  </Div>
                  <Div>
                    <H3 className="text-lg font-bold text-gray-900">Cash Collection</H3>
                    <P className="text-xs text-amber-700 font-medium tracking-wide">User requested to pay by cash</P>
                  </Div>
                </Div>
                <Button
                  onClick={handleCollectCashClick}
                  disabled={loading}
                  className="w-full py-4 rounded-xl font-bold text-white flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-50 bg-amber-600 shadow-md"
                >
                  <FiCheckCircle className="w-5 h-5" />
                  Confirm Cash Collected
                </Button>
              </Div>
            </Div>
          )}

          {/* Action Buttons */}
          <Div className="space-y-3">
            {booking.cancelRequestStatus === 'pending' && booking.status !== 'cancelled' && (
              <Div className="w-full py-4 rounded-xl font-bold text-sm bg-amber-50 text-amber-700 border border-amber-200 text-center animate-pulse mb-1">
                Cancellation Request Pending Admin Approval
              </Div>
            )}

            {booking.status === 'awaiting_payment' && ['online', 'razorpay'].includes(booking.paymentMethod) && !booking.assignedTo && (
              <Div className="w-full p-4 rounded-xl text-center text-amber-700 bg-amber-50 border border-amber-200 font-semibold text-sm">
                ⏳ Waiting for Customer Payment...
                <P className="text-xs font-normal text-amber-600 mt-1">Once the customer completes the online payment, you can assign workers and start the job.</P>
              </Div>
            )}

            {/* Self-Job Operational Buttons */}
            {isSelfJobBooking(booking) && (
              <Div className="space-y-3 pt-2">
                {booking.status === 'awaiting_payment' && ['online', 'razorpay'].includes(booking.paymentMethod) && (
                  <Div className="w-full p-4 rounded-xl text-center text-amber-700 bg-amber-50 border border-amber-200 font-semibold text-sm">
                    ⏳ Waiting for Customer Payment...
                    <P className="text-xs font-normal text-amber-600 mt-1">Once the customer completes the online payment, you will be notified and can start the journey.</P>
                  </Div>
                )}

              </Div>
            )}
          </Div>
      </Main>

      {/* Cash Collection / OTP Modal */}
      <CashCollectionModal
        isOpen={isCashModalOpen}
        onClose={() => setIsCashModalOpen(false)}
        booking={cashModalBooking}
        onConfirm={handleCashCollectionConfirm}
        onInitiateOTP={async (amt, items) => {
          return await cashService.initiateCashCollection(id, amt, items);
        }}
        loading={loading}
      />

      <OtpVerificationModal
        isOpen={isOtpModalOpen}
        onClose={() => setIsOtpModalOpen(false)}
        onVerify={async (otp) => {
          try {
            if (otpAction === 'settlement') {
              setLoading(true);
              await updateBookingStatus(id, 'completed', { finalSettlementStatus: 'DONE', otp });
              window.dispatchEvent(new Event('vendorJobsUpdated'));
              toast.success('Final settlement marked as done!');
              setIsOtpModalOpen(false);
              loadBooking();
            } else {
              // Let the backend derive the amount itself instead of sending booking.finalAmount —
              // for a multi-visit booking mid-way through, that field is the WHOLE package price,
              // not this visit's own slice (confirmCashCollection already computes the correct
              // per-visit amount when no explicit amount is sent; for a single-visit booking it
              // falls back to this same booking.finalAmount server-side, so nothing changes there).
              // See the identical comment further above — never source this from workDoneDetails.items.
              const extras = [];
              await handleCashCollectionConfirm(undefined, extras, otp);
            }
          } catch (err) {
            console.error("OTP verification error:", err);
            toast.error(err.response?.data?.message || err.message || 'Invalid OTP');
          } finally {
            if (otpAction === 'settlement') setLoading(false);
          }
        }}
        loading={loading}
      />

      {/* Pay Worker Modal */}
      <WorkerPaymentModal
        isOpen={isPayWorkerModalOpen}
        onClose={() => setIsPayWorkerModalOpen(false)}
        workerName={booking.assignedTo?.name}
        amountDue={booking.vendorEarnings * 0.9} // Estimation or based on your rule (90% to worker)
        onConfirm={handlePayWorkerSubmit}
        loading={paySubmitting}
      />

      {/* Visit OTP Modal */}
      <VisitVerificationModal
        isOpen={isVisitModalOpen}
        onClose={() => setIsVisitModalOpen(false)}
        bookingId={id}
        verifyFn={verifySelfVisit}
        autoOtp={booking?.adminNoOtp ? '1234' : undefined}
        hideOtpInputs={!!booking?.adminNoOtp}
        onSuccess={(updatedBooking) => {
          // Every stage button on this page is gated on booking.status alone — patch it in from
          // the verify response immediately instead of waiting on loadBooking()'s full re-fetch
          // (booking + bill in parallel) before the next screen can appear. loadBooking still
          // runs right after to reconcile everything else (bill, timestamps, etc.) in the background.
          if (updatedBooking?.status) {
            setBooking(prev => prev ? { ...prev, status: updatedBooking.status, visitedAt: updatedBooking.visitedAt, startedAt: updatedBooking.startedAt } : prev);
          }
          loadBooking(false);
        }}
      />

      {/* Arrival Photo Modal */}
      <ReachedPhotoModal
        isOpen={isReachedModalOpen}
        onClose={() => setIsReachedModalOpen(false)}
        onComplete={async (photos) => {
          try {
            setReachedLoading(true);
            await vendorReached(id, photos);
            setIsReachedModalOpen(false);
            setIsVisitModalOpen(true);
          } catch (err) {
            console.error('Failed to notify reached:', err);
            toast.error('Failed to verify arrival');
          } finally {
            setReachedLoading(false);
          }
        }}
        loading={reachedLoading}
      />

      {/* Unified Worker Completion Modal - REUSABLE COMPONENT */}
      <WorkCompletionModal
        isOpen={isWorkDoneModalOpen}
        onClose={() => setIsWorkDoneModalOpen(false)}
        job={booking}
        onComplete={async (photos) => {
          await verifyAndCompleteJob(photos);
        }}
        loading={actionLoading}
      />

      <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        onClose={() => setConfirmDialog(prev => { return { ...prev, isOpen: false }; })}
        onConfirm={confirmDialog.onConfirm}
        title={confirmDialog.title}
        message={confirmDialog.message}
        type={confirmDialog.type}
      />

      {/* Add-on Services Modal */}
      <AnimatePresence>
        {isAddonModalOpen && (
          <Div className="fixed inset-0 flex items-end justify-center p-0 bg-black/60 backdrop-blur-sm" style={{ zIndex: 100 }}>
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 250 }}
              className="bg-white w-full rounded-t-3xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh]"
            >
              <Div className="p-5 border-b border-gray-100 flex items-center justify-between bg-gray-50">
                <Div>
                  <H3 className="text-lg font-bold text-gray-900">
                    {'Add Extra Services'}
                  </H3>
                  <P className="text-xs text-gray-500 font-medium mt-0.5">Category: {booking?.serviceCategory}</P>
                </Div>
                <Button
                  onClick={() => setIsAddonModalOpen(false)}
                  className="p-1 rounded-full transition-colors text-gray-500"
                >
                  <FiX className="w-6 h-6" />
                </Button>
              </Div>

              {/* Tabs: services vs add-on library. Admin manage previously hid this, so add-ons never appeared. */}
              <Div className="flex px-4 pt-4 pb-2 border-b border-gray-100 gap-2">
                <Button
                  onClick={() => setActiveAddonTab('services')}
                  className={`flex-1 py-2 rounded-xl text-sm font-bold transition-all ${activeAddonTab === 'services'
                      ? 'bg-orange-600 text-white shadow-md'
                      : 'bg-gray-100 text-gray-600'
                    }`}
                >
                  Services
                </Button>
                <Button
                  onClick={() => setActiveAddonTab('addons')}
                  className={`flex-1 py-2 rounded-xl text-sm font-bold transition-all ${activeAddonTab === 'addons'
                      ? 'bg-orange-600 text-white shadow-md'
                      : 'bg-gray-100 text-gray-600'
                    }`}
                >
                  Add-ons
                </Button>
              </Div>

              <Div className="p-4 border-b border-gray-100">
                <Input
                  type="text"
                  placeholder="Search matching services..."
                  value={addonSearch}
                  onChange={e => setAddonSearch(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm font-medium outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
                />
              </Div>

              <Div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[250px]">
                {addonLoading ? (
                  <Div className="text-center py-12 text-sm text-gray-500 font-medium">Loading services...</Div>
                ) : filteredListToRender.length === 0 ? (
                  <Div className="text-center py-12 text-sm text-gray-500 font-medium">
                    No items found matching your search.
                  </Div>
                ) : (
                  filteredListToRender.map(item => {
                    const selected = selectedAddons.find(a => isSameAddon(a, item));
                    return (
                      <Div
                        key={item._id}
                        className={`p-4 rounded-2xl border transition-all ${selected ? 'bg-orange-50/40 border-orange-200' : 'bg-white border-gray-100'
                          }`}
                      >
                        <Div className="flex justify-between items-start gap-4">
                          {/* Photo of the item (service photo, or the one admin uploaded for an add-on / part). */}
                          <Div className="w-16 h-16 rounded-xl bg-gray-100 border border-gray-200 overflow-hidden shrink-0 flex items-center justify-center text-lg font-bold text-gray-300">
                            {(item.image || item.imageUrl || item.iconUrl)
                              ? <Img src={item.image || item.imageUrl || item.iconUrl} alt={item.name} className="w-full h-full object-cover" loading="lazy" />
                              : String(item.name || '?').trim().charAt(0).toUpperCase()}
                          </Div>
                          <Div className="flex-1 min-w-0">
                            <Div className="flex items-center gap-2 mb-1 flex-wrap">
                              <H4 className="font-bold text-gray-900 text-sm leading-snug">{item.name}</H4>
                              <Span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                                item.isPart
                                  ? 'bg-amber-100 text-amber-800'
                                  : item.isCategoryService
                                    ? 'bg-indigo-100 text-indigo-800'
                                    : 'bg-pink-100 text-pink-800'
                              }`}>
                                {item.isPart ? 'Material / Part' : item.isCategoryService ? 'Service' : 'Addon Service'}
                              </Span>
                            </Div>
                            <P className="text-xs font-bold text-orange-600">₹{item.price}</P>
                          </Div>

                          <Div className="flex items-center gap-2">
                            {selected ? (
                              <Div className="flex items-center gap-2 bg-orange-50 p-1 rounded-xl border border-orange-100">
                                <Button
                                  onClick={() => handleUpdateAddonQty(item, -1)}
                                  className="w-7 h-7 flex items-center justify-center bg-white rounded-lg text-orange-600 shadow-sm border border-orange-100 font-bold"
                                >
                                  -
                                </Button>
                                <Span className="font-bold text-xs min-w-[16px] text-center text-orange-900">
                                  {selected.quantity}
                                </Span>
                                <Button
                                  onClick={() => handleUpdateAddonQty(item, 1)}
                                  className="w-7 h-7 flex items-center justify-center bg-orange-600 rounded-lg text-white font-bold"
                                >
                                  +
                                </Button>
                                <Button
                                  onClick={() => handleToggleAddon(item)}
                                  className="p-1 text-red-500 rounded-lg ml-1"
                                >
                                  <FiTrash2 className="w-4 h-4" />
                                </Button>
                              </Div>
                            ) : (
                              <Button
                                onClick={() => handleToggleAddon(item)}
                                className="px-3 py-1.5 rounded-lg bg-gray-100 text-gray-700 font-bold text-xs transition-colors"
                              >
                                Add
                              </Button>
                            )}
                          </Div>
                        </Div>

                        {selected && (
                          <Div className="mt-3 pt-3 border-t border-dashed border-orange-100">
                            <Textarea
                              placeholder="Write a note (e.g. Customer request details)..."
                              value={selected.note}
                              onChange={e => handleUpdateAddonNote(item, e.target.value)}
                              rows={2}
                              className="w-full bg-white border border-orange-100 rounded-lg px-2.5 py-1.5 text-xs font-medium outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-400 resize-none text-gray-700"
                            />
                          </Div>
                        )}
                      </Div>
                    );
                  })
                )}
              </Div>

              <Div className="p-4 border-t border-gray-100 bg-gray-50 flex gap-3">
                <Button
                  onClick={() => setIsAddonModalOpen(false)}
                  className="flex-1 py-3 bg-white border border-gray-200 rounded-xl font-bold text-sm text-gray-700 active:scale-95 transition-all"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleSaveAddons}
                  disabled={addonLoading}
                  className="flex-[2] py-3 bg-orange-600 text-white rounded-xl font-bold text-sm active:scale-95 transition-all disabled:opacity-50"
                >
                  {addonLoading ? 'Saving...' : ('Save Add-ons')}
                </Button>
              </Div>
            </motion.div>
          </Div>
        )}
      </AnimatePresence>

      {(isAddonModalOpen || isCashModalOpen || isOtpModalOpen || isVisitModalOpen || isWorkDoneModalOpen || isReachedModalOpen) && (
        null
      )}
      {!(isAddonModalOpen || isCashModalOpen || isOtpModalOpen || isVisitModalOpen || isWorkDoneModalOpen || isReachedModalOpen) && <BottomNav />}
    </Div>
  );
}
