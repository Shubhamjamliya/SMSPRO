// @native
import { document } from "@/dom/browser";
import { Button, Div, H2, Label, P, Span } from "@/dom/elements";
import { Img } from "@/dom/media";
import { Form, Input } from "@/dom/forms";
import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link, useLocation } from "@/modules/homeService/lib/router";
import { FiUser, FiPhone, FiBriefcase, FiArrowRight, FiChevronDown, FiCheck, FiGift } from "@/dom/react-icons";
import { toast } from "@/dom/toast";
import { vendorTheme as themeColors } from "@/modules/homeService/theme";
import { register, sendRegisterOTP, verifyRegisterOTP } from "@/modules/homeService/modules/vendor/services/authService";
import api from "@/modules/homeService/services/api";
import LogoLoader from "@/modules/homeService/components/common/LogoLoader";
import Logo from "@/modules/homeService/components/common/Logo";
import loginIllustration from "@/modules/homeService/assets/images/loginpage.png";

import { hsLocal, hsSession } from "@/modules/homeService/lib/storage";

import { brandName as __hsBrandName } from "@/modules/homeService/lib/brand";

const VendorSignup = () => {
  const navigate = useNavigate();
  const location = useLocation();

  // Custom error toast helper to bypass global toast.error silencing
  const showError = (msg) => {
    toast(msg, { icon: '❌' });
  };

  const [formData, setFormData] = useState(() => {
    let initial = { name: '', phone: '', alternatePhone: '', professionIds: [], referralCode: '' };
    try {
      const saved = hsSession.getItem('vendorSignupDraft');
      return saved ? JSON.parse(saved) : { name: '', phone: '', alternatePhone: '', professionIds: [], referralCode: '' };
    } catch {
      return { name: '', phone: '', alternatePhone: '', professionIds: [], referralCode: '' };
    }
    return initial;
  });
  const [professions, setProfessions] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingProfessions, setLoadingProfessions] = useState(true);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  // Phone must be OTP-verified before Register can be tapped — verificationToken (bound to this
  // exact phone) is what register() actually submits; it's cleared any time the phone is edited
  // so a stale token can never be reused for a different number.
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [isPhoneVerified, setIsPhoneVerified] = useState(false);
  const [verificationToken, setVerificationToken] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);

  const resetPhoneVerification = () => {
    setOtpSent(false);
    setOtpCode('');
    setIsPhoneVerified(false);
    setVerificationToken('');
  };

  // Save draft form data to hsSession on change
  useEffect(() => {
    hsSession.setItem('vendorSignupDraft', JSON.stringify(formData));
  }, [formData]);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (!event.target.closest('#profession-dropdown-container')) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getSelectedLabels = () => {
    if (!formData.professionIds || formData.professionIds.length === 0) {
      return 'Select your professions';
    }
    const selectedObj = professions.filter(p => formData.professionIds.includes(p._id));
    return selectedObj.map(p => p.name).join(', ');
  };

  useEffect(() => {
    // Clear any existing vendor tokens on page load
    hsLocal.removeItem('vendorAccessToken');
    hsLocal.removeItem('vendorRefreshToken');
    hsLocal.removeItem('vendorData');

    // Fetch professions for dropdown
    const fetchProfessions = async () => {
      try {
        const response = await api.get('/public/professions');
        setProfessions(response.data?.data || []);
      } catch (err) {
        console.error('Error fetching professions:', err);
        showError('Failed to load professions');
      } finally {
        setLoadingProfessions(false);
      }
    };
    fetchProfessions();
  }, []);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    // Format Full Name to allow only letters and spaces
    const cleanValue = name === 'name' ? value.replace(/[^a-zA-Z\s]/g, '') : value;
    setFormData(prev => ({
      ...prev,
      [name]: cleanValue
    }));
  };

  const toggleProfession = (profId) => {
    setFormData(prev => {
      const current = prev.professionIds || [];
      if (current.includes(profId)) {
        return { ...prev, professionIds: current.filter(id => id !== profId) };
      } else {
        return { ...prev, professionIds: [...current, profId] };
      }
    });
  };

  const handleSendOtp = async () => {
    if (!formData.phone || !/^[6-9]\d{9}$/.test(formData.phone)) {
      showError('Please enter a valid 10-digit phone number starting with 6, 7, 8, or 9');
      return;
    }
    setSendingOtp(true);
    try {
      const response = await sendRegisterOTP(formData.phone);
      if (response.success) {
        setOtpSent(true);
        toast.success('OTP sent to your phone number');
      } else {
        showError(response.message || 'Failed to send OTP');
      }
    } catch (error) {
      if (error.response?.data?.code === 'ALREADY_REGISTERED') {
        showError('This phone number is already registered. Redirecting to Login...');
        setTimeout(() => {
          navigate('/vendor/login', { state: { phone: formData.phone } });
        }, 1500);
      } else {
        showError(error.response?.data?.message || 'Failed to send OTP');
      }
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!otpCode || otpCode.length !== 6) {
      showError('Please enter the 6-digit OTP');
      return;
    }
    setVerifyingOtp(true);
    try {
      const response = await verifyRegisterOTP(formData.phone, otpCode);
      if (response.success) {
        setVerificationToken(response.verificationToken);
        setIsPhoneVerified(true);
        toast.success('Phone number verified');
      } else {
        showError(response.message || 'Invalid OTP');
      }
    } catch (error) {
      showError(error.response?.data?.message || 'Invalid OTP');
    } finally {
      setVerifyingOtp(false);
    }
  };

  // Guards against a duplicate register() call reaching the backend before React re-renders the
  // submit button's disabled state (e.g. a fast double-tap, or Enter+click firing two submit
  // events) — a second call for the same phone hits the "already registered" conflict and
  // redirects to /vendor/login, silently overriding the first call's successful navigation to
  // /vendor/verification a moment later. isLoading alone doesn't close this window because it's
  // only set synchronously right before the first async call, not before this handler even starts.
  const isSubmittingRef = useRef(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;
    if (!formData.name || !/^[a-zA-Z\s]{2,}$/.test(formData.name.trim())) {
      showError('Full Name should contain only letters (at least 2 characters)');
      return;
    }
    if (!formData.phone || !/^[6-9]\d{9}$/.test(formData.phone)) {
      showError('Please enter a valid 10-digit phone number starting with 6, 7, 8, or 9');
      return;
    }
    if (!isPhoneVerified || !verificationToken) {
      showError('Please verify your phone number with OTP first');
      return;
    }
    if (formData.alternatePhone) {
      if (!/^[6-9]\d{9}$/.test(formData.alternatePhone)) {
        showError('Please enter a valid 10-digit alternate number starting with 6, 7, 8, or 9');
        return;
      }
      if (formData.alternatePhone === formData.phone) {
        showError('Alternate number cannot be the same as your phone number');
        return;
      }
    }
    if (!formData.professionIds || formData.professionIds.length === 0) {
      showError('Please select at least one profession');
      return;
    }

    const payload = {
      name: formData.name,
      businessName: formData.businessName,
      phone: formData.phone,
      alternatePhone: formData.alternatePhone || undefined,
      verificationToken,
      professionIds: formData.professionIds,
      professionId: formData.professionIds[0], // Fallback for backward compatibility
      referralCode: formData.referralCode
    };

    isSubmittingRef.current = true;
    setIsLoading(true);
    try {
      // If admin has the vendor privacy policy switched on, show it (with an "I agree" checkbox)
      // BEFORE registering — the consent page submits the registration once the vendor agrees.
      try {
        const policyRes = await api.get('/public/vendor-privacy-policy');
        if (policyRes.data?.success && policyRes.data.show) {
          navigate('/vendor/policy-consent', { state: { payload } });
          return;
        }
      } catch (policyErr) {
        console.error('Could not check vendor privacy policy, registering directly:', policyErr);
      }

      const response = await register(payload);
      if (response.success) {
        toast.success('Registration successful!');
        if (response.accessToken) {
          hsLocal.setItem('vendorAccessToken', response.accessToken);
          hsLocal.setItem('vendorRefreshToken', response.refreshToken);
          hsLocal.setItem('vendorData', JSON.stringify(response.vendor));
        } else {
          // Backend always returns tokens alongside success:true on registration — this should
          // never happen. Still go to the document-submission step rather than bouncing a
          // successfully-created vendor to the login page; ProtectedRoute will send them to
          // login itself if it turns out no token actually made it into storage.
          console.error('[Service Provider Register] success response missing accessToken:', response);
        }
        navigate('/vendor/verification');
      } else {
        showError(response.message || 'Registration failed');
      }
    } catch (error) {
      if (error.response?.data?.isPhoneConflict) {
        showError('Phone number already registered. Redirecting to Login...');
        setTimeout(() => {
          navigate('/vendor/login', { state: { phone: formData.phone } });
        }, 1500);
      } else {
        showError(error.response?.data?.message || 'Registration failed');
      }
    } finally {
      isSubmittingRef.current = false;
      setIsLoading(false);
    }
  };

  const brandColor = '#FF6A00';

  return (
    <Div className="min-h-[100dvh] bg-[#F4F5F8] flex flex-col justify-start relative font-['Montserrat']">
      <Div className="w-full max-w-md mx-auto bg-white flex flex-col min-h-[100dvh] relative animate-fade-in">

        {/* Top Section: Header Banner with Illustration */}
        <Div className="w-full h-[220px] relative flex items-center justify-center select-none border-b border-gray-100 overflow-hidden bg-[#F4F5F8]">

          {/* Illustration */}
          <Img
            src={loginIllustration}
            alt="Signup Illustration"
            loading="eager"
            fetchPriority="high"
            className="w-full h-full object-cover scale-105 transition-all duration-300"
            style={{ transform: 'scale(1.05)' }}
          />
        </Div>

        {/* Bottom Section: Form Fields */}
        <Div className="flex-1 bg-white px-7 py-6 flex flex-col justify-between">
          <Div>
            <H2 className="text-xl font-bold text-gray-900 tracking-tight">
              Service Provider Registration
            </H2>
            <P className="mt-1 text-xs text-gray-500 font-normal">
              Join {__hsBrandName()} to grow your business
            </P>

            <Div className="mt-4">
              <Form onSubmit={handleSubmit} className="space-y-3 animate-fade-in">
                {/* Full Name */}
                <Div>
                  <Label htmlFor="name" className="block text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-1.5">
                    Full Name
                  </Label>
                  <Div className="relative rounded-2xl border border-gray-200 overflow-hidden focus-within:border-[#FF6A00] focus-within:ring-1 focus-within:ring-[#FF6A00] transition-all">
                    <Div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-gray-400">
                      <FiUser />
                    </Div>
                    <Input
                      id="name"
                      name="name"
                      type="text"
                      required
                      value={formData.name}
                      onChange={handleInputChange}
                      className="block w-full pl-10 pr-4 py-2.5 bg-transparent border-0 text-sm text-gray-900 focus:outline-none focus:ring-0 focus:border-0"
                      placeholder="Your Name"
                    />
                  </Div>
                </Div>

                {/* Business Name */}
                <Div>
                  <Label htmlFor="businessName" className="block text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-1.5 flex justify-between items-center">
                    <Span>Business Name</Span>
                    <Span className="text-[10px] text-gray-400 font-normal normal-case">Optional</Span>
                  </Label>
                  <Div className="relative rounded-2xl border border-gray-200 overflow-hidden focus-within:border-[#FF6A00] focus-within:ring-1 focus-within:ring-[#FF6A00] transition-all">
                    <Div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-gray-400">
                      <FiBriefcase />
                    </Div>
                    <Input
                      id="businessName"
                      name="businessName"
                      type="text"
                      value={formData.businessName || ''}
                      onChange={handleInputChange}
                      className="block w-full pl-10 pr-4 py-2.5 bg-transparent border-0 text-sm text-gray-900 focus:outline-none focus:ring-0 focus:border-0"
                      placeholder="Your Business Name"
                    />
                  </Div>
                </Div>

                {/* Phone Number */}
                <Div>
                  <Label htmlFor="phone" className="block text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-1.5 flex justify-between items-center">
                    <Span>Phone Number</Span>
                    {isPhoneVerified && (
                      <Span className="text-[10px] text-emerald-600 font-bold flex items-center gap-1 normal-case">
                        <FiCheck className="w-3 h-3 stroke-[3]" /> Verified
                      </Span>
                    )}
                  </Label>
                  <Div className="flex gap-2">
                    <Div className="relative flex-1 rounded-2xl border border-gray-200 overflow-hidden focus-within:border-[#FF6A00] focus-within:ring-1 focus-within:ring-[#FF6A00] transition-all">
                      <Div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                        <Span className="text-gray-500 font-medium text-sm border-r border-gray-200 pr-3">+91</Span>
                      </Div>
                      <Input
                        id="phone"
                        name="phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        maxLength={10}
                        required
                        disabled={isPhoneVerified}
                        value={formData.phone}
                        onChange={(e) => {
                          let raw = e.target.value;
                          let digits = raw.replace(/\D/g, '');
                          if (digits.length > 10 && digits.startsWith('91')) {
                            digits = digits.slice(2);
                          } else if (digits.length > 10 && digits.startsWith('0')) {
                            digits = digits.slice(1);
                          }
                          digits = digits.slice(0, 10);
                          // Any edit to a verified/OTP-sent number invalidates that verification —
                          // the token from verifyRegisterOTP is bound to the exact old number.
                          resetPhoneVerification();
                          if (digits.length === 0) {
                            setFormData(p => ({ ...p, phone: '' }));
                            return;
                          }
                          if (/^[6-9]/.test(digits)) {
                            setFormData(p => ({ ...p, phone: digits }));
                          }
                        }}
                        className="block w-full pl-16 pr-4 py-2.5 bg-transparent border-0 text-sm text-gray-900 focus:outline-none focus:ring-0 focus:border-0 disabled:text-gray-500"
                        placeholder="98765 43210"
                      />
                    </Div>
                    {!isPhoneVerified && (
                      <Button
                        type="button"
                        onClick={handleSendOtp}
                        disabled={sendingOtp || !/^[6-9]\d{9}$/.test(formData.phone || '')}
                        className="px-4 rounded-2xl bg-[#FF6A00]/10 text-[#FF6A00] text-xs font-bold whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed transition-all active:scale-95"
                      >
                        {sendingOtp ? '...' : otpSent ? 'Resend' : 'Verify'}
                      </Button>
                    )}
                  </Div>

                  {/* OTP Entry — only shown after an OTP has been sent, until verified */}
                  {otpSent && !isPhoneVerified && (
                    <Div className="flex gap-2 mt-2 animate-fade-in">
                      <Input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="Enter 6-digit OTP"
                        className="flex-1 px-4 py-2.5 rounded-2xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:border-[#FF6A00] focus:ring-1 focus:ring-[#FF6A00] transition-all"
                      />
                      <Button
                        type="button"
                        onClick={handleVerifyOtp}
                        disabled={verifyingOtp || otpCode.length !== 6}
                        className="px-4 rounded-2xl bg-[#FF6A00] text-white text-xs font-bold whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed transition-all active:scale-95"
                      >
                        {verifyingOtp ? '...' : 'Submit'}
                      </Button>
                    </Div>
                  )}
                </Div>

                {/* Alternate Number (optional, not OTP-verified — must differ from the phone above) */}
                <Div>
                  <Label htmlFor="alternatePhone" className="block text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-1.5 flex justify-between items-center">
                    <Span>Alternate Number</Span>
                    <Span className="text-[10px] text-gray-400 font-normal normal-case">Optional</Span>
                  </Label>
                  <Div className="relative rounded-2xl border border-gray-200 overflow-hidden focus-within:border-[#FF6A00] focus-within:ring-1 focus-within:ring-[#FF6A00] transition-all">
                    <Div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                      <Span className="text-gray-500 font-medium text-sm border-r border-gray-200 pr-3">+91</Span>
                    </Div>
                    <Input
                      id="alternatePhone"
                      name="alternatePhone"
                      type="tel"
                      inputMode="tel"
                      maxLength={10}
                      value={formData.alternatePhone || ''}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, '').slice(0, 10);
                        if (digits.length === 0 || /^[6-9]/.test(digits)) {
                          setFormData(p => ({ ...p, alternatePhone: digits }));
                        }
                      }}
                      className="block w-full pl-16 pr-4 py-2.5 bg-transparent border-0 text-sm text-gray-900 focus:outline-none focus:ring-0 focus:border-0"
                      placeholder="Another number to reach you"
                    />
                  </Div>
                  {formData.alternatePhone && formData.alternatePhone === formData.phone && (
                    <P className="mt-1 text-[11px] text-red-500 font-medium">Alternate number must be different from your phone number.</P>
                  )}
                </Div>

                {/* Referral Code */}
                <Div>
                  <Label htmlFor="referralCode" className="block text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-1.5 flex justify-between items-center">
                    <Span>Referral Code</Span>
                    <Span className="text-[10px] text-gray-400 font-normal normal-case">Optional</Span>
                  </Label>
                  <Div className="relative rounded-2xl border border-gray-200 overflow-hidden focus-within:border-[#FF6A00] focus-within:ring-1 focus-within:ring-[#FF6A00] transition-all">
                    <Div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-gray-400">
                      <FiGift className="w-4 h-4" />
                    </Div>
                    <Input
                      id="referralCode"
                      name="referralCode"
                      type="text"
                      value={formData.referralCode || ''}
                      onChange={(e) => {
                        const val = e.target.value.toUpperCase();
                        setFormData(p => ({ ...p, referralCode: val }));
                      }}
                      className="block w-full pl-10 pr-4 py-2.5 bg-transparent border-0 text-sm text-gray-900 focus:outline-none focus:ring-0 focus:border-0"
                    />
                  </Div>
                </Div>

                {/* Profession Multi-Select Dropdown */}
                <Div id="profession-dropdown-container" className="relative">
                  <Label className="block text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-1.5 flex justify-between items-center">
                    <Span>Profession</Span>
                    {formData.professionIds.length > 0 && (
                      <Span className="text-[10px] text-[#FF6A00] font-bold">
                        {formData.professionIds.length} Selected
                      </Span>
                    )}
                  </Label>

                  {/* Dropdown Trigger Box */}
                  <Button
                    type="button"
                    onClick={() => setIsDropdownOpen(prev => !prev)}
                    className={`w-full flex items-center justify-between pl-4 pr-3 py-2.5 rounded-2xl border text-sm transition-all duration-200 bg-white text-left ${isDropdownOpen
                        ? 'border-[#FF6A00] ring-1 ring-[#FF6A00]'
                        : 'border-gray-200'
                      }`}
                  >
                    <Div className="flex items-center gap-3 min-w-0 pr-2">
                      <FiBriefcase className={`w-4 h-4 shrink-0 ${formData.professionIds.length > 0 ? 'text-[#FF6A00]' : 'text-gray-400'}`} />
                      <Span className={`truncate text-sm ${formData.professionIds.length > 0 ? 'text-gray-900 font-medium' : 'text-gray-400'}`}>
                        {getSelectedLabels()}
                      </Span>
                    </Div>
                    <FiChevronDown className={`w-4 h-4 text-gray-400 transition-transform duration-200 shrink-0 ${isDropdownOpen ? 'rotate-180 text-[#FF6A00]' : ''}`} />
                  </Button>

                  {/* Dropdown Options Popup */}
                  {isDropdownOpen && (
                    <Div className="absolute z-[100] left-0 right-0 mt-1 bg-white border border-gray-200 rounded-2xl shadow-2xl p-2 max-h-48 overflow-y-auto space-y-1 touch-pan-y overscroll-contain animate-in fade-in slide-in-from-top-2 duration-150">
                      {loadingProfessions ? (
                        <Div className="p-3 text-center text-xs text-gray-400">Loading professions...</Div>
                      ) : professions.length === 0 ? (
                        <Div className="p-3 text-center text-xs text-gray-400">No professions available</Div>
                      ) : (
                        professions.map(prof => {
                          const isSelected = formData.professionIds.includes(prof._id);
                          return (
                            <Button
                              key={prof._id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleProfession(prof._id);
                              }}
                              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all text-left ${isSelected
                                  ? 'bg-[#FF6A00]/10 text-[#FF6A00] font-semibold'
                                  : 'text-gray-700'
                                }`}
                            >
                              <Span>{prof.name}</Span>
                              <Div className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${isSelected ? 'bg-[#FF6A00] border-[#FF6A00] text-white' : 'border-gray-300 bg-white'
                                }`}>
                                {isSelected && <FiCheck className="w-3 h-3 stroke-[3]" />}
                              </Div>
                            </Button>
                          );
                        })
                      )}
                    </Div>
                  )}
                </Div>

                <Button
                  type="submit"
                  disabled={isLoading || !isPhoneVerified}
                  title={!isPhoneVerified ? 'Verify your phone number with OTP first' : undefined}
                  className="w-full py-3 mt-1 bg-[#FF6A00] disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-2xl transition-all duration-300 text-center flex justify-center items-center gap-2 shadow-lg shadow-[#FF6A00]/20 cursor-pointer active:scale-[0.98]"
                >
                  {isLoading ? (
                    <LogoLoader fullScreen={false} inline={true} size="w-5 h-5" />
                  ) : (
                    <>
                      <Span>Register</Span>
                      <FiArrowRight />
                    </>
                  )}
                </Button>
              </Form>
            </Div>
          </Div>

          {/* Footer Navigation */}
          <Div className="mt-3">
            <P className="text-center text-xs text-gray-500 font-medium">
              Already registered?{' '}
              <Link to="/vendor/login" className="text-[#FF6A00] font-semibold transition-colors">
                Login here
              </Link>
            </P>
            <P className="mt-2 text-center text-[10px] text-gray-400 font-normal">
              &copy; {new Date().getFullYear()} {__hsBrandName()}. All rights reserved.
            </P>
          </Div>
        </Div>

      </Div>

    </Div>
  );
};

export default VendorSignup;
