import { Button, Div, H2, P } from "@/dom/elements";
import { Input } from "@/dom/forms";
import React, { useState, useEffect, useRef } from 'react';
import { FiX, FiShield } from "@/dom/react-icons";
import { motion, AnimatePresence } from "@/dom/motion";

const OtpVerificationModal = ({ isOpen, onClose, onVerify, loading }) => {
  const [otp, setOtp] = useState('');
  const inputRef = useRef(null);
  const isSubmittedRef = useRef(false);
  const onVerifyRef = useRef(onVerify);

  // Keep latest onVerify in a ref so useEffect doesn't depend on inline function identity
  useEffect(() => {
    onVerifyRef.current = onVerify;
  }, [onVerify]);

  useEffect(() => {
    if (isOpen) {
      setOtp('');
      isSubmittedRef.current = false;
      setTimeout(() => inputRef.current?.focus(), 100);
    } else {
      isSubmittedRef.current = false;
    }
  }, [isOpen]);

  useEffect(() => {
    if (otp.length === 4 && !isSubmittedRef.current && !loading) {
      isSubmittedRef.current = true;
      if (onVerifyRef.current) {
        onVerifyRef.current(otp);
      }
    }
  }, [otp, loading]);

  // Handle loading state changes (reset guard if request failed so user can retry)
  const prevLoading = useRef(loading);
  useEffect(() => {
    if (prevLoading.current && !loading && isOpen) {
      isSubmittedRef.current = false;
      setOtp('');
      inputRef.current?.focus();
    }
    prevLoading.current = loading;
  }, [loading, isOpen]);

  const handleChange = (e) => {
    const val = e.target.value.replace(/[^0-9]/g, '').slice(0, 4);
    if (val.length < 4) {
      isSubmittedRef.current = false;
    }
    setOtp(val);
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <Div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          className="bg-white w-full max-w-xs rounded-[20px] overflow-hidden shadow-2xl relative"
        >
          {/* Header */}
          <Div
            className="relative h-24 flex flex-col items-center justify-center p-3"
            style={{ background: 'linear-gradient(135deg, #FF6A00 0%, #8c2a26 100%)' }}
          >
            <Button
              onClick={onClose}
              className="absolute top-3 right-3 z-50 p-1.5 bg-black/20 backdrop-blur-md rounded-lg text-white transition-all active:scale-95"
            >
              <FiX className="w-4 h-4" />
            </Button>

            <Div className="w-9 h-9 bg-white/20 backdrop-blur-md rounded-lg flex items-center justify-center shadow-xs mb-1.5">
              <FiShield className="w-4 h-4 text-white" />
            </Div>
            <H2 className="text-white text-base font-bold tracking-tight">Payment Verification</H2>
          </Div>

          {/* Body */}
          <Div className="px-5 py-5">
            <Div className="text-center mb-4">
              <P className="text-gray-500 text-xs font-medium">
                Enter the 4-digit code sent to the customer
              </P>
            </Div>

            <Div className="flex justify-center mb-5">
              <Input
                ref={inputRef}
                type="number"
                value={otp}
                onChange={handleChange}
                disabled={loading}
                placeholder="0000"
                className="w-full text-center bg-gray-50/80 border border-gray-200 rounded-xl py-2.5 text-2xl font-black tracking-[0.4em] text-gray-900 outline-none focus:ring-2 focus:ring-[#FF6A00]/20 focus:border-[#FF6A00] transition-all placeholder:text-gray-200"
              />
            </Div>

            <Div className="flex justify-center">
              {loading ? (
                <Div className="text-[#FF6A00] text-xs font-bold animate-pulse">Verifying...</Div>
              ) : (
                <Div className="text-[10px] text-center text-gray-400">
                  Auto-verifying on entry
                </Div>
              )}
            </Div>
          </Div>
        </motion.div>
      </Div>
    </AnimatePresence>
  );
};

export default OtpVerificationModal;
