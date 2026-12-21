// @native
// The provider panel's language. Text on its screens is translated as it is drawn (dom/translate.js).
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { TranslateProvider } from "@/dom/translate";
import { hsLocal } from "@/modules/homeService/lib/storage";

export const SUPPORTED_LANGUAGES = [
  { code: 'en', name: 'English', nativeName: 'English', flag: '🇬🇧', label: 'English' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', flag: '🇮🇳', label: 'हिन्दी (Hindi)' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', flag: '🇮🇳', label: 'मराठी (Marathi)' },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', flag: '🇮🇳', label: 'ગુજરાતી (Gujarati)' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', flag: '🇮🇳', label: 'বাংলা (Bengali)' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', flag: '🇮🇳', label: 'தமிழ் (Tamil)' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', flag: '🇮🇳', label: 'తెలుగు (Telugu)' },
  { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', flag: '🇮🇳', label: 'ਪੰਜਾਬੀ (Punjabi)' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', flag: '🇮🇳', label: 'ಕನ್ನಡ (Kannada)' },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', flag: '🇮🇳', label: 'اردو (Urdu)' }
];

const LanguageContext = createContext();
const supported = (code) => SUPPORTED_LANGUAGES.some((l) => l.code === code);
const readSettings = () => {
  try { return JSON.parse(hsLocal.getItem("vendorSettings") || "{}"); } catch { return {}; }
};

export const LanguageProvider = ({ children }) => {
  const [currentLanguage, setCurrentLanguage] = useState(() => [hsLocal.getItem("appLanguage"), readSettings().language].find(supported) || "en");

  const changeLanguage = useCallback(async (code) => {
    if (!supported(code)) return;
    hsLocal.setItem("appLanguage", code);
    hsLocal.setItem("vendorSettings", JSON.stringify({ ...readSettings(), language: code }));
    setCurrentLanguage(code);
  }, []);

  const value = useMemo(
    () => ({ currentLanguage, changeLanguage, isTranslating: false, supportedLanguages: SUPPORTED_LANGUAGES, mapsLanguage: currentLanguage }),
    [currentLanguage, changeLanguage],
  );
  return (
    <LanguageContext.Provider value={value}>
      <TranslateProvider lang={currentLanguage}>{children}</TranslateProvider>
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};

// Global helper for non-react files (like Google Maps geocoder)
export const getAppLanguage = () => {
  try {
    return hsLocal.getItem('appLanguage') || 'en';
  } catch (e) {
    return 'en';
  }
};

