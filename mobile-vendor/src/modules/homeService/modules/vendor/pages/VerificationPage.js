import { FileReader } from "@/dom/browser";
import { Button, Div, H2, H3, Label, P, Span } from "@/dom/elements";
import { Form, Input } from "@/dom/forms";
import { Img } from "@/dom/media";
import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from "@/modules/homeService/lib/router";
import {
  FiShield,
  FiUploadCloud,
  FiClock,
  FiAlertCircle,
  FiArrowRight,
  FiArrowLeft,
  FiFileText,
  FiCalendar
} from "@/dom/react-icons";
import { toast } from "@/dom/toast";
import api from "@/modules/homeService/services/api";
import LogoLoader from "@/modules/homeService/components/common/LogoLoader";
import { useSocket } from "@/modules/homeService/context/SocketContext";

import { hsLocal, hsSession } from "@/modules/homeService/lib/storage";

import { brandName as __hsBrandName } from "@/modules/homeService/lib/brand";

const isPdfDocument = (url) => {
  if (!url || typeof url !== 'string') return false;
  const cleanUrl = url.split('?')[0].split('#')[0].toLowerCase();
  return (
    cleanUrl.endsWith('.pdf') ||
    url.startsWith('data:application/pdf') ||
    cleanUrl.includes('.pdf') ||
    cleanUrl.includes('/pdf/') ||
    cleanUrl.includes('format=pdf') ||
    cleanUrl.includes('/raw/upload/')
  );
};

const VerificationPage = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [vendor, setVendor] = useState(null);
  const [graceDays, setGraceDays] = useState(7);

  // The draft key MUST be scoped per-vendor — it was previously a single shared
  // 'vendorVerificationDraft' key with no vendor id in it and never cleared, so a brand-new
  // vendor registering on the same browser/device that a previous vendor had used to fill this
  // form (even partially — the autosave effect below fires on every keystroke) would see that
  // OTHER vendor's name, Aadhaar number, and uploaded photos pre-filled on their own blank form.
  const getVendorId = () => {
    try {
      const vd = JSON.parse(hsLocal.getItem('vendorData') || '{}');
      return vd.id || vd._id || null;
    } catch {
      return null;
    }
  };

  const getDraftKey = () => {
    const vendorId = getVendorId();
    return vendorId ? `vendorVerificationDraft_${vendorId}` : 'vendorVerificationDraft';
  };

  const getInitialDraft = () => {
    try {
      const key = getDraftKey();
      const saved = hsSession.getItem(key) || hsLocal.getItem(key);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  };

  const initialDraft = getInitialDraft();

  // Step 1: Basic Documents state (Aadhaar, PAN & Profile Photo)
  const [profilePhoto, setProfilePhoto] = useState(initialDraft.profilePhoto || '');
  const [aadharName, setAadharName] = useState(initialDraft.aadharName || '');
  const [aadharNumber, setAadharNumber] = useState(initialDraft.aadharNumber || '');
  const [aadharFront, setAadharFront] = useState(initialDraft.aadharFront || '');
  const [aadharBack, setAadharBack] = useState(initialDraft.aadharBack || '');
  const [panNumber, setPanNumber] = useState(initialDraft.panNumber || '');
  const [panDoc, setPanDoc] = useState(initialDraft.panDoc || '');
  // 4 generic, optional documents — skippable here, fillable later from Edit Profile.
  const [otherDoc1, setOtherDoc1] = useState(initialDraft.otherDoc1 || '');
  const [otherDoc2, setOtherDoc2] = useState(initialDraft.otherDoc2 || '');
  const [otherDoc3, setOtherDoc3] = useState(initialDraft.otherDoc3 || '');
  const [otherDoc4, setOtherDoc4] = useState(initialDraft.otherDoc4 || '');
  // Optional "I am GST Registered" checkbox — only when checked does the certificate upload
  // appear/become required. Drives Vendor.vendorType (unregistered vs registered), which admin
  // can later override from All Vendors.
  const [isGstRegistered, setIsGstRegistered] = useState(initialDraft.isGstRegistered || false);
  const [gstNumber, setGstNumber] = useState(initialDraft.gstNumber || '');
  const [gstCertificate, setGstCertificate] = useState(initialDraft.gstCertificate || '');
  const [pvMethod, setPvMethod] = useState(initialDraft.pvMethod || 'self'); // 'self' or 'admin'
  const [submittingDocs, setSubmittingDocs] = useState(false);

  // Step 2: Police Verification document state
  const [policeDoc, setPoliceDoc] = useState(initialDraft.policeDoc || '');
  const [submittingPV, setSubmittingPV] = useState(false);

  // State for tracking overall step
  const [step, setStep] = useState(initialDraft.step || 1);
  // 1 = Aadhaar & PAN Upload, 2 = Police Verification upload, then Subscription/Dashboard

  // Auto-save form draft on change so refresh never clears user input
  useEffect(() => {
    try {
      const draftObj = {
        profilePhoto,
        aadharName,
        aadharNumber,
        aadharFront,
        aadharBack,
        panNumber,
        panDoc,
        otherDoc1,
        otherDoc2,
        otherDoc3,
        otherDoc4,
        isGstRegistered,
        gstNumber,
        gstCertificate,
        pvMethod,
        policeDoc,
        step
      };
      const draftKey = getDraftKey();
      hsSession.setItem(draftKey, JSON.stringify(draftObj));
      hsLocal.setItem(draftKey, JSON.stringify(draftObj));
    } catch {
      try {
        const textDraftObj = {
          aadharName,
          aadharNumber,
          panNumber,
          otherDoc1,
          otherDoc2,
          otherDoc3,
          otherDoc4,
          isGstRegistered,
          gstNumber,
          pvMethod,
          step
        };
        const draftKey = getDraftKey();
        hsSession.setItem(draftKey, JSON.stringify(textDraftObj));
        hsLocal.setItem(draftKey, JSON.stringify(textDraftObj));
      } catch (err) {
        console.error('Failed to save verification draft:', err);
      }
    }
  }, [
    aadharName,
    aadharNumber,
    aadharFront,
    aadharBack,
    panNumber,
    panDoc,
    otherDoc1,
    otherDoc2,
    otherDoc3,
    otherDoc4,
    isGstRegistered,
    gstNumber,
    gstCertificate,
    pvMethod,
    policeDoc,
    step
  ]);

  // fetchStatus() can be triggered from more than one place — the mount effect and the socket
  // 'police_verification_approved' listener both call it, and if both land while the vendor is
  // already approved, each independently reaches the "approved" branch and fires its own
  // handleSubscriptionComplete()/navigate('/vendor/pending-approval') — two toasts stacked and
  // two back-to-back route transitions, which is what showed up as the screen repeatedly
  // blanking after admin approval. A ref (survives across the same mount, unlike a plain
  // variable) makes sure only the FIRST of those redundant checks actually acts.
  const hasLeftPageRef = useRef(false);

  useEffect(() => {
    const fetchGraceDays = async () => {
      try {
        const res = await api.get('/public/config');
        if (res.data?.success && res.data?.settings) {
          setGraceDays(res.data.settings.policeVerificationDays || 7);
        }
      } catch (err) {
        console.error('Failed to load dynamic grace days config:', err);
      }
    };
    fetchGraceDays();
  }, []);

  const fetchStatus = async () => {
    try {
      setLoading(true);
      const profileRes = await api.get('/vendors/profile');
      if (profileRes.data?.success) {
        const vendorData = profileRes.data.vendor;
        setVendor(vendorData);
        hsLocal.setItem('vendorData', JSON.stringify(vendorData));

        // Prepopulate basic documents if they exist, preserving any unsaved user draft entries
        if (vendorData.profilePhoto) {
          setProfilePhoto(prev => prev || vendorData.profilePhoto);
        }
        if (vendorData.aadhar) {
          const formattedName = (vendorData.aadhar.name || '').replace(/[^a-zA-Z\s]/g, '');
          if (formattedName) setAadharName(prev => prev || formattedName);
          if (vendorData.aadhar.number) setAadharNumber(prev => prev || vendorData.aadhar.number);
          if (vendorData.aadhar.document) setAadharFront(prev => prev || vendorData.aadhar.document);
          if (vendorData.aadhar.backDocument) setAadharBack(prev => prev || vendorData.aadhar.backDocument);
        } else if (vendorData.name) {
          const formattedVendorName = vendorData.name.replace(/[^a-zA-Z\s]/g, '');
          setAadharName(prev => prev || formattedVendorName);
        }
        if (vendorData.pan) {
          if (vendorData.pan.number) setPanNumber(prev => prev || vendorData.pan.number);
          if (vendorData.pan.document) setPanDoc(prev => prev || vendorData.pan.document);
        }
        if (vendorData.otherDocuments) {
          if (vendorData.otherDocuments.doc1) setOtherDoc1(prev => prev || vendorData.otherDocuments.doc1);
          if (vendorData.otherDocuments.doc2) setOtherDoc2(prev => prev || vendorData.otherDocuments.doc2);
          if (vendorData.otherDocuments.doc3) setOtherDoc3(prev => prev || vendorData.otherDocuments.doc3);
          if (vendorData.otherDocuments.doc4) setOtherDoc4(prev => prev || vendorData.otherDocuments.doc4);
        }
        if (vendorData.vendorType === 'registered') setIsGstRegistered(true);
        if (vendorData.gstin) setGstNumber(prev => prev || vendorData.gstin);
        if (vendorData.gstCertificate) setGstCertificate(prev => prev || vendorData.gstCertificate);

        const currentPvMethod = vendorData.policeVerification?.method || 'self';
        if (vendorData.policeVerification) {
          if (vendorData.policeVerification.documentUrl) setPoliceDoc(prev => prev || vendorData.policeVerification.documentUrl);
          setPvMethod(prev => prev || currentPvMethod);
        }

        const pvStatus = vendorData.policeVerification?.status || 'pending';
        const hasAadhar = vendorData.aadhar?.number && vendorData.aadhar?.document && vendorData.aadhar?.backDocument;
        const hasPan = vendorData.pan?.number && vendorData.pan?.document;
        const hasPV = vendorData.policeVerification?.documentUrl;
        const hasProfilePhoto = vendorData.profilePhoto;

        // Step 1: Profile photo, Aadhaar or PAN is missing
        if (!hasProfilePhoto || !hasAadhar || !hasPan) {
          setStep(1);
        }
        // Step 2: Aadhaar/PAN/Profile Photo are done, but Police Verification document is missing or not submitted
        else if (!hasPV && currentPvMethod === 'self') {
          setStep(2);
        }
        // If documents submitted (hasPV or pvMethod === admin), but vendor is NOT yet approved by Admin
        else if (vendorData.approvalStatus !== 'approved') {
          if (hasLeftPageRef.current) return;
          hasLeftPageRef.current = true;
          if (vendorData._id || vendorData.id) {
            hsSession.setItem('pendingVendorId', (vendorData._id || vendorData.id).toString());
          }
          navigate('/vendor/pending-approval', { replace: true });
          return;
        }
        // Docs approved by admin — training now lives in the dashboard (Training tile), not
        // registration. Proceed straight to subscription/dashboard.
        else {
          if (hasLeftPageRef.current) return;
          hasLeftPageRef.current = true;
          handleSubscriptionComplete();
        }
      }
    } catch (error) {
      console.error('Failed to fetch verification status', error);
      toast.error('Failed to load verification status');
    } finally {
      setLoading(false);
    }
  };

  const socket = useSocket();

  useEffect(() => {
    fetchStatus();
  }, []);

  useEffect(() => {
    if (!socket) return;

    const handleNotification = (notif) => {
      if (notif.type === 'police_verification_approved' || notif.type === 'police_verification_rejected') {
        toast(notif.message, {
          icon: notif.type === 'police_verification_approved' ? '✅' : '❌',
          duration: 6000
        });
        fetchStatus(); // Refresh to move to the next step
      }
    };

    socket.on('notification', handleNotification);
    return () => socket.off('notification', handleNotification);
  }, [socket]);

  const handleFileChange = (e, setter) => {
    const file = e.target.files[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error('File size must be less than 5MB');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setter(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const [fieldErrors, setFieldErrors] = useState({});

  const clearFieldError = (fieldName) => {
    if (fieldErrors[fieldName]) {
      setFieldErrors(prev => {
        const copy = { ...prev };
        delete copy[fieldName];
        return copy;
      });
    }
  };

  const validateStep1 = () => {
    const newErrors = {};

    // Profile Photo Validation
    if (!profilePhoto) {
      newErrors.profilePhoto = 'Upload your profile photo is required';
    }

    // Aadhaar Name Validation
    const trimmedName = (aadharName || '').trim();
    if (!trimmedName) {
      newErrors.aadharName = 'Name as on Aadhaar Card is required';
    } else if (trimmedName.length < 2) {
      newErrors.aadharName = 'Name must be at least 2 characters (letters only)';
    } else if (!/^[a-zA-Z\s]+$/.test(trimmedName)) {
      newErrors.aadharName = 'Aadhaar name can only contain letters and spaces';
    }

    // Aadhaar Number Validation (exactly 12 digits)
    if (!aadharNumber) {
      newErrors.aadharNumber = '12-digit Aadhaar Card Number is required';
    } else if (aadharNumber.length !== 12) {
      newErrors.aadharNumber = `Aadhaar Number must be exactly 12 digits (currently ${aadharNumber.length} digits)`;
    } else if (/^(\d)\1{11}$/.test(aadharNumber)) {
      newErrors.aadharNumber = 'Please enter a valid 12-digit Aadhaar Number';
    }

    // Aadhaar Front Document
    if (!aadharFront) {
      newErrors.aadharFront = 'Aadhaar Front Document is required';
    }

    // Aadhaar Back Document
    if (!aadharBack) {
      newErrors.aadharBack = 'Aadhaar Back Document is required';
    }

    // PAN Card Number Validation (10 alphanumeric: 5 letters, 4 digits, 1 letter)
    const cleanPan = (panNumber || '').trim().toUpperCase();
    const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
    if (!cleanPan) {
      newErrors.panNumber = '10-character PAN Card Number is required';
    } else if (cleanPan.length !== 10 || !panRegex.test(cleanPan)) {
      newErrors.panNumber = 'PAN Number must be 10 characters in format ABCDE1234F';
    }

    // PAN Card Document
    if (!panDoc) {
      newErrors.panDoc = 'PAN Card Document is required';
    }

    // GST Validation if Registered
    if (isGstRegistered) {
      const cleanGst = (gstNumber || '').trim().toUpperCase();
      const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
      if (!cleanGst) {
        newErrors.gstNumber = '15-character GSTIN Number is required';
      } else if (cleanGst.length !== 15) {
        newErrors.gstNumber = `GSTIN must be 15 characters (currently ${cleanGst.length} chars)`;
      } else if (!gstRegex.test(cleanGst)) {
        newErrors.gstNumber = 'Invalid GSTIN format (e.g. 22AAAAA0000A1Z5)';
      }

      if (!gstCertificate) {
        newErrors.gstCertificate = 'GST Registration Certificate is required';
      }
    }

    setFieldErrors(newErrors);

    if (Object.keys(newErrors).length > 0) {
      const firstError = Object.values(newErrors)[0];
      toast.error(firstError);
      return false;
    }
    return true;
  };

  const validateStep2 = () => {
    const newErrors = {};
    if (pvMethod === 'self' && !policeDoc) {
      newErrors.policeDoc = 'Police Verification Document is required for Self Verification';
    }
    setFieldErrors(newErrors);

    if (Object.keys(newErrors).length > 0) {
      const firstError = Object.values(newErrors)[0];
      toast.error(firstError);
      return false;
    }
    return true;
  };

  // Submit Step 1: Aadhaar & PAN + PV Method Selection
  const handleSubmitBasicDocs = async (e) => {
    e.preventDefault();

    if (!validateStep1()) return;

    const cleanPan = (panNumber || '').trim().toUpperCase();

    setSubmittingDocs(true);
    try {
      const res = await api.put('/vendors/profile', {
        profilePhoto,
        aadharName: (aadharName || '').trim(),
        aadharNumber,
        aadharDocument: aadharFront,
        aadharBackDocument: aadharBack,
        panNumber: cleanPan,
        panDocument: panDoc,
        // All 4 optional — only sent when the vendor actually chose to upload one here.
        ...(otherDoc1 ? { otherDocument1: otherDoc1 } : {}),
        ...(otherDoc2 ? { otherDocument2: otherDoc2 } : {}),
        ...(otherDoc3 ? { otherDocument3: otherDoc3 } : {}),
        ...(otherDoc4 ? { otherDocument4: otherDoc4 } : {}),
        isGstRegistered,
        ...(isGstRegistered ? { gstin: gstNumber.trim().toUpperCase(), gstCertificate } : {}),
        policeVerificationMethod: pvMethod
      });

      if (res.data.success) {
        toast.success('Basic documents submitted successfully!');
        setFieldErrors({});
        fetchStatus();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit basic documents');
    } finally {
      setSubmittingDocs(false);
    }
  };

  // Submit Step 2: Police Verification Document Upload
  const handleSubmitPVDocument = async (e) => {
    e.preventDefault();

    if (!validateStep2()) return;

    setSubmittingPV(true);
    try {
      if (pvMethod === 'self' && policeDoc) {
        await api.post('/vendors/verification/police', {
          documentUrl: policeDoc
        });
      }

      toast.success('Police verification documents submitted successfully!');
      setFieldErrors({});
      if (vendor?._id || vendor?.id) {
        hsSession.setItem('pendingVendorId', (vendor._id || vendor.id).toString());
      }
      navigate('/vendor/pending-approval', { replace: true });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit PV document');
    } finally {
      setSubmittingPV(false);
    }
  };

  const handleSubscriptionComplete = () => {
    // Subscription/Training are no longer a hard gate here — the dashboard itself shows them as
    // locked tiles (StatsCards.jsx) when inactive, so every approved vendor lands on the
    // dashboard regardless of subscription status, same as reopening the app later.
    toast.success(`Welcome to ${__hsBrandName()}!`);
    navigate('/vendor/dashboard', { replace: true });
  };

  const getGraceTimeRemaining = () => {
    if (!vendor?.policeVerification?.dueDate) return null;
    const diff = new Date(vendor.policeVerification.dueDate) - new Date();
    if (diff <= 0) return 'Expired';

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));

    if (days > 0) return `${days} days and ${hours} hours`;
    return `${hours} hour(s)`;
  };

  if (loading) {
    return (
      <Div className="min-h-screen flex items-center justify-center bg-gray-50">
        <LogoLoader />
      </Div>
    );
  }

  return (
    <Div className="min-h-screen bg-gray-50/50 py-4 px-3 flex flex-col justify-center relative">
      {/* Close X Button to return to Vendor Login */}
      <Button
        onClick={() => {
          hsLocal.removeItem('vendorAccessToken');
          hsLocal.removeItem('vendorRefreshToken');
          hsLocal.removeItem('vendorData');
          navigate('/vendor/login');
        }}
        className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white shadow-md border border-gray-200 flex items-center justify-center text-gray-500 transition-all z-50 cursor-pointer text-sm font-bold"
        aria-label="Close to Login"
        title="Back to Service Provider Login"
      >
        ✕
      </Button>

      <Div className="max-w-4xl w-full mx-auto space-y-4">

        {/* Step Indicator Header */}
        {step <= 2 && (
          <Div className="mb-4 text-center max-w-md mx-auto px-2">
            <Div className="flex items-center justify-center">
              <Div className={`flex items-center justify-center w-8 h-8 rounded-full font-bold text-white text-xs z-10 transition-all ${step >= 1 ? 'bg-[#FF6A00] shadow-lg shadow-[#FF6A00]/20' : 'bg-gray-300'}`}>1</Div>
              <Div className={`h-1 w-16 -ml-2 -mr-2 transition-all ${step >= 2 ? 'bg-[#FF6A00]' : 'bg-gray-300'}`}></Div>
              <Div className={`flex items-center justify-center w-8 h-8 rounded-full font-bold text-white text-xs z-10 transition-all ${step >= 2 ? 'bg-[#FF6A00] shadow-lg shadow-[#FF6A00]/20' : 'bg-gray-300'}`}>2</Div>
            </Div>
            <Div className="grid grid-cols-2 mt-2 text-xs font-bold text-gray-500 max-w-[220px] mx-auto">
              <Span className={`text-center ${step >= 1 ? 'text-[#FF6A00]' : ''}`}>Identity Docs</Span>
              <Span className={`text-center ${step >= 2 ? 'text-[#FF6A00]' : ''}`}>Police Verif.</Span>
            </Div>
          </Div>
        )}

        {/* STEP 1: Aadhaar & PAN Upload */}
        {step === 1 && (
          <Div className="bg-transparent p-0 animate-fade-in max-w-3xl mx-auto">
            <Div className="flex items-center justify-center gap-3 mb-6">
              <FiShield className="text-3xl text-[#FF6A00]" />
              <H2 className="text-xl font-black text-gray-800">Identify Proof Verification</H2>
            </Div>

            {vendor?.approvalStatus === 'rejected' && (
              <Div className="mb-6 p-4 bg-red-50 border border-red-100 rounded-2xl text-left">
                <Div className="flex items-start gap-2 text-red-600 mb-1">
                  <FiAlertCircle className="mt-0.5 shrink-0" />
                  <Span className="font-bold text-sm">Application Rejected / Resubmission Required</Span>
                </Div>
                <P className="text-xs text-red-500 ml-6">
                  {vendor.policeVerification?.rejectionReason || 'Please resubmit valid documents for review.'}
                </P>
              </Div>
            )}

            <Form onSubmit={handleSubmitBasicDocs} className="space-y-6 text-left">
              {/* Profile Photo Section */}
              <Div className="bg-gray-50/50 p-4 rounded-2xl border border-gray-100 space-y-4">
                <H3 className="font-bold text-sm text-gray-800 flex items-center gap-2">
                  <Span className="w-5 h-5 rounded-full bg-[#FF6A00]/10 text-[#FF6A00] flex items-center justify-center text-[10px] font-black">1</Span>
                  Upload Your Profile Photo <Span className="text-red-500">*</Span>
                </H3>
                <Div className="flex flex-col items-center gap-4">
                  {profilePhoto ? (
                    <Div className="relative w-28 h-28 rounded-full overflow-hidden border-2 border-[#FF6A00] shadow-md shrink-0">
                      <Img src={profilePhoto} alt="Profile Preview" className="w-full h-full object-cover" />
                      <Button
                        type="button"
                        onClick={() => setProfilePhoto('')}
                        className="absolute top-1 right-1 p-1 bg-red-600 text-white rounded-full transition text-xs"
                        title="Remove Photo"
                      >
                        ✕
                      </Button>
                    </Div>
                  ) : (
                    <Div className={`relative border-2 border-dashed rounded-full w-28 h-28 flex flex-col items-center justify-center p-2 text-center cursor-pointer transition shrink-0 ${
                      fieldErrors.profilePhoto ? 'border-red-400 bg-red-50/20' : 'border-gray-300 bg-white'
                    }`}>
                      <FiUploadCloud className="text-2xl text-gray-400 mb-1" />
                      <Span className="text-[11px] text-gray-600 font-bold leading-tight">Upload Photo</Span>
                      <Input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          handleFileChange(e, (res) => {
                            setProfilePhoto(res);
                            clearFieldError('profilePhoto');
                          });
                        }}
                        className="absolute inset-0 opacity-0 cursor-pointer"
                      />
                    </Div>
                  )}
                  <Div className="text-xs text-gray-500 space-y-1 text-center">
                    <P className="font-semibold text-gray-700">Clear face photo recommended</P>
                    <P>Upload a clear, front-facing portrait photo of yourself for verification and customer trust. (Max 5MB)</P>
                    {fieldErrors.profilePhoto && (
                      <P className="text-red-500 text-xs font-semibold flex items-center gap-1 justify-center mt-1">
                        <FiAlertCircle className="w-3.5 h-3.5 shrink-0" /> {fieldErrors.profilePhoto}
                      </P>
                    )}
                  </Div>
                </Div>
              </Div>

              {/* Aadhaar Section */}
              <Div className="bg-gray-50/50 p-4 rounded-2xl border border-gray-100 space-y-4">
                <H3 className="font-bold text-sm text-gray-800 flex items-center gap-2">
                  <Span className="w-5 h-5 rounded-full bg-[#FF6A00]/10 text-[#FF6A00] flex items-center justify-center text-[10px] font-black">2</Span>
                  Aadhaar Card Details
                </H3>
                <Div className="grid grid-cols-1 gap-4">
                  <Div>
                    <Label className="block text-xs font-semibold text-gray-600 mb-1.5">
                      Name as on Aadhaar Card <Span className="text-red-500">*</Span>
                    </Label>
                    <Input
                      type="text"
                      value={aadharName}
                      onChange={(e) => {
                        // Allow only letters and single space between words (no leading space, no double space)
                        const formatted = e.target.value
                          .replace(/[^a-zA-Z\s]/g, '')
                          .replace(/^\s+/g, '')
                          .replace(/\s{2,}/g, ' ');
                        setAadharName(formatted);
                        clearFieldError('aadharName');
                      }}
                      onBlur={() => {
                        // Capitalize each word nicely on blur
                        if (aadharName) {
                          const titleCase = aadharName
                            .trim()
                            .replace(/\s+/g, ' ')
                            .toLowerCase()
                            .split(' ')
                            .map(word => word.charAt(0).toUpperCase() + word.slice(1))
                            .join(' ');
                          setAadharName(titleCase);
                        }
                      }}
                      placeholder="e.g. John Doe (Letters only)"
                      className={`w-full px-4 py-3 text-sm border rounded-xl focus:outline-none focus:ring-2 transition-all bg-white ${
                        fieldErrors.aadharName ? 'border-red-400 bg-red-50/20 focus:ring-red-500/20 focus:border-red-500' : 'border-gray-200 focus:ring-[#FF6A00]/20 focus:border-[#FF6A00]'
                      }`}
                    />
                    {fieldErrors.aadharName && (
                      <P className="text-red-500 text-xs mt-1 font-semibold flex items-center gap-1">
                        <FiAlertCircle className="w-3.5 h-3.5 shrink-0" /> {fieldErrors.aadharName}
                      </P>
                    )}
                  </Div>
                  <Div>
                    <Label className="block text-xs font-semibold text-gray-600 mb-1.5">
                      Aadhaar Card Number <Span className="text-red-500">*</Span>
                    </Label>
                    <Input
                      type="tel"
                      maxLength={12}
                      value={aadharNumber}
                      onChange={(e) => {
                        setAadharNumber(e.target.value.replace(/\D/g, '').slice(0, 12));
                        clearFieldError('aadharNumber');
                      }}
                      placeholder="12-digit Aadhaar Number"
                      className={`w-full px-4 py-3 text-sm border rounded-xl focus:outline-none focus:ring-2 transition-all bg-white ${
                        fieldErrors.aadharNumber ? 'border-red-400 bg-red-50/20 focus:ring-red-500/20 focus:border-red-500' : 'border-gray-200 focus:ring-[#FF6A00]/20 focus:border-[#FF6A00]'
                      }`}
                    />
                    {fieldErrors.aadharNumber && (
                      <P className="text-red-500 text-xs mt-1 font-semibold flex items-center gap-1">
                        <FiAlertCircle className="w-3.5 h-3.5 shrink-0" /> {fieldErrors.aadharNumber}
                      </P>
                    )}
                  </Div>
                </Div>
                <Div className="grid grid-cols-1 gap-4">
                  <Div>
                    <Label className="block text-xs font-semibold text-gray-600 mb-1.5">
                      Aadhaar Front (Photo or PDF) <Span className="text-red-500">*</Span>
                    </Label>
                    {aadharFront ? (
                      <Div className="relative rounded-xl overflow-hidden border border-gray-200 aspect-[4/3] bg-gray-50 flex items-center justify-center">
                        {isPdfDocument(aadharFront) ? (
                          <Div className="flex flex-col items-center justify-center p-4 text-center">
                            <Span className="text-4xl mb-2">📄</Span>
                            <Span className="text-xs font-bold text-gray-700 max-w-[180px] truncate">Aadhaar_Front.pdf</Span>
                            <Span className="text-[10px] text-gray-400 mt-1">PDF Document</Span>
                          </Div>
                        ) : (
                          <Img src={aadharFront} alt="Aadhaar Front" className="w-full h-full object-cover" />
                        )}
                        <Button type="button" onClick={() => setAadharFront('')} className="absolute top-2 right-2 p-1.5 bg-red-600 text-white rounded-full transition">✕</Button>
                      </Div>
                    ) : (
                      <Div className={`relative border-2 border-dashed rounded-xl transition aspect-[4/3] flex flex-col items-center justify-center p-4 text-center cursor-pointer ${
                        fieldErrors.aadharFront ? 'border-red-400 bg-red-50/20' : 'border-gray-200'
                      }`}>
                        <FiUploadCloud className="text-3xl text-gray-400 mb-2" />
                        <Span className="text-xs text-gray-600 font-bold">Upload Aadhaar Front</Span>
                        <Span className="text-[10px] text-gray-400 mt-0.5">Photo or PDF (Max 5MB)</Span>
                        <Input type="file" accept="image/*,.pdf,application/pdf" onChange={(e) => { handleFileChange(e, (res) => { setAadharFront(res); clearFieldError('aadharFront'); }); }} className="absolute inset-0 opacity-0 cursor-pointer" />
                      </Div>
                    )}
                    {fieldErrors.aadharFront && (
                      <P className="text-red-500 text-xs mt-1 font-semibold flex items-center gap-1">
                        <FiAlertCircle className="w-3.5 h-3.5 shrink-0" /> {fieldErrors.aadharFront}
                      </P>
                    )}
                  </Div>
                  <Div>
                    <Label className="block text-xs font-semibold text-gray-600 mb-1.5">
                      Aadhaar Back (Photo or PDF) <Span className="text-red-500">*</Span>
                    </Label>
                    {aadharBack ? (
                      <Div className="relative rounded-xl overflow-hidden border border-gray-200 aspect-[4/3] bg-gray-50 flex items-center justify-center">
                        {isPdfDocument(aadharBack) ? (
                          <Div className="flex flex-col items-center justify-center p-4 text-center">
                            <Span className="text-4xl mb-2">📄</Span>
                            <Span className="text-xs font-bold text-gray-700 max-w-[180px] truncate">Aadhaar_Back.pdf</Span>
                            <Span className="text-[10px] text-gray-400 mt-1">PDF Document</Span>
                          </Div>
                        ) : (
                          <Img src={aadharBack} alt="Aadhaar Back" className="w-full h-full object-cover" />
                        )}
                        <Button type="button" onClick={() => setAadharBack('')} className="absolute top-2 right-2 p-1.5 bg-red-600 text-white rounded-full transition">✕</Button>
                      </Div>
                    ) : (
                      <Div className={`relative border-2 border-dashed rounded-xl transition aspect-[4/3] flex flex-col items-center justify-center p-4 text-center cursor-pointer ${
                        fieldErrors.aadharBack ? 'border-red-400 bg-red-50/20' : 'border-gray-200'
                      }`}>
                        <FiUploadCloud className="text-3xl text-gray-400 mb-2" />
                        <Span className="text-xs text-gray-600 font-bold">Upload Aadhaar Back</Span>
                        <Span className="text-[10px] text-gray-400 mt-0.5">Photo or PDF (Max 5MB)</Span>
                        <Input type="file" accept="image/*,.pdf,application/pdf" onChange={(e) => { handleFileChange(e, (res) => { setAadharBack(res); clearFieldError('aadharBack'); }); }} className="absolute inset-0 opacity-0 cursor-pointer" />
                      </Div>
                    )}
                    {fieldErrors.aadharBack && (
                      <P className="text-red-500 text-xs mt-1 font-semibold flex items-center gap-1">
                        <FiAlertCircle className="w-3.5 h-3.5 shrink-0" /> {fieldErrors.aadharBack}
                      </P>
                    )}
                  </Div>
                </Div>
              </Div>

              {/* PAN Section */}
              <Div className="bg-gray-50/50 p-4 rounded-2xl border border-gray-100 space-y-4">
                <H3 className="font-bold text-sm text-gray-800 flex items-center gap-2">
                  <Span className="w-5 h-5 rounded-full bg-[#FF6A00]/10 text-[#FF6A00] flex items-center justify-center text-[10px] font-black">2</Span>
                  PAN Card Details
                </H3>
                <Div>
                  <Label className="block text-xs font-semibold text-gray-600 mb-1.5">
                    PAN Card Number <Span className="text-red-500">*</Span>
                  </Label>
                  <Input
                    type="text"
                    maxLength={10}
                    value={panNumber}
                    onChange={(e) => {
                      setPanNumber(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10));
                      clearFieldError('panNumber');
                    }}
                    placeholder="10-character PAN Number (e.g. ABCDE1234F)"
                    className={`w-full px-4 py-3 text-sm border rounded-xl focus:outline-none focus:ring-2 transition-all bg-white uppercase ${
                      fieldErrors.panNumber ? 'border-red-400 bg-red-50/20 focus:ring-red-500/20 focus:border-red-500' : 'border-gray-200 focus:ring-[#FF6A00]/20 focus:border-[#FF6A00]'
                    }`}
                  />
                  {fieldErrors.panNumber && (
                    <P className="text-red-500 text-xs mt-1 font-semibold flex items-center gap-1">
                      <FiAlertCircle className="w-3.5 h-3.5 shrink-0" /> {fieldErrors.panNumber}
                    </P>
                  )}
                </Div>
                <Div>
                  <Label className="block text-xs font-semibold text-gray-600 mb-1.5">
                    PAN Card Document (Photo or PDF) <Span className="text-red-500">*</Span>
                  </Label>
                  {panDoc ? (
                    <Div className="relative rounded-xl overflow-hidden border border-gray-200 max-w-sm aspect-[16/9] bg-gray-50 flex items-center justify-center">
                      {isPdfDocument(panDoc) ? (
                        <Div className="flex flex-col items-center justify-center p-4 text-center">
                          <Span className="text-4xl mb-2">📄</Span>
                          <Span className="text-xs font-bold text-gray-700 max-w-[200px] truncate">PAN_Document.pdf</Span>
                          <Span className="text-[10px] text-gray-400 mt-1">PDF Document</Span>
                        </Div>
                      ) : (
                        <Img src={panDoc} alt="PAN Card" className="w-full h-full object-cover" />
                      )}
                      <Button type="button" onClick={() => setPanDoc('')} className="absolute top-2 right-2 p-1.5 bg-red-600 text-white rounded-full transition">✕</Button>
                    </Div>
                  ) : (
                    <Div className={`relative border-2 border-dashed rounded-xl transition max-w-sm aspect-[16/9] flex flex-col items-center justify-center p-4 text-center cursor-pointer ${
                      fieldErrors.panDoc ? 'border-red-400 bg-red-50/20' : 'border-gray-200'
                    }`}>
                      <FiUploadCloud className="text-3xl text-gray-400 mb-2" />
                      <Span className="text-xs text-gray-600 font-bold">Upload PAN Document</Span>
                      <Span className="text-[10px] text-gray-400 mt-0.5">Photo or PDF (Max 5MB)</Span>
                      <Input type="file" accept="image/*,.pdf,application/pdf" onChange={(e) => { handleFileChange(e, (res) => { setPanDoc(res); clearFieldError('panDoc'); }); }} className="absolute inset-0 opacity-0 cursor-pointer" />
                    </Div>
                  )}
                  {fieldErrors.panDoc && (
                    <P className="text-red-500 text-xs mt-1 font-semibold flex items-center gap-1">
                      <FiAlertCircle className="w-3.5 h-3.5 shrink-0" /> {fieldErrors.panDoc}
                    </P>
                  )}
                </Div>
              </Div>

              {/* Other Documents — fully optional, skippable here and fillable later from
                  Edit Profile if left blank. Generic slots (no fixed document type), same
                  base64-upload pattern as Aadhaar/PAN above. */}
              <Div className="bg-gray-50/50 p-4 rounded-2xl border border-gray-100 space-y-4">
                <H3 className="font-bold text-sm text-gray-800 flex items-center gap-2">
                  <Span className="w-5 h-5 rounded-full bg-[#FF6A00]/10 text-[#FF6A00] flex items-center justify-center text-[10px] font-black">3</Span>
                  Other Documents <Span className="text-gray-400 font-medium normal-case">(Optional)</Span>
                </H3>
                <P className="text-xs text-gray-500 -mt-2">
                  Upload any additional documents now, or skip and add them later from your Profile.
                </P>
                <Div className="grid grid-cols-2 gap-3">
                  {[
                    { value: otherDoc1, setter: setOtherDoc1, label: 'Other Document 1' },
                    { value: otherDoc2, setter: setOtherDoc2, label: 'Other Document 2' },
                    { value: otherDoc3, setter: setOtherDoc3, label: 'Other Document 3' },
                    { value: otherDoc4, setter: setOtherDoc4, label: 'Other Document 4' }
                  ].map(({ value, setter, label }) => (
                    <Div key={label}>
                      <Label className="block text-[10px] font-semibold text-gray-600 mb-1.5">{label}</Label>
                      {value ? (
                        <Div className="relative rounded-xl overflow-hidden border border-gray-200 aspect-square bg-gray-50 flex items-center justify-center">
                          {isPdfDocument(value) ? (
                            <Div className="flex flex-col items-center justify-center p-2 text-center">
                              <Span className="text-2xl mb-1">📄</Span>
                              <Span className="text-[10px] font-bold text-gray-700 truncate max-w-[80px]">PDF Document</Span>
                            </Div>
                          ) : (
                            <Img src={value} alt={label} className="w-full h-full object-cover" />
                          )}
                          <Button type="button" onClick={() => setter('')} className="absolute top-1.5 right-1.5 p-1 bg-red-600 text-white rounded-full transition text-[10px] leading-none">✕</Button>
                        </Div>
                      ) : (
                        <Div className="relative border-2 border-dashed border-gray-200 rounded-xl transition aspect-square flex flex-col items-center justify-center p-2 text-center cursor-pointer">
                          <FiUploadCloud className="text-xl text-gray-400 mb-1" />
                          <Span className="text-[9px] text-gray-500 font-bold">Upload</Span>
                          <Span className="text-[8px] text-gray-400">Photo / PDF</Span>
                          <Input type="file" accept="image/*,.pdf,application/pdf" onChange={(e) => handleFileChange(e, setter)} className="absolute inset-0 opacity-0 cursor-pointer" />
                        </Div>
                      )}
                    </Div>
                  ))}
                </Div>
              </Div>

              {/* GST Registration — optional checkbox; only when checked does the certificate
                  upload appear/become required. Determines the vendor's tax bracket (admin can
                  set a different GST % for registered/unregistered/composite vendors). */}
              <Div className="bg-gray-50/50 p-4 rounded-2xl border border-gray-100 space-y-4">
                <H3 className="font-bold text-sm text-gray-800 flex items-center gap-2">
                  <Span className="w-5 h-5 rounded-full bg-[#FF6A00]/10 text-[#FF6A00] flex items-center justify-center text-[10px] font-black">4</Span>
                  GST Registration <Span className="text-gray-400 font-medium normal-case">(Optional)</Span>
                </H3>
                <Label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <Input
                    type="checkbox"
                    checked={isGstRegistered}
                    onChange={(e) => setIsGstRegistered(e.target.checked)}
                    className="w-4 h-4 rounded border-gray-300 text-[#FF6A00] focus:ring-[#FF6A00]"
                  />
                  <Span className="text-xs font-semibold text-gray-700">I am GST Registered</Span>
                </Label>
                {isGstRegistered && (
                  <Div className="space-y-3 pt-1">
                    <Div>
                      <Label className="block text-xs font-semibold text-gray-600 mb-1.5">GST Number <Span className="text-red-500">*</Span></Label>
                      <Input
                        type="text"
                        maxLength={15}
                        value={gstNumber}
                        onChange={(e) => {
                          setGstNumber(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15));
                          clearFieldError('gstNumber');
                        }}
                        placeholder="15-character GSTIN (e.g. 22AAAAA0000A1Z5)"
                        className={`w-full px-4 py-3 text-sm border rounded-xl focus:outline-none focus:ring-2 transition-all bg-white uppercase ${
                          fieldErrors.gstNumber ? 'border-red-400 bg-red-50/20 focus:ring-red-500/20 focus:border-red-500' : 'border-gray-200 focus:ring-[#FF6A00]/20 focus:border-[#FF6A00]'
                        }`}
                      />
                      {fieldErrors.gstNumber && (
                        <P className="text-red-500 text-xs mt-1 font-semibold flex items-center gap-1">
                          <FiAlertCircle className="w-3.5 h-3.5 shrink-0" /> {fieldErrors.gstNumber}
                        </P>
                      )}
                    </Div>
                    <Div>
                      <Label className="block text-xs font-semibold text-gray-600 mb-1.5">GST Registration Certificate (Photo or PDF) <Span className="text-red-500">*</Span></Label>
                      {gstCertificate ? (
                        <Div className="relative rounded-xl overflow-hidden border border-gray-200 max-w-sm aspect-[16/9] bg-gray-50 flex items-center justify-center">
                          {isPdfDocument(gstCertificate) ? (
                            <Div className="flex flex-col items-center justify-center p-4 text-center">
                              <Span className="text-4xl mb-2">📄</Span>
                              <Span className="text-xs font-bold text-gray-700 max-w-[200px] truncate">GST_Certificate.pdf</Span>
                              <Span className="text-[10px] text-gray-400 mt-1">PDF Document</Span>
                            </Div>
                          ) : (
                            <Img src={gstCertificate} alt="GST Certificate" className="w-full h-full object-cover" />
                          )}
                          <Button type="button" onClick={() => setGstCertificate('')} className="absolute top-2 right-2 p-1.5 bg-red-600 text-white rounded-full transition">✕</Button>
                        </Div>
                      ) : (
                        <Div className={`relative border-2 border-dashed rounded-xl transition max-w-sm aspect-[16/9] flex flex-col items-center justify-center p-4 text-center cursor-pointer ${
                          fieldErrors.gstCertificate ? 'border-red-400 bg-red-50/20' : 'border-gray-200'
                        }`}>
                          <FiUploadCloud className="text-3xl text-gray-400 mb-2" />
                          <Span className="text-xs text-gray-600 font-bold">Upload GST Certificate</Span>
                          <Span className="text-[10px] text-gray-400 mt-0.5">Photo or PDF (Max 5MB)</Span>
                          <Input type="file" accept="image/*,.pdf,application/pdf" onChange={(e) => { handleFileChange(e, (res) => { setGstCertificate(res); clearFieldError('gstCertificate'); }); }} className="absolute inset-0 opacity-0 cursor-pointer" />
                        </Div>
                      )}
                      {fieldErrors.gstCertificate && (
                        <P className="text-red-500 text-xs mt-1 font-semibold flex items-center gap-1">
                          <FiAlertCircle className="w-3.5 h-3.5 shrink-0" /> {fieldErrors.gstCertificate}
                        </P>
                      )}
                    </Div>
                  </Div>
                )}
              </Div>

              {/* Police Verification Option Selection */}
              <Div className="bg-gray-50/50 p-4 rounded-2xl border border-gray-100 space-y-4">
                <H3 className="font-bold text-sm text-gray-800 flex items-center gap-2">
                  <Span className="w-5 h-5 rounded-full bg-[#FF6A00]/10 text-[#FF6A00] flex items-center justify-center text-[10px] font-black">5</Span>
                  Police Verification Preferences
                </H3>
                <P className="text-xs text-gray-500 mb-4">
                  Select how you would like your mandatory police verification to be conducted:
                </P>

                <Div className="grid grid-cols-1 gap-4">
                  <Label className={`flex flex-col p-4 border rounded-2xl cursor-pointer transition ${pvMethod === 'self' ? 'border-[#FF6A00] bg-[#FF6A00]/5' : 'border-gray-200'}`}>
                    <Div className="flex items-center gap-2 mb-2">
                      <Input
                        type="radio"
                        name="pvMethod"
                        value="self"
                        checked={pvMethod === 'self'}
                        onChange={() => setPvMethod('self')}
                        className="text-[#FF6A00] focus:ring-[#FF6A00]"
                      />
                      <Span className="font-bold text-xs text-gray-800">Self Verification</Span>
                    </Div>
                    <Span className="text-[10px] text-gray-500 leading-normal">
                      I will upload my police verification certificate myself.
                    </Span>
                  </Label>

                  <Label className={`flex flex-col p-4 border rounded-2xl cursor-pointer transition ${pvMethod === 'admin' ? 'border-[#FF6A00] bg-[#FF6A00]/5' : 'border-gray-200'}`}>
                    <Div className="flex items-center gap-2 mb-2">
                      <Input
                        type="radio"
                        name="pvMethod"
                        value="admin"
                        checked={pvMethod === 'admin'}
                        onChange={() => setPvMethod('admin')}
                        className="text-[#FF6A00] focus:ring-[#FF6A00]"
                      />
                      <Span className="font-bold text-xs text-gray-800">{__hsBrandName()} Admin Verification</Span>
                    </Div>
                    <Span className="text-[10px] text-gray-500 leading-normal">
                      I request the {__hsBrandName()} Admin to process my verification.
                    </Span>
                  </Label>
                </Div>

                <Div className="p-3 bg-amber-50 rounded-xl border border-amber-100 text-[10px] text-amber-700 leading-normal font-semibold">
                  ⚠️ Note: Selecting either option grants you a temporary grace period of {graceDays} days to complete/submit your police clearance. If not completed within this time, your application will be automatically rejected.
                </Div>
              </Div>

              <Button
                type="submit"
                disabled={submittingDocs}
                className="w-full py-2.5 bg-[#FF6A00] disabled:opacity-50 text-white rounded-xl font-bold transition flex items-center justify-center gap-2 shadow-md shadow-[#FF6A00]/20 text-xs mt-4 cursor-pointer active:scale-95"
              >
                {submittingDocs ? (
                  <Span className="w-4 h-4 border-2 border-white/35 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <Span>Submit Documents</Span>
                    <FiArrowRight className="w-4 h-4" />
                  </>
                )}
              </Button>
            </Form>
          </Div>
        )}

        {/* STEP 2: Police Verification Document Upload */}
        {step === 2 && (
          <Div className="bg-transparent p-0 animate-fade-in max-w-2xl mx-auto text-left">
            <Div className="flex items-center gap-3 mb-6 justify-center">
              <FiShield className="text-3xl text-[#FF6A00]" />
              <H2 className="text-xl font-black text-gray-800">Police Verification</H2>
            </Div>

            <Div className="bg-gray-50 p-6 rounded-2xl border border-gray-100 mb-6 space-y-3">
              <Div className="flex justify-between text-xs font-semibold">
                <Span className="text-gray-500 flex items-center gap-1.5"><FiFileText /> Chosen Method:</Span>
                <Span className="text-[#FF6A00] uppercase tracking-wider font-extrabold">{pvMethod === 'self' ? 'Self Upload' : 'Admin Process'}</Span>
              </Div>
              <Div className="flex justify-between text-xs font-semibold">
                <Span className="text-gray-500 flex items-center gap-1.5"><FiCalendar /> Deadline:</Span>
                <Span className="text-gray-800 font-bold">
                  {vendor?.policeVerification?.dueDate ? new Date(vendor.policeVerification.dueDate).toLocaleDateString() : 'N/A'}
                </Span>
              </Div>
              <Div className="flex justify-between text-xs font-semibold">
                <Span className="text-gray-500 flex items-center gap-1.5"><FiClock /> Time Remaining:</Span>
                <Span className="text-rose-600 font-black animate-pulse">{getGraceTimeRemaining()}</Span>
              </Div>
            </Div>

            {vendor?.policeVerification?.status === 'rejected' && (
              <Div className="mb-6 p-4 bg-red-50 border border-red-100 rounded-2xl text-left">
                <Div className="flex items-start gap-2 text-red-600 mb-1">
                  <FiAlertCircle className="mt-0.5 shrink-0" />
                  <Span className="font-bold text-sm">Certificate Rejected by Admin</Span>
                </Div>
                <P className="text-xs text-red-500 ml-6">
                  {vendor.policeVerification.rejectionReason || 'Please upload a valid, clear police clearance certificate.'}
                </P>
              </Div>
            )}

            <Form onSubmit={handleSubmitPVDocument} className="space-y-6">
              {pvMethod === 'admin' ? (
                <Div className="bg-[#FF6A00]/5 border border-[#FF6A00]/10 p-6 rounded-2xl text-center space-y-3">
                  <FiShield className="mx-auto text-4xl text-[#FF6A00] animate-pulse" />
                  <H3 className="font-bold text-sm text-gray-800">Admin Processing Active</H3>
                  <P className="text-xs text-gray-550 max-w-sm mx-auto leading-relaxed">
                    Your police verification is being processed by the {__hsBrandName()} Admin team. You'll be notified once your account is approved.
                  </P>
                </Div>
              ) : (
                <Div className="bg-gray-50/50 p-6 rounded-2xl border border-gray-100 space-y-4">
                  <H3 className="font-bold text-xs text-gray-700">Upload Police Clearance Certificate <Span className="text-red-500">*</Span></H3>
                  {policeDoc ? (
                    <Div className="relative rounded-xl overflow-hidden border border-gray-200 aspect-[16/9] bg-gray-50 flex items-center justify-center">
                      {policeDoc.includes('pdf') || policeDoc.startsWith('data:application/pdf') ? (
                        <Div className="flex flex-col items-center justify-center p-6 text-gray-500">
                          <Span className="text-4xl mb-2">📄</Span>
                          <Span className="text-xs font-bold">Police_Verification_Document.pdf</Span>
                        </Div>
                      ) : (
                        <Img src={policeDoc} alt="Police Doc" className="w-full h-full object-contain" />
                      )}
                      <Button type="button" onClick={() => setPoliceDoc('')} className="absolute top-2 right-2 p-1.5 bg-red-600 text-white rounded-full transition">✕</Button>
                    </Div>
                  ) : (
                    <Div className={`relative border-2 border-dashed rounded-xl transition aspect-[16/9] flex flex-col items-center justify-center p-4 text-center cursor-pointer ${
                      fieldErrors.policeDoc ? 'border-red-400 bg-red-50/20' : 'border-gray-200'
                    }`}>
                      <FiUploadCloud className="text-3xl text-gray-400 mb-2" />
                      <Span className="text-xs text-gray-600 font-bold">Upload PV Certificate</Span>
                      <Input type="file" accept="image/*,.pdf" onChange={(e) => { handleFileChange(e, (res) => { setPoliceDoc(res); clearFieldError('policeDoc'); }); }} className="absolute inset-0 opacity-0 cursor-pointer" />
                    </Div>
                  )}
                  {fieldErrors.policeDoc && (
                    <P className="text-red-500 text-xs mt-1 font-semibold flex items-center gap-1">
                      <FiAlertCircle className="w-3.5 h-3.5 shrink-0" /> {fieldErrors.policeDoc}
                    </P>
                  )}
                </Div>
              )}

              <Div className="flex flex-col-reverse justify-between items-stretch gap-2 mt-4">
                <Button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-4 py-2.5 border border-gray-200 text-gray-600 rounded-xl font-semibold transition flex items-center justify-center gap-1.5 text-xs cursor-pointer"
                >
                  <FiArrowLeft className="w-3.5 h-3.5" />
                  Back
                </Button>
                <Button
                  type="submit"
                  disabled={submittingPV}
                  className="w-full py-2.5 px-6 bg-[#FF6A00] disabled:opacity-50 text-white rounded-xl font-semibold transition flex items-center justify-center gap-2 shadow-md shadow-[#FF6A00]/20 text-xs cursor-pointer active:scale-95"
                >
                  {submittingPV ? (
                    <Span className="w-4 h-4 border-2 border-white/35 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>
                      <Span>{pvMethod === 'admin' ? 'Proceed' : 'Submit Certificate & Proceed'}</Span>
                      <FiArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </Button>
              </Div>
            </Form>
          </Div>
        )}

      </Div>
    </Div>
  );
};

export default VerificationPage;
