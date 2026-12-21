import { A, Button, Div, H2, P, Span, Strong } from "@/dom/elements";
import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from "@/modules/homeService/lib/router";
import { FiClock, FiLogOut, FiArrowLeft, FiX, FiPhone, FiMail } from "@/dom/react-icons";
import Logo from "@/modules/homeService/components/common/Logo";
import { themeColors } from "@/modules/homeService/theme";
import { getRegistrationStatus } from "@/modules/homeService/modules/vendor/services/authService";
import { configService } from "@/modules/homeService/services/configService";
import { getCleanSupportPhone } from "@/modules/homeService/utils/phoneUtils";

import { goTo as __hsGoTo } from "@/modules/homeService/lib/router";

import { hsLocal, hsSession } from "@/modules/homeService/lib/storage";

import { supportEmail as __hsSupportEmail } from "@/modules/homeService/lib/brand";

const PendingApproval = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const isRejected = location.state?.status === 'REJECTED' || location.state?.status === 'rejected' || location.state?.rejected;
  const isTrainingPending = location.state?.status === 'TRAINING_PENDING' || location.state?.status === 'training_pending';
  const reason = location.state?.reason || 'Your application did not meet our requirements.';
  // Only 'admin' (vendor asked admin to run their police verification) gets the longer estimate
  // below — a vendor who verified themselves keeps the original 24-48 hour message unchanged.
  const [pvMethod, setPvMethod] = useState(null);
  const [supportPhone, setSupportPhone] = useState('');

  useEffect(() => {
    configService.getSettings().then(res => {
      if (res?.settings?.supportPhone) setSupportPhone(res.settings.supportPhone);
    }).catch(() => {});
  }, []);

  const brandColor = '#FF6A00';

  useEffect(() => {
    let hasNotified = false;

    const checkStatus = async () => {
      if (hasNotified) return;

      let vendorId = hsSession.getItem('pendingVendorId');
      if (!vendorId) {
        try {
          const storedVendor = JSON.parse(hsLocal.getItem('vendorData') || '{}');
          vendorId = storedVendor._id || storedVendor.id;
        } catch {}
      }
      if (!vendorId || isRejected) return;

      try {
        const response = await getRegistrationStatus(vendorId);
        if (response.success && response.vendor) {
          hsLocal.setItem('vendorData', JSON.stringify(response.vendor));
          const status = response.vendor.approvalStatus?.toLowerCase();
          if (response.vendor.policeVerification?.method) {
            setPvMethod(response.vendor.policeVerification.method);
          }
          if (status === 'approved' && !hasNotified) {
            hasNotified = true;
            const toast = (await import("@/dom/toast")).toast;
            toast.success('🎉 Your account has been approved by Admin! Please complete training.', {
              id: 'vendor-approval-notification',
              duration: 6000
            });
            navigate('/vendor/verification');
          }
        }
      } catch (error) {
        console.error('Failed to check vendor status:', error);
      }
    };

    checkStatus();
    const interval = setInterval(checkStatus, 5000);
    return () => clearInterval(interval);
  }, [navigate, isRejected]);

  const handleBackToLogin = () => {
    // Clear any temporary tokens if they exist
    hsLocal.removeItem('vendorAccessToken');
    hsLocal.removeItem('vendorRefreshToken');
    hsLocal.removeItem('vendorData');
    hsLocal.removeItem('role');

    hsSession.removeItem('vendorAccessToken');
    hsSession.removeItem('vendorRefreshToken');
    hsSession.removeItem('vendorData');
    hsSession.removeItem('pendingVendorId');

    __hsGoTo('/vendor/login');
  };

  return (
    <Div className="h-[100dvh] bg-gray-50 flex flex-col justify-center py-4 px-4 relative overflow-hidden">
      {/* Decorative Background Elements */}
      <Div className="fixed inset-0 overflow-hidden pointer-events-none">
        <Div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-[#FF6A00] opacity-[0.03] rounded-full blur-3xl animate-floating" />
        <Div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-[#D68F35] opacity-[0.03] rounded-full blur-3xl animate-floating" style={{ animationDelay: '2s' }} />
      </Div>

      <Div className="relative z-10 text-center mb-3">
        <Logo className="h-10 w-auto mx-auto transform transition-transform duration-500" />
      </Div>

      <Div className="relative z-10 my-auto">
        <Div className="bg-white py-5 px-4 shadow-xl shadow-gray-200/50 rounded-2xl border border-gray-100 relative overflow-hidden animate-slide-in-bottom">
          <Div className={`absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r ${isRejected ? 'from-red-500 to-orange-500' : 'from-[#FF6A00] via-[#D68F35] to-[#FF6A00]'}`} />

          <Div className="text-center">
            <Div className={`mx-auto flex items-center justify-center h-12 w-12 rounded-full mb-3 ${isRejected ? 'bg-red-50' : 'bg-red-50'}`}>
              {isRejected ? (
                <FiX className="h-6 w-6 text-red-500" />
              ) : (
                <FiClock className="h-6 w-6 text-[#FF6A00]" />
              )}
            </Div>

            <H2 className="text-base font-extrabold text-gray-900 mb-1.5 tracking-tight">
              {isRejected ? 'Application Rejected' : 'Your Documents are Under Review'}
            </H2>

            <P className="text-xs text-gray-600 mb-3 leading-relaxed">
              {isRejected
                ? "We regret to inform you that your application has been rejected."
                : "Your verification documents have been submitted successfully. Our admin team is reviewing your profile and will approve your account shortly."}
            </P>

            <Div className="space-y-2.5">
              <Div className={`p-2.5 rounded-xl border ${isRejected ? 'bg-red-50 border-red-100' : 'bg-red-50/50 border-red-100'}`}>
                <P className={`text-[11px] ${isRejected ? 'text-red-700' : 'text-red-800'}`}>
                  {isRejected ? (
                    <><Strong>Reason:</Strong> {reason}</>
                  ) : pvMethod === 'admin' ? (
                    <>Since admin is handling your police verification, approval usually takes <Strong>7 to 10 days</Strong>. We will notify you once it's complete.</>
                  ) : (
                    <>Approval usually takes <Strong>24-48 hours</Strong>. We will notify you once it's complete.</>
                  )}
                </P>
              </Div>

              <Button
                onClick={handleBackToLogin}
                className="group relative w-full flex justify-center items-center py-2.5 px-4 border border-transparent text-xs font-bold rounded-xl text-white transition-all transform shadow-md overflow-hidden cursor-pointer active:scale-95"
                style={{
                  backgroundColor: brandColor,
                  boxShadow: `0 8px 12px -3px ${brandColor}4D`
                }}
              >
                <Span className="absolute inset-0 w-full h-full bg-white/10 transition-transform duration-700 -translate-x-full" />
                <FiArrowLeft className="mr-2 transition-transform" />
                Back to Login
              </Button>
            </Div>
          </Div>
        </Div>

        <P className="mt-3 text-center text-xs text-gray-500 flex items-center justify-center gap-2 flex-wrap">
          <Span>Need help?</Span>
          <A href={`mailto:${__hsSupportEmail()}`} className="inline-flex items-center gap-1 font-bold text-[#FF6A00]">
            <FiMail className="w-3.5 h-3.5" /> Contact Support
          </A>
          <A href={`tel:${getCleanSupportPhone(supportPhone)}`} className="inline-flex items-center gap-1 font-bold text-[#FF6A00]">
            <FiPhone className="w-3.5 h-3.5" /> Call Us
          </A>
        </P>
      </Div>
    </Div>
  );
};

export default PendingApproval;
