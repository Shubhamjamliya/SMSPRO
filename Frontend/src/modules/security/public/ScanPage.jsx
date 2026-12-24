import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Car,
  HeartPulse,
  Siren,
  X,
  CheckCircle2,
  Clock,
  Globe,
  GraduationCap,
  Link2,
  Loader2,
  Lock,
  Ambulance,
  MapPin,
  Package,
  Phone,
  ShieldOff,
  Smartphone,
  UserRound,
  UserPlus,
  Users,
  WifiOff,
  Ban,
  ChevronRight,
  Lightbulb,
  MessageSquare,
  PackageSearch,
  Stethoscope,
  Truck,
  CarFront,
  LifeBuoy,
} from "lucide-react";
import { publicApi, RADAR_TOKEN_KEY } from "../services/publicApi";
import shuzoxLogo from "../assets/shuzox-logo.png";

// The map only loads when someone opens the register form, to keep this page light.
const SiteLocationPicker = lazy(() => import("@/modules/construction/shared/SiteLocationPicker"));

/**
 * What someone sees after scanning a sticker. No login, no app, no cookies.
 *
 *  - A blank printed QR: register it as your personal QR, or link it to an
 *    item, vehicle or family member (that needs an account).
 *  - A linked QR: the owner's contact details and a Call button, plus a way to
 *    send them a message. The owner is notified of the scan, with this phone's
 *    location if the person allows it.
 *
 * Built to be small and fast — no animation library, no global app chrome —
 * because it is opened on random phones, often on a weak signal.
 */

const INK = "#1C1A17";
const SOFT = "#6B635A";
const LINE = "#ECE5DA";
const GOLD = "#C9A04A";
const COPPER = "#C9814F";

// Play Store link, once the app is published. Until then the button shows "Coming soon".
const APP_URL = import.meta.env.VITE_SECURITY_APP_URL || "";

// A line icon per scan reason, in place of the emoji the server sends. Custom reasons get the note icon.
const REASON_ICONS = {
  blocking: Ban,
  lights_on: Lightbulb,
  towing: Truck,
  accident: CarFront,
  found_person: LifeBuoy,
  medical: Stethoscope,
  found_item: PackageSearch,
  other: MessageSquare,
};
const plain = (text) => String(text || "").replace(/\s+—\s+/g, ", ");

const TYPE_ICONS = { vehicle: Car, person: Users, self: UserRound, item: Package, org: GraduationCap };

const STRINGS = {
  en: {
    youScanned: "You scanned",
    contactOwner: "Contact the owner",
    call: "Call",
    whatsHappening: "Send a message to the owner",
    pick: "Choose one. The owner is alerted right away.",
    note: "Add a short note",
    noteOptional: "Add a short note (optional)",
    notePlaceholder: "e.g. Found it near gate no. 2, I'm waiting here",
    send: "Alert the owner",
    sending: "Sending…",
    sentTitle: "The owner has been alerted",
    sentText: "Thank you for helping. They've been notified on their phone right now.",
    emergency: "If someone is hurt or in danger, call 112 now.",
    call112: "Call 112",
    another: "Send another alert",
    pausedTitle: "This tag is paused",
    pausedText: "The owner has temporarily paused this tag.",
    inactiveTitle: "This tag is not active",
    inactiveText: "This QR is no longer in use. If you need help, contact local authorities.",
    unavailableTitle: "Service unavailable",
    unavailableText: "This service is temporarily unavailable. Please try again later.",
    offlineTitle: "Can't connect",
    offlineText: "Check your internet connection and try again.",
    retry: "Try again",
    locationNote: "The owner is told this QR was scanned, with your location if you allow it — to help keep people safe.",
    locationShared: "Your location was shared with the owner.",
    // Blank QR
    newQrTitle: "This QR is not linked yet",
    newQrText: "It's a new Shuzox safety QR. What would you like to do with it?",
    optSelf: "Register yourself using this QR",
    optSelfText: "Make this your personal QR. Anyone who scans it can call you in an emergency.",
    optLink: "Link your item, vehicle or family member",
    optLinkText: "Stick it on a bag, keys, car or your child's ID card.",
    oneQrOneThing: "One QR can be linked to only one thing.",
    back: "Back",
    // Register form
    regTitle: "Register yourself",
    regText: "An admin checks every request. Once approved, this QR becomes yours.",
    fullName: "Full name",
    mobile: "Mobile number",
    address: "Address",
    addressPh: "House no., street, area, city",
    addressMapHint: "We use your current location. Drag the pin if it's not exact, then add your house no. below.",
    trustedPhone: "Trusted person's mobile number",
    trustedHint: "Someone close to you — a parent, spouse or friend. When you send an SOS in an emergency, they get it too, with your live location.",
    trustedSame: "Enter a different number from yours for the trusted person",
    recoveryTitle: "Recovery login",
    recoveryText: "If your phone is ever stolen, scan this QR from any other phone and sign in with these to track it. No OTP is needed, because your SIM may be in the stolen phone.",
    email: "Email",
    password: "Password",
    passwordHint: "At least 8 characters, with letters and a number",
    // Emergency numbers + owner login
    emergencyNumbers: "Emergency numbers",
    police112: "Police 112",
    ambulance108: "Ambulance 108",
    ownerLogin: "Owner login / Track my device",
    ownerLoginTitle: "Owner login",
    ownerLoginText: "Is this your QR? Sign in to see where your phone is. No OTP — use the email and password you set when you registered.",
    loginId: "Email",
    loginPassword: "Password",
    loginSubmit: "Open Live Radar",
    loginLimit: "5 wrong tries lock the login for 15 minutes.",
    sendOtp: "Send OTP",
    otp: "Enter OTP",
    otpSentTo: "OTP sent to",
    change: "Change",
    submit: "Send request",
    resend: "Resend OTP",
    regDoneTitle: "Your registration request has been sent to the admin",
    regDoneText: "Once it's approved, sign in with this mobile number and open QR Security to see your QR.",
    // Links
    getStarted: "Continue on",
    webLink: "Open on web",
    appLink: "Get the app",
    soon: "Coming soon",
    needAccountTitle: "Please register yourself first",
    needAccountText: "To link this QR you need a free account. Sign in with your mobile number — this QR will be waiting for you.",
    linkNow: "Link this QR now",
    signedInText: "You're signed in. Continue to fill in the details.",
    pendingTitle: "This QR is awaiting activation",
    pendingText: "Someone has asked for this QR and it is waiting for admin approval.",
    // Lost mode
    lostTitle: "This is LOST",
    lostText: "The owner is looking for it. Please call them or send a message.",
    reward: "Reward",
    // Masked call
    maskedTitle: "Call the owner",
    maskedText: "We'll call you first, then connect you to the owner. Neither of you sees the other's number.",
    yourMobile: "Your mobile number",
    callMe: "Call me now",
    calling: "Connecting…",
    callPlaced: "We're calling you now. Pick up to be connected to the owner.",
    // Emergency
    emergencyAsk: "Is this an emergency?",
    childAlone: "Found this child alone?",
    medicalEmergency: "Medical emergency?",
    emergencyHint: "Alerts the family right away with your location.",
    confirmEmergency: "Alert the family now",
    cancel: "Cancel",
    emergencySending: "Alerting the family…",
    emergencySent: "The family has been alerted",
    emergencySentText: "They got an urgent alert with your location. Please stay with them if it is safe, and keep this page open — your location keeps updating for the family.",
    liveSharing: "Sharing your live location with the family",
    medicalInfo: "Medical information",
    callFamily: "Call the family",
    callSchool: "Call school",
    callOffice: "Call office",
    callParent: "Call parent",
    callContact: "Call emergency contact",
    orgCallHint: "The parent's number stays private — we connect the call for you.",
    // Photo
    addPhoto: "Add a photo",
    photoHint: "Of what you found or where you are",
    removePhoto: "Remove",
  },
  hi: {
    youScanned: "आपने स्कैन किया",
    contactOwner: "मालिक से संपर्क करें",
    call: "कॉल करें",
    whatsHappening: "मालिक को संदेश भेजें",
    pick: "एक चुनें। मालिक को तुरंत सूचना मिलेगी।",
    note: "छोटा सा संदेश लिखें",
    noteOptional: "छोटा सा संदेश लिखें (वैकल्पिक)",
    notePlaceholder: "जैसे: गेट नंबर 2 के पास मिला, मैं यहीं इंतज़ार कर रहा हूँ",
    send: "मालिक को सूचित करें",
    sending: "भेजा जा रहा है…",
    sentTitle: "मालिक को सूचना भेज दी गई है",
    sentText: "मदद के लिए धन्यवाद। उन्हें अभी उनके फ़ोन पर सूचना मिल गई है।",
    emergency: "अगर कोई घायल है या खतरे में है, तो तुरंत 112 पर कॉल करें।",
    call112: "112 पर कॉल करें",
    another: "एक और सूचना भेजें",
    pausedTitle: "यह टैग अभी बंद है",
    pausedText: "मालिक ने इस टैग को अस्थायी रूप से बंद किया है।",
    inactiveTitle: "यह टैग सक्रिय नहीं है",
    inactiveText: "यह QR अब उपयोग में नहीं है। मदद के लिए स्थानीय अधिकारियों से संपर्क करें।",
    unavailableTitle: "सेवा उपलब्ध नहीं",
    unavailableText: "यह सेवा अभी उपलब्ध नहीं है। कृपया बाद में प्रयास करें।",
    offlineTitle: "कनेक्ट नहीं हो पाया",
    offlineText: "अपना इंटरनेट कनेक्शन जाँचें और फिर से प्रयास करें।",
    retry: "फिर से प्रयास करें",
    locationNote: "सुरक्षा के लिए मालिक को बताया जाता है कि यह QR स्कैन हुआ — आप अनुमति दें तो आपकी लोकेशन के साथ।",
    locationShared: "आपकी लोकेशन मालिक के साथ साझा की गई।",
    newQrTitle: "यह QR अभी लिंक नहीं है",
    newQrText: "यह एक नया Shuzox सेफ्टी QR है। आप इसके साथ क्या करना चाहते हैं?",
    optSelf: "इस QR से खुद को रजिस्टर करें",
    optSelfText: "इसे अपना पर्सनल QR बनाएं। इमरजेंसी में स्कैन करने वाला आपको कॉल कर सकेगा।",
    optLink: "अपना सामान, वाहन या परिवार का सदस्य लिंक करें",
    optLinkText: "इसे बैग, चाबी, गाड़ी या बच्चे के ID कार्ड पर लगाएं।",
    oneQrOneThing: "एक QR सिर्फ एक चीज़ से लिंक हो सकता है।",
    back: "वापस",
    regTitle: "खुद को रजिस्टर करें",
    regText: "हर अनुरोध एडमिन जाँचते हैं। मंज़ूरी के बाद यह QR आपका हो जाएगा।",
    fullName: "पूरा नाम",
    mobile: "मोबाइल नंबर",
    address: "पता",
    addressPh: "मकान नं., गली, इलाका, शहर",
    addressMapHint: "हम आपकी मौजूदा लोकेशन लेते हैं। सही न हो तो पिन खिसकाएँ, फिर नीचे मकान नं. जोड़ें।",
    trustedPhone: "भरोसेमंद व्यक्ति का मोबाइल नंबर",
    trustedHint: "आपका कोई करीबी — माता-पिता, पति/पत्नी या दोस्त। इमरजेंसी में जब आप SOS भेजेंगे, तो उन्हें भी आपकी लाइव लोकेशन के साथ सूचना जाएगी।",
    trustedSame: "भरोसेमंद व्यक्ति के लिए अपने से अलग नंबर डालें",
    recoveryTitle: "रिकवरी लॉगिन",
    recoveryText: "अगर कभी आपका फ़ोन चोरी हो जाए, तो किसी दूसरे फ़ोन से यह QR स्कैन करें और इनसे साइन इन करके उसे ट्रैक करें। OTP की ज़रूरत नहीं, क्योंकि आपकी SIM चोरी हुए फ़ोन में हो सकती है।",
    email: "ईमेल",
    password: "पासवर्ड",
    passwordHint: "कम से कम 8 अक्षर, जिसमें अक्षर और एक नंबर हो",
    emergencyNumbers: "इमरजेंसी नंबर",
    police112: "पुलिस 112",
    ambulance108: "एम्बुलेंस 108",
    ownerLogin: "मालिक लॉगिन / मेरा फ़ोन ट्रैक करें",
    ownerLoginTitle: "मालिक लॉगिन",
    ownerLoginText: "क्या यह आपका QR है? अपना फ़ोन कहाँ है, यह देखने के लिए साइन इन करें। OTP नहीं — रजिस्टर करते समय रखा ईमेल और पासवर्ड डालें।",
    loginId: "ईमेल",
    loginPassword: "पासवर्ड",
    loginSubmit: "लाइव रडार खोलें",
    loginLimit: "5 बार गलत डालने पर लॉगिन 15 मिनट के लिए बंद हो जाएगा।",
    sendOtp: "OTP भेजें",
    otp: "OTP डालें",
    otpSentTo: "OTP भेजा गया",
    change: "बदलें",
    submit: "अनुरोध भेजें",
    resend: "OTP दोबारा भेजें",
    regDoneTitle: "आपका रजिस्ट्रेशन अनुरोध एडमिन को भेज दिया गया है",
    regDoneText: "मंज़ूरी मिलने के बाद इसी मोबाइल नंबर से साइन इन करें और QR Security खोलें — आपका QR वहाँ दिखेगा।",
    getStarted: "आगे बढ़ें",
    webLink: "वेब पर खोलें",
    appLink: "ऐप डाउनलोड करें",
    soon: "जल्द आ रहा है",
    needAccountTitle: "पहले खुद को रजिस्टर करें",
    needAccountText: "इस QR को लिंक करने के लिए एक मुफ़्त अकाउंट चाहिए। अपने मोबाइल नंबर से साइन इन करें — यह QR आपका इंतज़ार करेगा।",
    linkNow: "अभी QR लिंक करें",
    signedInText: "आप साइन इन हैं। आगे बढ़कर जानकारी भरें।",
    pendingTitle: "यह QR सक्रिय होने का इंतज़ार कर रहा है",
    pendingText: "किसी ने इस QR के लिए अनुरोध किया है और यह एडमिन की मंज़ूरी का इंतज़ार कर रहा है।",
    lostTitle: "यह खो गया है",
    lostText: "मालिक इसे ढूँढ रहे हैं। कृपया उन्हें कॉल करें या संदेश भेजें।",
    reward: "इनाम",
    maskedTitle: "मालिक को कॉल करें",
    maskedText: "हम पहले आपको कॉल करेंगे, फिर मालिक से जोड़ देंगे। कोई भी एक-दूसरे का नंबर नहीं देखेगा।",
    yourMobile: "आपका मोबाइल नंबर",
    callMe: "मुझे अभी कॉल करें",
    calling: "जोड़ा जा रहा है…",
    callPlaced: "हम आपको अभी कॉल कर रहे हैं। मालिक से जुड़ने के लिए कॉल उठाएँ।",
    emergencyAsk: "क्या यह इमरजेंसी है?",
    childAlone: "यह बच्चा अकेला मिला?",
    medicalEmergency: "मेडिकल इमरजेंसी?",
    emergencyHint: "आपकी लोकेशन के साथ परिवार को तुरंत सूचना जाएगी।",
    confirmEmergency: "परिवार को अभी सूचित करें",
    cancel: "रद्द करें",
    emergencySending: "परिवार को सूचित किया जा रहा है…",
    emergencySent: "परिवार को सूचना भेज दी गई है",
    emergencySentText: "उन्हें आपकी लोकेशन के साथ तुरंत सूचना मिल गई है। सुरक्षित हो तो साथ रहें और यह पेज खुला रखें — आपकी लोकेशन परिवार को मिलती रहेगी।",
    liveSharing: "आपकी लाइव लोकेशन परिवार के साथ साझा हो रही है",
    medicalInfo: "मेडिकल जानकारी",
    callFamily: "परिवार को कॉल करें",
    callSchool: "स्कूल को कॉल करें",
    callOffice: "ऑफिस को कॉल करें",
    callParent: "माता-पिता को कॉल करें",
    callContact: "इमरजेंसी संपर्क को कॉल करें",
    orgCallHint: "माता-पिता का नंबर निजी रहता है — कॉल हम जोड़ते हैं।",
    addPhoto: "फ़ोटो जोड़ें",
    photoHint: "जो मिला उसकी या आप जहाँ हैं उसकी",
    removePhoto: "हटाएँ",
  },
};

const newIdemKey = () =>
  (window.crypto?.randomUUID?.() || `${Date.now()}${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9]/g, "").slice(0, 32);

const isSignedIn = () => {
  try {
    return Boolean(localStorage.getItem("user_accessToken") || localStorage.getItem("auth_customer"));
  } catch {
    return false;
  }
};

const heading = { fontFamily: "'Manrope', 'Inter', sans-serif" };
const inputCls = "mt-1.5 h-12 w-full rounded-2xl bg-white px-4 text-[15px] outline-none focus:ring-2";
const inputStyle = { border: `1px solid ${LINE}`, "--tw-ring-color": `${GOLD}66` };

function Frame({ children, brand, lang, setLang }) {
  return (
    <div className="min-h-screen w-full bg-[#F3EFE8]" style={{ fontFamily: "'Inter', system-ui, sans-serif", color: INK }}>
      <div className="mx-auto flex min-h-screen w-full max-w-[520px] flex-col bg-[#FBF8F3]">
        <header className="flex items-center justify-between px-5 pb-3 pt-4" style={{ borderBottom: `1px solid ${LINE}` }}>
          <span className="flex items-center gap-2 text-[13px] font-bold">
            <img src={shuzoxLogo} alt="" className="h-8 w-8 rounded-lg" />
            <span>
              <span className="block text-[14px] font-bold leading-tight" style={{ color: COPPER }}>Shuzox</span>
              <span className="block text-[11px] font-medium" style={{ color: SOFT }}>{brand || "QR Safety"}</span>
            </span>
          </span>
          <button
            type="button"
            onClick={() => setLang(lang === "en" ? "hi" : "en")}
            className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] font-semibold"
            style={{ color: SOFT }}
          >
            <Globe size={14} />
            {lang === "en" ? "हिंदी" : "English"}
          </button>
        </header>
        <main className="flex flex-1 flex-col px-5 pb-8">{children}</main>
      </div>
    </div>
  );
}

function StateCard({ icon: Icon, tone = "neutral", title, text, children }) {
  const colors = { neutral: ["#F3EFE8", SOFT], good: ["#DCFCE7", "#166534"], bad: ["#FEE2E2", "#991B1B"], gold: ["#F6EBD5", "#8A6420"] }[tone];
  return (
    <div className="mt-8 flex flex-col items-center text-center">
      <span className="flex h-20 w-20 items-center justify-center rounded-full" style={{ backgroundColor: colors[0], color: colors[1] }}>
        <Icon size={38} />
      </span>
      <h1 className="mt-5 text-[22px] font-extrabold leading-tight" style={heading}>
        {title}
      </h1>
      <p className="mt-2 max-w-[340px] text-[14.5px] leading-relaxed" style={{ color: SOFT }}>
        {text}
      </p>
      {children}
    </div>
  );
}

function PrimaryBtn({ children, loading, className = "", ...rest }) {
  return (
    <button
      type="button"
      className={`flex h-13 w-full items-center justify-center gap-2 rounded-2xl text-[15.5px] font-bold text-white transition active:scale-[0.99] disabled:opacity-40 ${className}`}
      style={{ backgroundColor: INK }}
      {...rest}
    >
      {loading ? <Loader2 size={19} className="animate-spin" /> : null}
      {children}
    </button>
  );
}

/** Web sign-in link and the (future) app link, side by side. */
function ContinueLinks({ t, webTo }) {
  return (
    <div className="mt-6 w-full">
      <p className="mb-2 text-left text-[12px] font-semibold uppercase tracking-[0.12em]" style={{ color: SOFT }}>
        {t.getStarted}
      </p>
      <div className="grid grid-cols-2 gap-2.5">
        <Link
          to={webTo}
          className="flex h-[58px] items-center justify-center gap-2 rounded-2xl text-[14.5px] font-bold text-white"
          style={{ backgroundColor: INK }}
        >
          <Globe size={18} /> {t.webLink}
        </Link>
        {APP_URL ? (
          <a
            href={APP_URL}
            target="_blank"
            rel="noreferrer"
            className="flex h-[58px] items-center justify-center gap-2 rounded-2xl bg-white text-[14.5px] font-bold"
            style={{ border: `1.5px solid ${INK}` }}
          >
            <Smartphone size={18} /> {t.appLink}
          </a>
        ) : (
          <span
            aria-disabled="true"
            className="flex h-[58px] flex-col items-center justify-center rounded-2xl bg-white text-[13.5px] font-bold opacity-60"
            style={{ border: `1.5px dashed ${LINE}` }}
          >
            <span className="flex items-center gap-1.5">
              <Smartphone size={16} /> {t.appLink}
            </span>
            <span className="text-[11px] font-medium" style={{ color: SOFT }}>{t.soon}</span>
          </span>
        )}
      </div>
    </div>
  );
}

/** Shrinks a camera photo to a JPEG data URL (~1280px) on the phone, before upload. */
const photoToDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.75));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read the photo"));
    };
    img.src = url;
  });

/** One location reading, or null if refused/unavailable within the timeout. */
const currentPosition = (timeout = 10000) =>
  new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout, maximumAge: 30000 },
    );
  });

const telHref = (phone) => `tel:+91${phone}`;

/** Big red banner when the owner has marked this as lost. */
function LostBanner({ lost, t }) {
  return (
    <div className="mt-3 rounded-[22px] bg-red-600 p-4 text-white shadow-[0_8px_24px_rgba(220,38,38,0.3)]">
      <p className="flex items-center gap-2 text-[20px] font-extrabold" style={heading}>
        <AlertTriangle size={22} /> {t.lostTitle}
      </p>
      <p className="mt-1 text-[14px] leading-snug text-white/90">{lost.message || t.lostText}</p>
      {lost.reward ? (
        <p className="mt-2 inline-flex rounded-full bg-white px-3 py-1 text-[13px] font-bold text-red-700">
          🎁 {t.reward}: {lost.reward}
        </p>
      ) : null}
    </div>
  );
}

/** Number masking: the scanner leaves their number and gets a bridged call. */
function MaskedCallSheet({ code, scanId, target, t, onClose }) {
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const ten = phone.replace(/\D/g, "").slice(-10);

  const call = async () => {
    setError("");
    if (!/^[6-9]\d{9}$/.test(ten)) return setError(t.yourMobile);
    setBusy(true);
    try {
      await publicApi.call(code, { phone: ten, scanId, ...(target ? { target } : {}) });
      setDone(true);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div className="w-full max-w-[520px] rounded-t-[28px] bg-[#FBF8F3] p-5 pb-8" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-[19px] font-extrabold" style={heading}>{t.maskedTitle}</h2>
          <button type="button" onClick={onClose} aria-label={t.cancel} className="rounded-full p-1.5" style={{ color: SOFT }}>
            <X size={20} />
          </button>
        </div>
        {done ? (
          <p className="mt-4 flex items-start gap-2 rounded-2xl bg-green-50 p-4 text-[14px] font-semibold text-green-900">
            <Phone size={18} className="mt-0.5 shrink-0" /> {t.callPlaced}
          </p>
        ) : (
          <>
            <p className="mt-1 text-[13.5px] leading-relaxed" style={{ color: SOFT }}>{t.maskedText}</p>
            <label className="mt-4 block text-[13px] font-semibold">
              {t.yourMobile}
              <div className="relative">
                <span className="absolute left-4 top-1/2 mt-0.75 -translate-y-1/2 text-[15px]" style={{ color: SOFT }}>+91</span>
                <input className={`${inputCls} pl-12`} style={inputStyle} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="numeric" maxLength={14} autoComplete="tel-national" />
              </div>
            </label>
            {error ? <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-[13px] text-red-800">{error}</p> : null}
            <div className="mt-5">
              <PrimaryBtn loading={busy} disabled={busy} onClick={call}>
                <Phone size={18} /> {busy ? t.calling : t.callMe}
              </PrimaryBtn>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** Call button: the real number, or the masked bridge when masking is on. */
function CallButton({ tag, t, label, className = "", style }) {
  const [sheet, setSheet] = useState(false);
  if (!tag.canCall) return null;
  const cls = `flex h-12 items-center justify-center gap-2 rounded-[12px] text-[15.5px] font-semibold transition active:opacity-90 ${className}`;
  return tag.masked ? (
    <>
      <button type="button" onClick={() => setSheet(true)} className={`${cls} w-full`} style={style}>
        <Phone size={19} /> {label}
      </button>
      {sheet ? <MaskedCallSheet code={tag.code} scanId={tag.scanId} target={tag.target} t={t} onClose={() => setSheet(false)} /> : null}
    </>
  ) : (
    <a href={telHref(tag.callPhone)} className={cls} style={style}>
      <Phone size={19} /> {label}
    </a>
  );
}

/** A child's card (family QR, or a student's school ID) offers "found alone"; adults get "medical emergency". */
const isChild = (tag) => tag.type === "person" || (tag.type === "org" && tag.memberKind === "student");

/** School / office ID card: Call school, and Call parent when masked calling is on. */
function OrgCallButtons({ tag, calls, t, first }) {
  const label = (c) =>
    c.target === "school" ? (tag.orgType === "school" ? t.callSchool : t.callOffice) : tag.memberKind === "student" ? t.callParent : t.callContact;
  if (!calls?.length) return null;
  return (
    <div className="mt-4 grid gap-2.5">
      {calls.map((c, i) => (
        <CallButton
          key={c.target}
          tag={{ ...tag, ...c }}
          t={t}
          label={label(c)}
          className={i === 0 ? first.className : "bg-white text-[#1C1A17]"}
          style={i === 0 ? first.style : { border: `1.5px solid ${INK}` }}
        />
      ))}
      {calls.some((c) => c.target === "parent") ? <p className="text-center text-[11.5px] opacity-70">{t.orgCallHint}</p> : null}
    </div>
  );
}

/** Child found alone / medical emergency: alert the family with live location, then show medical info. */
function Emergency({ tag, t, onBack }) {
  const [phase, setPhase] = useState("confirm"); // confirm | sending | sent
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [sharing, setSharing] = useState(false);
  const watch = useRef(null);

  useEffect(() => () => watch.current?.(), []);

  const startTrail = (alertId) => {
    if (!navigator.geolocation || !alertId) return;
    let last = 0;
    const id = navigator.geolocation.watchPosition(
      (p) => {
        if (Date.now() - last < 30000) return; // every 30 s is plenty, and kind to the battery
        last = Date.now();
        setSharing(true);
        publicApi.emergencyLocation(alertId, { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }).catch(() => {});
      },
      () => setSharing(false),
      { enableHighAccuracy: true, maximumAge: 15000 },
    );
    const stop = setTimeout(() => navigator.geolocation.clearWatch(id), 30 * 60 * 1000);
    watch.current = () => {
      clearTimeout(stop);
      navigator.geolocation.clearWatch(id);
    };
  };

  const send = async () => {
    setPhase("sending");
    setError("");
    try {
      const pos = await currentPosition();
      const res = await publicApi.emergency(tag.code, { ...(pos || {}), scanId: tag.scanId });
      setResult(res);
      setPhase("sent");
      if (pos) setSharing(true);
      startTrail(res?.alertId);
    } catch (e) {
      setError(e.message);
      setPhase("confirm");
    }
  };

  if (phase === "sent") {
    return (
      <div className="mt-2">
        <StateCard icon={CheckCircle2} tone="good" title={t.emergencySent} text={t.emergencySentText} />
        {sharing ? (
          <p className="mt-4 flex items-center justify-center gap-2 text-[13px] font-semibold text-green-800">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-green-600" /> {t.liveSharing}
          </p>
        ) : null}
        {result?.medical?.length ? (
          <div className="mt-5 rounded-[20px] border-2 border-red-200 bg-white p-4">
            <p className="flex items-center gap-2 text-[15px] font-extrabold text-red-800">
              <HeartPulse size={18} /> {t.medicalInfo}
            </p>
            <dl className="mt-2 divide-y" style={{ borderColor: LINE }}>
              {result.medical.map((m) => (
                <div key={m.label} className="flex justify-between gap-4 py-2 text-[14px]">
                  <dt style={{ color: SOFT }}>{m.label}</dt>
                  <dd className="text-right font-semibold">{m.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
        <div className="mt-5 grid gap-2.5">
          <a href="tel:112" className="flex h-13.5 items-center justify-center gap-2 rounded-2xl bg-red-700 text-[16px] font-extrabold text-white">
            <Phone size={19} /> {t.call112}
          </a>
          {tag.type === "org" ? (
            <OrgCallButtons tag={tag} calls={result?.calls || tag.calls} t={t} first={{ className: "bg-white", style: { border: `1.5px solid ${INK}` } }} />
          ) : (
            <CallButton tag={{ ...tag, ...(result || {}) }} t={t} label={t.callFamily} className="bg-white" style={{ border: `1.5px solid ${INK}` }} />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mt-2">
      <button type="button" onClick={onBack} className="flex items-center gap-1 text-[13.5px] font-semibold" style={{ color: SOFT }}>
        <ArrowLeft size={16} /> {t.back}
      </button>
      <StateCard icon={Siren} tone="bad" title={isChild(tag) ? t.childAlone : t.medicalEmergency} text={t.emergencyHint}>
        {error ? <p className="mt-4 w-full rounded-xl bg-red-50 px-3 py-2 text-[13px] text-red-800">{error}</p> : null}
        <button
          type="button"
          onClick={send}
          disabled={phase === "sending"}
          className="mt-6 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-red-700 text-[16px] font-extrabold text-white disabled:opacity-60"
        >
          {phase === "sending" ? <Loader2 size={20} className="animate-spin" /> : <Siren size={20} />}
          {phase === "sending" ? t.emergencySending : t.confirmEmergency}
        </button>
        <a href="tel:112" className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white text-[15px] font-bold" style={{ border: `1px solid ${LINE}` }}>
          <Phone size={17} /> {t.call112}
        </a>
      </StateCard>
    </div>
  );
}

const loginLink = (to) => `/user/auth/login?redirect=${encodeURIComponent(to)}`;

/** Personal-QR request from a blank QR: name, mobile (OTP), address (map pin), trusted person's number. */
function RegisterForm({ code, t, onBack, onDone }) {
  const [form, setForm] = useState({ name: "", phone: "", address: "", trustedPhone: "", email: "", password: "", lat: null, lng: null });
  const pickerRef = useRef(null);
  const locatedRef = useRef(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const phone = form.phone.replace(/\D/g, "").slice(-10);
  const trustedPhone = form.trustedPhone.replace(/\D/g, "").slice(-10);

  const onPick = ({ address, lat, lng }) => setForm((f) => ({ ...f, lat, lng, address: address || f.address }));
  // Once the map is up, start from where they are standing.
  const onMapAvailability = (ok) => {
    if (!ok || locatedRef.current) return;
    locatedRef.current = true;
    pickerRef.current?.locate();
  };

  // Firebase phone OTP is loaded only if it is switched on, to keep this page light.
  const firebase = async () => {
    const mod = await import("@/core/firebase/phoneOtp");
    return mod.isFirebaseOtpEnabled() ? mod : null;
  };

  const sendOtp = async () => {
    setError("");
    if (form.name.trim().length < 2) return setError(t.fullName);
    if (!/^[6-9]\d{9}$/.test(phone)) return setError(t.mobile);
    if (form.address.trim().length < 5) return setError(t.address);
    if (!/^[6-9]\d{9}$/.test(trustedPhone)) return setError(t.trustedPhone);
    if (trustedPhone === phone) return setError(t.trustedSame);
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) return setError(t.email);
    if (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) return setError(t.passwordHint);
    setBusy(true);
    try {
      await publicApi.registerOtp(code, phone);
      const fb = await firebase();
      if (fb) await fb.sendPhoneOtp(phone);
      setOtpSent(true);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    setError("");
    if (!/^\d{4,6}$/.test(otp.trim())) return setError(t.otp);
    setBusy(true);
    try {
      const fb = await firebase();
      const proof = fb ? { firebaseToken: await fb.confirmPhoneOtp(phone, otp.trim()) } : { otp: otp.trim() };
      await publicApi.register(code, {
        name: form.name.trim(),
        phone,
        address: form.address.trim(),
        trustedPhone,
        email: form.email.trim(),
        password: form.password,
        ...(form.lat != null && form.lng != null ? { lat: form.lat, lng: form.lng } : {}),
        ...proof,
      });
      onDone();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-2">
      <button type="button" onClick={onBack} className="flex items-center gap-1 text-[13.5px] font-semibold" style={{ color: SOFT }}>
        <ArrowLeft size={16} /> {t.back}
      </button>
      <h1 className="mt-3 text-[22px] font-extrabold" style={heading}>{t.regTitle}</h1>
      <p className="mt-1 text-[13.5px] leading-relaxed" style={{ color: SOFT }}>{t.regText}</p>

      <div className="mt-5 space-y-4">
        <label className="block text-[13px] font-semibold">
          {t.fullName}
          <input className={inputCls} style={inputStyle} value={form.name} onChange={set("name")} maxLength={60} autoComplete="name" disabled={otpSent} />
        </label>
        <label className="block text-[13px] font-semibold">
          {t.mobile}
          <div className="relative">
            <span className="absolute left-4 top-1/2 mt-[3px] -translate-y-1/2 text-[15px]" style={{ color: SOFT }}>+91</span>
            <input
              className={`${inputCls} pl-12`}
              style={inputStyle}
              value={form.phone}
              onChange={set("phone")}
              inputMode="numeric"
              maxLength={14}
              autoComplete="tel-national"
              disabled={otpSent}
            />
          </div>
        </label>
        <div className="text-[13px] font-semibold">
          {t.address}
          <p className="mt-0.5 text-[12px] font-normal leading-snug" style={{ color: SOFT }}>{t.addressMapHint}</p>
          <div className="mt-2">
            <Suspense fallback={<div className="h-64 w-full animate-pulse rounded-2xl bg-white" style={{ border: `1px solid ${LINE}` }} />}>
              <SiteLocationPicker
                ref={pickerRef}
                value={{ address: form.address, lat: form.lat, lng: form.lng }}
                onPick={onPick}
                onAvailability={onMapAvailability}
                disabled={otpSent}
              />
            </Suspense>
          </div>
        </div>
        <label className="block text-[13px] font-semibold">
          <textarea
            className="mt-1.5 w-full resize-none rounded-2xl bg-white px-4 py-3 text-[15px] outline-none focus:ring-2"
            style={inputStyle}
            rows={3}
            value={form.address}
            onChange={set("address")}
            placeholder={t.addressPh}
            maxLength={300}
            disabled={otpSent}
            aria-label={t.address}
          />
        </label>
        <label className="block text-[13px] font-semibold">
          {t.trustedPhone}
          <p className="mt-0.5 flex items-start gap-1.5 text-[12px] font-normal leading-snug" style={{ color: SOFT }}>
            <Siren size={13} className="mt-0.5 shrink-0 text-red-600" /> {t.trustedHint}
          </p>
          <div className="relative">
            <span className="absolute left-4 top-1/2 mt-[3px] -translate-y-1/2 text-[15px]" style={{ color: SOFT }}>+91</span>
            <input
              className={`${inputCls} pl-12`}
              style={inputStyle}
              value={form.trustedPhone}
              onChange={set("trustedPhone")}
              inputMode="numeric"
              maxLength={14}
              autoComplete="off"
              required
              disabled={otpSent}
            />
          </div>
        </label>
        <div className="rounded-2xl bg-white p-4" style={{ border: `1px solid ${LINE}` }}>
          <p className="flex items-center gap-1.5 text-[13.5px] font-bold">
            <Lock size={14} /> {t.recoveryTitle}
          </p>
          <p className="mt-1 text-[12px] leading-snug" style={{ color: SOFT }}>{t.recoveryText}</p>
          <label className="mt-3 block text-[13px] font-semibold">
            {t.email}
            <input className={inputCls} style={inputStyle} type="email" value={form.email} onChange={set("email")} maxLength={120} autoComplete="email" disabled={otpSent} />
          </label>
          <label className="mt-3 block text-[13px] font-semibold">
            {t.password}
            <input
              className={inputCls}
              style={inputStyle}
              type="password"
              value={form.password}
              onChange={set("password")}
              maxLength={72}
              autoComplete="new-password"
              disabled={otpSent}
            />
            <span className="mt-1 block text-[11.5px] font-normal" style={{ color: SOFT }}>{t.passwordHint}</span>
          </label>
        </div>

        {otpSent ? (
          <div className="rounded-2xl bg-white p-4" style={{ border: `1px solid ${LINE}` }}>
            <p className="text-[12.5px]" style={{ color: SOFT }}>
              {t.otpSentTo} +91 {phone} ·{" "}
              <button type="button" className="font-semibold underline" onClick={() => (setOtpSent(false), setOtp(""))}>
                {t.change}
              </button>
            </p>
            <label className="mt-2 block text-[13px] font-semibold">
              {t.otp}
              <input
                className={`${inputCls} text-center font-mono text-[20px] tracking-[0.5em]`}
                style={inputStyle}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
              />
            </label>
            <button type="button" onClick={sendOtp} disabled={busy} className="mt-2 text-[12.5px] font-semibold underline" style={{ color: SOFT }}>
              {t.resend}
            </button>
          </div>
        ) : null}
      </div>

      {error ? <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-[13px] text-red-800">{error}</p> : null}

      <div className="mt-6">
        <PrimaryBtn loading={busy} disabled={busy} onClick={otpSent ? submit : sendOtp}>
          {otpSent ? t.submit : t.sendOtp}
        </PrimaryBtn>
      </div>
    </div>
  );
}

/** "Is this your QR?" — the owner signs in without OTP and goes to the Live Radar. */
function OwnerLoginSheet({ code, t, onClose }) {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError(t.loginId);
    if (!password) return setError(t.loginPassword);
    setBusy(true);
    try {
      const res = await publicApi.ownerLogin(code, { email: email.trim(), password });
      try {
        sessionStorage.setItem(RADAR_TOKEN_KEY, res.token);
      } catch {
        /* private mode: the token still travels in the route state */
      }
      navigate("/radar", { state: { token: res.token } });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={onClose}>
      <form onSubmit={submit} className="w-full max-w-[520px] rounded-t-[28px] bg-[#FBF8F3] p-5 pb-8" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-[19px] font-extrabold" style={heading}>
            <Lock size={18} /> {t.ownerLoginTitle}
          </h2>
          <button type="button" onClick={onClose} aria-label={t.cancel} className="rounded-full p-1.5" style={{ color: SOFT }}>
            <X size={20} />
          </button>
        </div>
        <p className="mt-1 text-[13px] leading-relaxed" style={{ color: SOFT }}>{t.ownerLoginText}</p>
        <label className="mt-4 block text-[13px] font-semibold">
          {t.loginId}
          <input className={inputCls} style={inputStyle} type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} autoComplete="username" autoCapitalize="none" />
        </label>
        <label className="mt-3 block text-[13px] font-semibold">
          {t.loginPassword}
          <input className={inputCls} style={inputStyle} type="password" value={password} onChange={(e) => setPassword(e.target.value)} maxLength={72} autoComplete="current-password" />
        </label>
        {error ? <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-[13px] text-red-800">{error}</p> : null}
        <div className="mt-5">
          <PrimaryBtn type="submit" loading={busy} disabled={busy}>{t.loginSubmit}</PrimaryBtn>
        </div>
        <p className="mt-2 text-center text-[11.5px]" style={{ color: SOFT }}>{t.loginLimit}</p>
      </form>
    </div>
  );
}

/** A blank printed QR: register it as yours, or link it to something. */
function Unclaimed({ tag, t }) {
  const [step, setStep] = useState("choose"); // choose | register | done | link
  const signedIn = isSignedIn();
  const linkTo = `/security/tags/new?code=${tag.code}`;

  if (step === "register") return <RegisterForm code={tag.code} t={t} onBack={() => setStep("choose")} onDone={() => setStep("done")} />;

  if (step === "done") {
    return (
      <StateCard icon={CheckCircle2} tone="good" title={t.regDoneTitle} text={t.regDoneText}>
        <ContinueLinks t={t} webTo={loginLink("/security")} />
      </StateCard>
    );
  }

  if (step === "link") {
    return (
      <div className="mt-2">
        <button type="button" onClick={() => setStep("choose")} className="flex items-center gap-1 text-[13.5px] font-semibold" style={{ color: SOFT }}>
          <ArrowLeft size={16} /> {t.back}
        </button>
        {signedIn ? (
          <StateCard icon={Link2} tone="gold" title={t.optLink} text={t.signedInText}>
            <Link
              to={linkTo}
              className="mt-6 flex h-[54px] w-full items-center justify-center gap-2 rounded-2xl text-[15.5px] font-bold text-white"
              style={{ backgroundColor: INK }}
            >
              <Link2 size={18} /> {t.linkNow}
            </Link>
            <ContinueLinks t={t} webTo={linkTo} />
          </StateCard>
        ) : (
          <StateCard icon={UserPlus} tone="gold" title={t.needAccountTitle} text={t.needAccountText}>
            <ContinueLinks t={t} webTo={loginLink(linkTo)} />
          </StateCard>
        )}
      </div>
    );
  }

  const options = [
    { key: "register", icon: UserRound, title: t.optSelf, text: t.optSelfText },
    { key: "link", icon: Package, title: t.optLink, text: t.optLinkText },
  ];
  return (
    <div className="mt-3">
      <div className="rounded-[24px] p-5 text-white" style={{ background: "linear-gradient(140deg,#24211D,#1C1A17 60%,#2E271C)" }}>
        <p className="font-mono text-[12.5px] tracking-[0.2em] text-white/60">{tag.displayCode}</p>
        <h1 className="mt-1 text-[22px] font-extrabold leading-tight" style={heading}>{t.newQrTitle}</h1>
        <p className="mt-1.5 text-[13.5px] leading-snug text-white/75">{t.newQrText}</p>
      </div>
      <div className="mt-4 space-y-3">
        {options.map((o) => (
          <button
            key={o.key}
            type="button"
            onClick={() => setStep(o.key)}
            className="flex w-full items-center gap-4 rounded-[20px] bg-white p-4 text-left transition active:scale-[0.99]"
            style={{ border: `1.5px solid ${LINE}` }}
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl" style={{ backgroundColor: "#F6EBD5", color: "#8A6420" }}>
              <o.icon size={24} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15.5px] font-bold leading-snug">{o.title}</span>
              <span className="mt-0.5 block text-[12.5px] leading-snug" style={{ color: SOFT }}>{o.text}</span>
            </span>
          </button>
        ))}
      </div>
      <p className="mt-4 text-center text-[12px]" style={{ color: SOFT }}>{t.oneQrOneThing}</p>
    </div>
  );
}

/** Ask once for this phone's location and hand it to the scan record (or say it was refused). */
function useScanLocation(scanId, enabled) {
  const [shared, setShared] = useState(null);
  useEffect(() => {
    if (!enabled || !scanId) return;
    if (!navigator.geolocation) {
      publicApi.sendLocation(scanId, { status: "unavailable" }).catch(() => {});
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lng, accuracy } = pos.coords;
        setShared({ lat, lng, accuracy });
        publicApi.sendLocation(scanId, { status: "shared", lat, lng, accuracy }).catch(() => {});
      },
      (err) => publicApi.sendLocation(scanId, { status: err.code === 1 ? "denied" : "unavailable" }).catch(() => {}),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  }, [scanId, enabled]);
  return shared;
}

export default function ScanPage() {
  const { code } = useParams();
  const [lang, setLang] = useState(() => ((navigator.language || "").toLowerCase().startsWith("hi") ? "hi" : "en"));
  const t = STRINGS[lang];
  const [tag, setTag] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [reasonKey, setReasonKey] = useState("");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [sent, setSent] = useState(null);
  const [website, setWebsite] = useState(""); // honeypot
  const [photo, setPhoto] = useState("");
  const [emergency, setEmergency] = useState(false);
  const [ownerLogin, setOwnerLogin] = useState(false);
  const idem = useRef(newIdemKey());

  const pickPhoto = async (file) => {
    if (!file) return;
    try {
      setPhoto(await photoToDataUrl(file));
    } catch (e) {
      setSendError(e.message);
    }
  };

  const load = async () => {
    setLoadError(false);
    try {
      setTag(await publicApi.getTag(code));
    } catch {
      setLoadError(true);
    }
  };

  useEffect(() => {
    document.title = "Shuzox QR";
    load();
  }, [code]);

  const located = useScanLocation(tag?.scanId, tag?.state === "active");
  const locationShared = Boolean(located);
  const reason = useMemo(() => tag?.reasons?.find((r) => r.key === reasonKey), [tag, reasonKey]);

  const choose = (key) => {
    setReasonKey(key);
    setSendError("");
    idem.current = newIdemKey();
  };

  const send = async () => {
    if (!reason) return;
    if (reason.noteRequired && note.trim().length < 3) {
      setSendError(t.note);
      return;
    }
    setSending(true);
    setSendError("");
    try {
      const result = await publicApi.sendAlert(code, {
        reasonKey,
        note: note.trim() || undefined,
        idemKey: idem.current,
        website: website || undefined,
        photo: photo || undefined,
        ...(located || {}),
      });
      if (result?.sent) setSent({ severity: result.severity || reason.severity });
      else if (result?.state) setTag((x) => ({ ...x, state: result.state }));
    } catch (e) {
      setSendError(e.message);
    } finally {
      setSending(false);
    }
  };

  if (loadError) {
    return (
      <Frame lang={lang} setLang={setLang}>
        <StateCard icon={WifiOff} title={t.offlineTitle} text={t.offlineText}>
          <button type="button" onClick={load} className="mt-6 h-12 rounded-2xl px-6 text-[15px] font-semibold text-white" style={{ backgroundColor: INK }}>
            {t.retry}
          </button>
        </StateCard>
      </Frame>
    );
  }

  if (!tag) {
    return (
      <Frame lang={lang} setLang={setLang}>
        <div className="mt-6 space-y-3">
          <div className="h-[120px] animate-pulse rounded-[22px] bg-[#EEE7DC]" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[64px] animate-pulse rounded-[18px] bg-[#EEE7DC]" />
          ))}
        </div>
      </Frame>
    );
  }

  if (tag.state === "unclaimed") {
    return (
      <Frame brand={tag.brandName} lang={lang} setLang={setLang}>
        <Unclaimed tag={tag} t={t} />
      </Frame>
    );
  }

  if (tag.state !== "active") {
    const map = {
      pending: [Clock, t.pendingTitle, t.pendingText],
      paused: [ShieldOff, t.pausedTitle, t.pausedText],
      unavailable: [ShieldOff, t.unavailableTitle, t.unavailableText],
      inactive: [ShieldOff, t.inactiveTitle, t.inactiveText],
    };
    const [Icon, title, text] = map[tag.state] || map.inactive;
    return (
      <Frame brand={tag.brandName} lang={lang} setLang={setLang}>
        <StateCard icon={Icon} title={title} text={text}>
          <a href="tel:112" className="mt-6 inline-flex h-12 items-center gap-2 rounded-2xl bg-white px-6 text-[15px] font-semibold" style={{ border: `1px solid ${LINE}` }}>
            <Phone size={17} /> {t.call112}
          </a>
        </StateCard>
      </Frame>
    );
  }

  if (sent) {
    const urgent = sent.severity === "critical" || tag.type === "person" || tag.type === "self";
    return (
      <Frame brand={tag.brandName} lang={lang} setLang={setLang}>
        <StateCard icon={CheckCircle2} tone="good" title={t.sentTitle} text={t.sentText}>
          {urgent ? (
            <div className="mt-6 w-full rounded-[20px] p-4 text-left" style={{ backgroundColor: "#FEE2E2", color: "#7F1D1D" }}>
              <p className="text-[14px] font-semibold">{t.emergency}</p>
              <a href="tel:112" className="mt-3 flex h-12 items-center justify-center gap-2 rounded-2xl bg-red-700 text-[15px] font-bold text-white">
                <Phone size={18} /> {t.call112}
              </a>
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setSent(null);
              setReasonKey("");
              setNote("");
              setPhoto("");
            }}
            className="mt-6 text-[14px] font-semibold underline underline-offset-4"
            style={{ color: SOFT }}
          >
            {t.another}
          </button>
        </StateCard>
      </Frame>
    );
  }

  if (emergency) {
    return (
      <Frame brand={tag.brandName} lang={lang} setLang={setLang}>
        <Emergency tag={tag} t={t} onBack={() => setEmergency(false)} />
      </Frame>
    );
  }

  const Icon = TYPE_ICONS[tag.type] || Package;
  const reasons = tag.reasons || [];
  // Whose number the Call button rings: the owner, or for a personal QR the person themself.
  const callName = tag.details?.find((d) => d.label === "Owner" || (tag.type === "self" && d.label === "Name"))?.value || "";

  return (
    <Frame brand={tag.brandName} lang={lang} setLang={setLang}>
      {tag.lost ? <LostBanner lost={tag.lost} t={t} /> : null}
      {/* What was scanned, and who to contact */}
      <div className="mt-5 rounded-[14px] bg-white p-4" style={{ border: `1px solid ${LINE}` }}>
        <div className="flex items-center gap-3.5">
          {tag.photoUrl ? (
            <img src={tag.photoUrl} alt="" className="h-14 w-14 shrink-0 rounded-full object-cover" />
          ) : (
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: "#F3EFE8", color: INK }}>
              <Icon size={24} strokeWidth={1.75} />
            </span>
          )}
          <div className="min-w-0">
            <p className="text-[12.5px] font-medium" style={{ color: SOFT }}>
              {t.youScanned}: {tag.typeTitle}
            </p>
            <p className="truncate text-[22px] font-bold leading-tight" style={heading}>
              {tag.label}
            </p>
            {tag.org ? (
              <p className="mt-1 flex items-center gap-1.5 truncate text-[13px]" style={{ color: SOFT }}>
                {tag.org.logoUrl ? <img src={tag.org.logoUrl} alt="" className="h-4 w-4 rounded object-cover" /> : null}
                {tag.org.name}
              </p>
            ) : null}
          </div>
        </div>

        {tag.details?.length ? (
          <dl className="mt-4" style={{ borderTop: `1px solid ${LINE}` }}>
            {tag.details.map((d) => (
              <div key={d.label} className="flex items-start justify-between gap-4 py-2.5" style={{ borderBottom: `1px solid ${LINE}` }}>
                <dt className="shrink-0 text-[13px]" style={{ color: SOFT }}>{d.label}</dt>
                <dd className="text-right text-[14px] font-semibold leading-snug">{d.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}

        {tag.type === "org" ? (
          <OrgCallButtons tag={tag} calls={tag.calls} t={t} first={{ className: "text-white", style: { backgroundColor: INK } }} />
        ) : (
          <CallButton tag={tag} t={t} label={`${t.call}${callName ? ` ${callName}` : ""}`} className="mt-4 text-white" style={{ backgroundColor: INK }} />
        )}
      </div>

      {tag.emergency ? (
        <button
          type="button"
          onClick={() => setEmergency(true)}
          className="mt-3 flex w-full items-center gap-3 rounded-[14px] bg-[#B91C1C] px-4 py-3.5 text-left text-white transition active:opacity-90"
        >
          <Siren size={22} className="shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block text-[15.5px] font-semibold">{isChild(tag) ? t.childAlone : t.medicalEmergency}</span>
            <span className="block text-[12.5px] text-white/80">{t.emergencyHint}</span>
          </span>
          <ChevronRight size={20} className="shrink-0 text-white/80" />
        </button>
      ) : null}

      <p className="mt-3 flex items-start gap-1.5 text-[11.5px] leading-snug" style={{ color: SOFT }}>
        <MapPin size={13} className="mt-0.5 shrink-0" />
        {locationShared ? t.locationShared : t.locationNote}
      </p>

      <p className="mt-6 text-[13px] font-semibold" style={{ color: SOFT }}>{t.emergencyNumbers}</p>
      <div className="mt-2 grid grid-cols-2 gap-2.5">
        <a href="tel:112" className="flex h-11 items-center justify-center gap-2 rounded-[12px] bg-white text-[14.5px] font-semibold text-[#B91C1C]" style={{ border: `1px solid ${LINE}` }}>
          <Phone size={16} /> {t.police112}
        </a>
        <a href="tel:108" className="flex h-11 items-center justify-center gap-2 rounded-[12px] bg-white text-[14.5px] font-semibold text-[#B91C1C]" style={{ border: `1px solid ${LINE}` }}>
          <Ambulance size={17} /> {t.ambulance108}
        </a>
      </div>

      {/* Message the owner */}
      {reasons.length ? (
        <>
          <h2 className="mt-7 text-[17px] font-bold" style={heading}>
            {t.whatsHappening}
          </h2>
          <p className="text-[13px]" style={{ color: SOFT }}>
            {t.pick}
          </p>

          <div className="mt-3 overflow-hidden rounded-[14px] bg-white" style={{ border: `1px solid ${LINE}` }} role="radiogroup">
            {reasons.map((r, i) => {
              const on = r.key === reasonKey;
              const critical = r.severity === "critical";
              const ReasonIcon = REASON_ICONS[r.key] || MessageSquare;
              return (
                <button
                  key={r.key}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => choose(r.key)}
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition"
                  style={{
                    borderTop: i ? `1px solid ${LINE}` : "none",
                    backgroundColor: on ? (critical ? "#FEF2F2" : "#F7F3EC") : "#fff",
                  }}
                >
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]"
                    style={{ backgroundColor: critical ? "#FEE2E2" : "#F3EFE8", color: critical ? "#B91C1C" : INK }}
                    aria-hidden="true"
                  >
                    <ReasonIcon size={18} strokeWidth={1.9} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold leading-snug">{plain(r.label)}</span>
                    {r.hint ? (
                      <span className="block text-[12.5px]" style={{ color: critical ? "#B91C1C" : SOFT }}>
                        {r.hint}
                      </span>
                    ) : null}
                  </span>
                  <span
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                    style={{ border: `2px solid ${on ? (critical ? "#DC2626" : INK) : "#CFC5B7"}` }}
                  >
                    {on ? <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: critical ? "#DC2626" : INK }} /> : null}
                  </span>
                </button>
              );
            })}
          </div>

          {reason ? (
            <div className="mt-4">
              <label className="block text-[13px] font-semibold" htmlFor="sec-note">
                {reason.noteRequired ? t.note : t.noteOptional}
              </label>
              <textarea
                id="sec-note"
                value={note}
                onChange={(e) => setNote(e.target.value.slice(0, 280))}
                rows={3}
                placeholder={t.notePlaceholder}
                className="mt-1.5 w-full resize-none rounded-2xl bg-white px-4 py-3 text-[15px] outline-none focus:ring-2"
                style={inputStyle}
              />
              <p className="text-right text-[11px]" style={{ color: SOFT }}>
                {note.length}/280
              </p>
              {photo ? (
                <div className="mt-2 flex items-center gap-3">
                  <img src={photo} alt="" className="h-16 w-16 rounded-xl object-cover" />
                  <button type="button" onClick={() => setPhoto("")} className="text-[13px] font-semibold text-red-700">
                    {t.removePhoto}
                  </button>
                </div>
              ) : (
                <label className="mt-2 flex cursor-pointer items-center gap-3 rounded-2xl bg-white px-4 py-3" style={{ border: `1px dashed ${LINE}` }}>
                  <Camera size={20} style={{ color: SOFT }} />
                  <span>
                    <span className="block text-[14px] font-semibold">{t.addPhoto}</span>
                    <span className="block text-[12px]" style={{ color: SOFT }}>{t.photoHint}</span>
                  </span>
                  <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => pickPhoto(e.target.files?.[0])} />
                </label>
              )}
            </div>
          ) : null}

          {/* Honeypot: hidden from people, irresistible to bots */}
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            aria-hidden="true"
            style={{ position: "absolute", left: "-10000px", width: 1, height: 1, opacity: 0 }}
          />

          {sendError ? <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-[13px] text-red-800">{sendError}</p> : null}

          <div className="sticky bottom-0 mt-auto pt-5" style={{ background: "linear-gradient(to top, #FBF8F3 75%, transparent)" }}>
            <button
              type="button"
              onClick={send}
              disabled={!reason || sending}
              className="flex h-13 w-full items-center justify-center gap-2 rounded-[12px] text-[16px] font-semibold text-white transition active:opacity-90 disabled:opacity-40"
              style={{ backgroundColor: reason?.severity === "critical" ? "#B91C1C" : INK }}
            >
              {sending ? <Loader2 size={20} className="animate-spin" /> : null}
              {sending ? t.sending : t.send}
            </button>
          </div>
        </>
      ) : null}

      {tag.type !== "org" ? (
        <button
          type="button"
          onClick={() => setOwnerLogin(true)}
          className="mt-6 flex h-11 w-full items-center justify-center gap-2 text-[14px] font-semibold underline-offset-4 hover:underline"
          style={{ color: SOFT }}
        >
          <Lock size={16} /> {t.ownerLogin}
        </button>
      ) : null}
      {ownerLogin ? <OwnerLoginSheet code={code} t={t} onClose={() => setOwnerLogin(false)} /> : null}
    </Frame>
  );
}
