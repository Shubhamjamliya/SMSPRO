import { Button, Div, H1, Label, P, Span } from "@/dom/elements";
import { Img, SvgDefs, SvgLinearGradient, SvgPath, SvgRoot, SvgStop } from "@/dom/media";
import { Form, Input } from "@/dom/forms";
import { useId } from "react"
import { Link } from "@/dom/router"
import { ChevronRight, Loader2, AlertCircle, Mail } from "@/dom/lucide"

/**
 * Shared building blocks for the branded phone-OTP login screens
 * (user, restaurant and delivery apps). Each app picks a theme and
 * supplies its own hero/background around <PhoneLoginCard />.
 */

const COPPER_THEME = {
  accent: "text-[#E8732C]",
  link: "text-[#E8732C]",
  focus: "focus-within:border-[#E8732C] focus-within:ring-[#E8732C]/15",
  caret: "caret-[#E8732C]",
  button: "bg-gradient-to-r from-[#F08A3E] via-[#E06A26] to-[#B9471A] shadow-[0_12px_28px_-10px_rgba(224,106,38,0.75)]",
  bar: "from-[#F08A3E] to-[#B9471A]",
}

/** Every app shares the one copper look; the keys stay so callers can keep passing a theme. */
export const LOGIN_THEMES = {
  delivery: COPPER_THEME,
  user: COPPER_THEME,
  restaurant: COPPER_THEME,
  seller: COPPER_THEME,
  admin: COPPER_THEME,
}

export const LOGIN_BG = "bg-[#140b07]"

/** Dark copper background with glow, flowing ribbons and floating message tiles. */
export function LoginBackdrop({ tiles = true }) {
  return (
    <Div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <Div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[520px] h-[520px] rounded-full bg-[#E8732C]/25 blur-[110px]" />
      <Div className="absolute bottom-[-120px] -right-20 w-[380px] h-[380px] rounded-full bg-[#C2541F]/30 blur-[100px]" />
      <SvgRoot className="absolute inset-0 w-full h-full" viewBox="0 0 400 860" preserveAspectRatio="none">
        <SvgDefs>
          <SvgLinearGradient id="login-rib" x1="0" y1="0" x2="1" y2="1">
            <SvgStop offset="0" stopColor="#F3A06A" stopOpacity="0.55" />
            <SvgStop offset="1" stopColor="#7A2E10" stopOpacity="0.1" />
          </SvgLinearGradient>
        </SvgDefs>
        <SvgPath d="M-40 120 C 80 60, 60 260, -20 340" stroke="url(#login-rib)" strokeWidth="38" fill="none" />
        <SvgPath d="M440 520 C 320 560, 360 720, 440 760" stroke="url(#login-rib)" strokeWidth="44" fill="none" />
        <SvgPath d="M-20 780 C 120 700, 280 860, 420 720 L420 900 L-20 900 Z" fill="#2a160c" />
        <SvgPath d="M-20 790 C 120 710, 280 870, 420 730" stroke="#F3A06A" strokeOpacity="0.55" strokeWidth="1.5" fill="none" />
        <SvgPath d="M60 170 Q 200 80 340 170" stroke="#E8732C" strokeOpacity="0.35" strokeDasharray="2 7" fill="none" />
      </SvgRoot>
      {tiles && (<>
      <Div className="absolute top-[11%] left-[7%] -rotate-12 w-12 h-12 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-sm flex items-center justify-center shadow-lg">
        <Mail className="w-6 h-6 text-[#F3A06A]" />
      </Div>
      <Div className="absolute top-[9%] right-[7%] rotate-6 w-12 h-12 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-sm flex items-center justify-center shadow-lg">
        <Mail className="w-6 h-6 text-[#F3A06A]" />
      </Div>
      </>)}
    </Div>
  )
}

/** Logo + wordmark + tagline block shown above the login card. */
export function LoginBrandHeader({ companyName, compact = false, tagline = "Business Messaging Platform" }) {
  return (
    <Div className={`relative z-10 flex flex-col items-center text-center px-5 ${compact ? "pt-8 pb-5" : "pt-14 pb-8"}`}>
      <BrandLogo
        companyName={companyName}
        className={`${compact ? "w-14 h-14" : "w-24 h-24"} drop-shadow-[0_8px_24px_rgba(232,115,44,0.55)] transition-all`}
      />
      <BrandWordmark name={companyName} className="mt-3 text-3xl" baseClass="text-white" accentClass="text-[#E8732C]" />
      {!compact && tagline && (
        <P className="mt-2 text-[10px] font-medium tracking-[0.35em] uppercase text-white/60">{tagline}</P>
      )}
    </Div>
  )
}

/**
 * Full login screen frame: dark copper background, brand header, centred content, footer.
 * Wrap a <PhoneLoginCard /> (or any custom login form) in it.
 */
export function LoginShell({ companyName, children, keyboardInset = 0, tagline, footer, className = "" }) {
  return (
    <Div
      className={`relative min-h-screen w-full overflow-hidden ${LOGIN_BG} flex flex-col ${className}`}
      style={{ paddingBottom: keyboardInset ? keyboardInset + 24 : undefined }}
    >
      <LoginBackdrop />
      <LoginBrandHeader companyName={companyName} compact={!!keyboardInset} tagline={tagline} />
      <Div className="relative z-10 flex-1 px-5">
        <Div className="mx-auto w-full max-w-md">{children}</Div>
      </Div>
      <P
        className={`relative z-10 text-center text-[11px] text-white/50 py-6 tracking-[0.3em] uppercase ${keyboardInset ? "hidden" : ""}`}
      >
        {footer ?? `© ${new Date().getFullYear()} ${companyName || ""}`}
      </P>
    </Div>
  )
}

/** "SMS" + accented "PRO" style wordmark; accents a trailing "pro" if present. */
export function BrandWordmark({ name = "", className = "", baseClass = "text-slate-900", accentClass }) {
  const match = /^(.*?)(pro)$/i.exec(name.trim())
  return (
    <Span className={`font-extrabold tracking-[0.12em] uppercase ${className}`}>
      {match ? (
        <>
          <Span className={baseClass}>{match[1]}</Span>
          <Span className={accentClass}>{match[2]}</Span>
        </>
      ) : (
        <Span className={baseClass}>{name}</Span>
      )}
    </Span>
  )
}

/** SMSPRO logo (public/logo.jpg) shown as a rounded app-icon tile. */
export function BrandLogo({ companyName, className = "w-16 h-16" }) {
  return (
    <Img
      src="/logo.jpg"
      alt={companyName || "Logo"}
      className={`${className} object-cover rounded-2xl shadow-lg ring-1 ring-black/5`}
    />
  )
}

/** Shared class strings so every login form (phone, OTP, password) looks the same. */
export const LOGIN_LABEL = "text-[11px] font-bold uppercase tracking-wider text-slate-600"
export const LOGIN_FIELD =
  "flex items-center h-14 rounded-2xl bg-white border border-slate-200 transition-all duration-200 focus-within:border-[#E8732C] focus-within:ring-4 focus-within:ring-[#E8732C]/15"
export const LOGIN_INPUT =
  "flex-1 min-w-0 h-full bg-transparent border-0 outline-none ring-0 shadow-none focus:ring-0 px-3 text-base font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 caret-[#E8732C]"
export const LOGIN_OTP_BOX =
  "h-14 min-w-0 flex-1 max-w-12 rounded-2xl bg-white border-2 border-slate-200 text-center text-2xl font-bold text-slate-900 outline-none transition-all focus:border-[#E8732C] focus:ring-4 focus:ring-[#E8732C]/15"
export const LOGIN_BUTTON = `w-full h-[52px] rounded-2xl flex items-center justify-center gap-2 text-white font-semibold text-[15px] transition-all duration-200 ${COPPER_THEME.button} active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100`

/** Frosted white card with the "Welcome back" heading; wraps any login form. */
export function LoginCard({ title = "Welcome", accent = "back", subtitle, children, className = "", showTopBar = false }) {
  return (
    <Div
      className={`relative w-full rounded-[28px] bg-white/90 backdrop-blur-xl border border-white/70 shadow-[0_24px_60px_-20px_rgba(60,20,0,0.35)] px-6 pt-8 pb-7 ${className}`}
    >
      {showTopBar && (
        <Span className={`absolute top-3 left-1/2 -translate-x-1/2 h-1 w-14 rounded-full bg-gradient-to-r ${COPPER_THEME.bar}`} />
      )}
      <Div className="text-center mb-7">
        <H1 className="text-[28px] font-extrabold tracking-tight text-slate-900 leading-tight">
          {title} {accent && <Span className={COPPER_THEME.accent}>{accent}</Span>}
        </H1>
        {subtitle && <P className="mt-1.5 text-sm text-slate-500">{subtitle}</P>}
      </Div>
      {children}
    </Div>
  )
}

export function PhoneLoginCard({
  theme = "user",
  subtitle,
  phone,
  onPhoneChange,
  onSubmit,
  error,
  loading,
  disabled,
  inputRef,
  termsTo,
  privacyTo,
  hideTerms = false,
  showTopBar = false,
  className = "",
}) {
  const t = LOGIN_THEMES[theme] || LOGIN_THEMES.user
  const inputId = useId()

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!disabled && !loading) onSubmit?.()
  }

  return (
    <Div
      className={`relative w-full rounded-[28px] bg-white/90 backdrop-blur-xl border border-white/70 shadow-[0_24px_60px_-20px_rgba(60,20,0,0.35)] px-6 pt-8 pb-7 ${className}`}
    >
      {showTopBar && (
        <Span className={`absolute top-3 left-1/2 -translate-x-1/2 h-1 w-14 rounded-full bg-gradient-to-r ${t.bar}`} />
      )}

      <Div className="text-center mb-7">
        <H1 className="text-[28px] font-extrabold tracking-tight text-slate-900 leading-tight">
          Welcome <Span className={t.accent}>back</Span>
        </H1>
        {subtitle && <P className="mt-1.5 text-sm text-slate-500">{subtitle}</P>}
      </Div>

      <Form onSubmit={handleSubmit} noValidate className="space-y-5">
        <Div className="space-y-2">
          <Label htmlFor={inputId} className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
            Mobile number <Span className="text-red-500">*</Span>
          </Label>
          <Div
            className={`flex items-center h-14 rounded-2xl bg-white border transition-all duration-200 focus-within:ring-4 ${
              error ? "border-red-400 ring-4 ring-red-100" : `border-slate-200 ${t.focus}`
            }`}
          >
            <Span className="pl-4 pr-3 text-[15px] font-semibold text-slate-700">+91</Span>
            <Span className="w-px h-6 bg-slate-200" />
            <Input
              id={inputId}
              ref={inputRef}
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              enterKeyHint="done"
              maxLength={10}
              placeholder="10-digit number"
              value={phone}
              onChange={onPhoneChange}
              aria-invalid={error ? "true" : "false"}
              className={`flex-1 min-w-0 h-full bg-transparent border-0 outline-none px-3 text-base font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 ${t.caret}`}
            />
          </Div>
          {error && (
            <P className="flex items-center gap-1.5 pl-1 text-xs font-medium text-red-500">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
              {error}
            </P>
          )}
        </Div>

        <Button
          type="submit"
          disabled={disabled || loading}
          className={`w-full h-[52px] rounded-2xl flex items-center justify-center gap-2 text-white font-semibold text-[15px] transition-all duration-200 ${t.button} ${
            disabled || loading ? "opacity-60 cursor-not-allowed" : "active:scale-[0.98]"
          }`}
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Sending OTP…
            </>
          ) : (
            <>
              Continue
              <ChevronRight className="w-4 h-4" strokeWidth={2.5} />
            </>
          )}
        </Button>

        {!hideTerms && (
          <P className="text-center text-xs text-slate-500 leading-relaxed">
            By continuing you agree to our{" "}
            <Link to={termsTo} className={`${t.link} font-semibold `}>
              Terms &amp; Conditions
            </Link>{" "}
            and{" "}
            <Link to={privacyTo} className={`${t.link} font-semibold `}>
              Privacy Policy
            </Link>
          </P>
        )}
      </Form>
    </Div>
  )
}
