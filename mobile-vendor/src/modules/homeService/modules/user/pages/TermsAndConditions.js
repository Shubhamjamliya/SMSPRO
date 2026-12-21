import { window } from "@/dom/browser";
import { Button, Div, H1, H3, Header, Main, P } from "@/dom/elements";
import React, { useLayoutEffect, useState, useEffect } from 'react';
import { useNavigate } from "@/modules/homeService/lib/router";
import { FiArrowLeft, FiFileText } from "@/dom/react-icons";
import { configService } from "@/modules/homeService/services/configService";

const TermsAndConditions = () => {
  const navigate = useNavigate();
  const [termsText, setTermsText] = useState('Loading Terms & Conditions...');

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const res = await configService.getSettings();
        if (res.success && res.settings?.termsAndConditions) {
          setTermsText(res.settings.termsAndConditions);
        } else {
          setTermsText('Terms and Conditions details will be available soon.');
        }
      } catch (error) {
        console.error('Failed to fetch terms settings:', error);
        setTermsText('Terms and Conditions details will be available soon.');
      }
    };
    fetchSettings();
  }, []);

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <Div className="min-h-screen pb-20" style={{ backgroundColor: 'var(--hs-background)' }}>
      {/* Header */}
      <Header className="sticky top-0 z-40 border-b shadow-sm" style={{ backgroundColor: 'var(--hs-background)', borderColor: 'var(--hs-border)' }}>
        <Div className="px-4 py-4 flex items-center gap-3">
          <Button
            onClick={() => navigate(-1)}
            className="p-2 -ml-2 rounded-full transition-colors"
          >
            <FiArrowLeft className="w-6 h-6" style={{ color: 'var(--hs-text-primary)' }} />
          </Button>
          <H1 className="text-xl font-normal" style={{ color: 'var(--hs-text-primary)' }}>Terms & Conditions</H1>
        </Div>
      </Header>

      <Main className="max-w-2xl mx-auto px-4 py-6 space-y-6">
        {/* Dynamic Terms Content */}
        <Div className="rounded-3xl p-6 shadow-sm border" style={{ backgroundColor: 'var(--hs-card-bg)', borderColor: 'var(--hs-border)' }}>
          <H3 className="text-sm font-semibold mb-4 uppercase tracking-wider flex items-center gap-2" style={{ color: 'var(--hs-text-primary)' }}>
            <FiFileText className="w-4 h-4 text-[#FF6A00]" /> Policy & Agreement Terms
          </H3>
          <Div
            className="text-sm leading-relaxed"
            style={{ color: 'var(--hs-text-secondary)' }}
          >
            {termsText.split(/\n{2,}|\r?\n/).filter(p => p.trim()).map((paragraph, i) => (
              <P key={i} className="mb-2">{paragraph}</P>
            ))}
          </Div>
        </Div>
      </Main>
    </Div>
  );
};

export default TermsAndConditions;
