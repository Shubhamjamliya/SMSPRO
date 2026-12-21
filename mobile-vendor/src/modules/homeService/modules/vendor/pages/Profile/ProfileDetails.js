import { document, window } from "@/dom/browser";
import { Button, Div, H3, H4, Main, P, Span } from "@/dom/elements";
import { Img } from "@/dom/media";
import React, { useState, useEffect, useLayoutEffect } from 'react';
import { useNavigate } from "@/modules/homeService/lib/router";
import { FiUser, FiEdit2, FiPhone, FiMail, FiBriefcase, FiLock } from "@/dom/react-icons";
import { vendorAuthService } from "@/modules/homeService/services/authService";
import { vendorTheme as themeColors } from "@/modules/homeService/theme";
import Header from "@/modules/homeService/modules/vendor/components/layout/Header";
import BottomNav from "@/modules/homeService/modules/vendor/components/layout/BottomNav";

import { currentInnerPath as __hsCurrentPath } from "@/modules/homeService/lib/router";

import { hsLocal, hsSession } from "@/modules/homeService/lib/storage";

const ProfileDetails = () => {
  const navigate = useNavigate();
  const isWorker = hsLocal.getItem('role') === 'worker'
    || !!(hsLocal.getItem('workerAccessToken') || hsSession.getItem('workerAccessToken'))
    || __hsCurrentPath().startsWith('/worker');

  // Helper function to convert hex to rgba
  const hexToRgba = (hex, alpha) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  };

  const [profile, setProfile] = useState({
    name: '',
    businessName: '',
    phone: '',
    email: '',
    serviceCategory: '',
    profilePhoto: '',
  });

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

  useEffect(() => {
    const loadProfile = async () => {
      try {
        // Optimistic load from local storage
        const localVendorData = JSON.parse(hsLocal.getItem('vendorData') || '{}');
        const vendorProfile = JSON.parse(hsLocal.getItem('vendorProfile') || '{}');

        // Merge sources, preferring vendorData (which might be fresher from other pages)
        const storedData = { ...vendorProfile, ...localVendorData };

        if (Object.keys(storedData).length > 0) {
          setProfile(prev => ({
            ...prev,
            name: storedData.name || 'Service Provider Name',
            businessName: storedData.businessName || null,
            phone: storedData.phone || '',
            email: storedData.email || '',
            serviceCategory: storedData.serviceCategory || storedData.service || '',
            profilePhoto: storedData.profilePhoto || '',
          }));
        }

        // Fetch fresh data from API
        const response = await vendorAuthService.getProfile();
        if (response.success) {
          const apiData = response.vendor;

          const newProfile = {
            name: apiData.name,
            businessName: apiData.businessName,
            phone: apiData.phone,
            email: apiData.email,
            serviceCategory: Array.isArray(apiData.service) ? apiData.service.join(', ') : (apiData.service || ''),
            profilePhoto: apiData.profilePhoto,
          };

          setProfile(prev => ({ ...prev, ...newProfile }));

          // Update local storage
          hsLocal.setItem('vendorData', JSON.stringify(apiData));
          hsLocal.setItem('vendorProfile', JSON.stringify({ ...storedData, ...apiData }));
        }

      } catch (error) {
        console.error('Error loading profile:', error);
      }
    };

    loadProfile();
    window.addEventListener('vendorProfileUpdated', loadProfile);

    return () => {
      window.removeEventListener('vendorProfileUpdated', loadProfile);
    };
  }, []);

  return (
    <Div className="min-h-screen pb-20" style={{ background: themeColors.backgroundGradient }}>
      <Header title="Profile Details" />

      <Main className="px-3.5 pt-2 pb-6">
        {/* Header with Edit Button */}
        <Div className="flex items-center justify-between mb-3">
          <H3 className="font-bold text-gray-900 text-base">Profile Information</H3>
          <Button
            onClick={() => navigate(isWorker ? '/worker/profile/edit' : '/vendor/profile/edit')}
            className="px-2.5 py-1.5 rounded-md transition-all flex items-center gap-1.5"
            style={{
              background: `linear-gradient(135deg, ${themeColors.button} 0%, ${themeColors.icon} 100%)`,
              color: '#FFFFFF',
              boxShadow: `0 2px 6px ${hexToRgba(themeColors.button, 0.25)}`,
            }}
          >
            <FiEdit2 className="w-3.5 h-3.5" />
            <Span className="text-xs font-semibold">Edit</Span>
          </Button>
        </Div>

        {/* Profile Info - Compact List */}
        <Div className="space-y-3 mb-6">

          {/* Profile Photo Section */}
          <Div className="flex justify-center mb-1">
            <Div className="w-20 h-20 rounded-full p-1 bg-white shadow-md relative">
              <Div className="w-full h-full rounded-full overflow-hidden bg-gray-50 flex items-center justify-center border border-gray-100">
                {profile.profilePhoto ? (
                  <Img
                    src={profile.profilePhoto}
                    alt={profile.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <FiUser className="w-8 h-8 text-gray-300" />
                )}
              </Div>
              <Div
                className="absolute bottom-0.5 right-0.5 w-6 h-6 rounded-full flex items-center justify-center border-2 border-white shadow-xs text-white"
                style={{ background: themeColors.button }}
              >
                <FiUser className="w-3 h-3" />
              </Div>
            </Div>
          </Div>

          {/* Personal Info Group */}
          <Div className="bg-white rounded-md p-3.5 shadow-2xs border border-gray-100">
            <H4 className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-2.5">Personal Details</H4>
            <Div className="space-y-2.5">
              <Div className="flex items-center gap-3">
                <Div className="w-8 h-8 rounded-md flex items-center justify-center shrink-0" style={{ background: `${themeColors.icon}15` }}>
                  <FiUser className="w-4 h-4" style={{ color: themeColors.icon }} />
                </Div>
                <Div className="flex-1 min-w-0">
                  <P className="text-[10px] text-gray-500 font-medium mb-0">Full Name</P>
                  <P className="text-gray-900 font-bold text-xs truncate">{profile.name}</P>
                </Div>
              </Div>

              <Div className="flex items-center gap-3">
                <Div className="w-8 h-8 rounded-md flex items-center justify-center shrink-0" style={{ background: `${themeColors.icon}15` }}>
                  <FiBriefcase className="w-4 h-4" style={{ color: themeColors.icon }} />
                </Div>
                <Div className="flex-1 min-w-0">
                  <P className="text-[10px] text-gray-500 font-medium mb-0">Business Name</P>
                  <P className="text-gray-900 font-bold text-xs truncate">{profile.businessName || 'N/A'}</P>
                </Div>
              </Div>
            </Div>
          </Div>

          {/* Contact Info Group */}
          <Div className="bg-white rounded-md p-3.5 shadow-2xs border border-gray-100">
            <H4 className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-2.5">Contact Information</H4>
            <Div className="space-y-2.5">
              <Div className="flex items-center gap-3">
                <Div className="w-8 h-8 rounded-md flex items-center justify-center shrink-0" style={{ background: `${themeColors.icon}15` }}>
                  <FiPhone className="w-4 h-4" style={{ color: themeColors.icon }} />
                </Div>
                <Div className="flex-1 min-w-0">
                  <P className="text-[10px] text-gray-500 font-medium mb-0">Mobile Number</P>
                  <P className="text-gray-900 font-bold text-xs truncate">{profile.phone}</P>
                </Div>
              </Div>

              <Div className="flex items-center gap-3">
                <Div className="w-8 h-8 rounded-md flex items-center justify-center shrink-0" style={{ background: `${themeColors.icon}15` }}>
                  <FiMail className="w-4 h-4" style={{ color: themeColors.icon }} />
                </Div>
                <Div className="flex-1 min-w-0">
                  <P className="text-[10px] text-gray-500 font-medium mb-0">Email Address</P>
                  <P className="text-gray-900 font-bold text-xs truncate">{profile.email}</P>
                </Div>
              </Div>

            </Div>
          </Div>

          {/* Professional Info Group */}
          <Div className="bg-white rounded-md p-3.5 shadow-2xs border border-gray-100">
            <H4 className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-2.5">Professional Profile</H4>
            <Div className="flex items-center gap-3">
              <Div className="w-8 h-8 rounded-md flex items-center justify-center shrink-0" style={{ background: `${themeColors.button}15` }}>
                <FiBriefcase className="w-4 h-4" style={{ color: themeColors.button }} />
              </Div>
              <Div className="flex-1 min-w-0">
                <P className="text-[10px] text-gray-500 font-medium mb-1">Service Categories</P>
                <Div className="flex flex-wrap gap-1">
                  {profile.serviceCategory && (Array.isArray(profile.serviceCategory) ? profile.serviceCategory : profile.serviceCategory.split(', ')).filter(Boolean).length > 0 ? (
                    (Array.isArray(profile.serviceCategory) ? profile.serviceCategory : profile.serviceCategory.split(', ')).filter(Boolean).map((cat, i) => (
                      <Span key={i} className="inline-flex items-center px-2 py-0.5 rounded-md bg-teal-50 text-teal-700 text-[10px] font-bold border border-teal-100">
                        {cat}
                      </Span>
                    ))
                  ) : (
                    <Span className="text-gray-400 text-xs italic">Not set</Span>
                  )}
                </Div>
              </Div>
            </Div>
          </Div>
        </Div>
      </Main>

      <BottomNav />
    </Div>
  );
};

export default ProfileDetails;

