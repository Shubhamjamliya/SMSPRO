// Shared state for the 4 signup steps. Web: hooks/useServerOnboardingDraft.js +
// hooks/useDriverOnboardingConfig.js + utils/onboardingDraftApi.js. The server draft is the
// source of truth; picked document images live here until the draft save confirms their URLs.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getMyOnboarding, getOnboardingConfig, getOnboardingDraft, saveOnboardingDraft } from "../api/delivery";
import { errorMessage, toast } from "../components/kit";
import { useAuth } from "./AuthContext";
import {
  buildDraftFormData,
  collectOnboardingDocumentUrls,
  emptySignupDetails,
  inferHighlightedFields,
  prefillFromOnboarding,
} from "../lib/signupDraft";

const SignupContext = createContext(null);

let cachedConfig = null;

export function SignupProvider({ children }) {
  const { onboarding, user } = useAuth();
  const phone = onboarding?.phone || String(user?.phone || "").replace(/\D/g, "").slice(-10);
  const resubmitModules = useMemo(() => onboarding?.resubmitModules || [], [onboarding?.resubmitModules]);
  const preferredModule = resubmitModules[0] || null;
  const rejectionReason = onboarding?.resubmitReason || "";
  const documentsRequested = useMemo(() => onboarding?.resubmitDocuments || [], [onboarding?.resubmitDocuments]);

  const [config, setConfig] = useState(cachedConfig);
  const [configLoading, setConfigLoading] = useState(!cachedConfig);
  const [loading, setLoading] = useState(true);
  const [details, setDetails] = useState(() => emptySignupDetails({ phone, ref: onboarding?.referralCode || "" }));
  const [docMarkers, setDocMarkers] = useState({});
  const [files, setFiles] = useState({});
  const [highlighted, setHighlighted] = useState(() => new Set(inferHighlightedFields(rejectionReason, documentsRequested)));

  const apply = useCallback((serverOnboarding) => {
    if (!serverOnboarding || typeof serverOnboarding !== "object") return null;
    const next = prefillFromOnboarding(serverOnboarding, { preferredModule });
    setDetails((prev) => ({ ...next, phone: next.phone || prev.phone || phone, ref: prev.ref || "" }));
    setDocMarkers(collectOnboardingDocumentUrls(serverOnboarding, preferredModule));
    const enrollment = serverOnboarding.enrollments?.find((item) => item.module === preferredModule);
    setHighlighted(
      new Set(
        inferHighlightedFields(
          rejectionReason || enrollment?.rejectionReason || "",
          documentsRequested.length ? documentsRequested : enrollment?.documentsRequested || [],
        ),
      ),
    );
    return next;
  }, [preferredModule, rejectionReason, documentsRequested, phone]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const draft = (await getOnboardingDraft().catch(() => null)) || (resubmitModules.length ? await getMyOnboarding() : null);
        if (active && draft) apply(draft);
      } catch (err) {
        if (active) toast.error(errorMessage(err, "Failed to load your onboarding draft"));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (cachedConfig) return undefined;
    let active = true;
    getOnboardingConfig()
      .then((next) => {
        cachedConfig = next;
        if (active) setConfig(next);
      })
      .catch(() => {})
      .finally(() => active && setConfigLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const modules = useMemo(() => config?.modules || [], [config]);

  const setFile = useCallback((key, file) => {
    setFiles((prev) => ({ ...prev, [key]: file }));
  }, []);

  /** Removing a document drops both the local pick and the server marker, as on the web. */
  const removeFile = useCallback((key) => {
    setFiles((prev) => ({ ...prev, [key]: null }));
    setDocMarkers((prev) => ({ ...prev, [key]: null }));
  }, []);

  /** PATCH the draft with this step's details (+ picked files); returns the saved details. */
  const persistStep = useCallback(async (nextDetails, step, uploadFiles = null) => {
    const saved = await saveOnboardingDraft(buildDraftFormData(nextDetails, step, uploadFiles, resubmitModules));
    const applied = apply(saved) || nextDetails;
    if (uploadFiles) {
      // Keep local images until the server returns a URL for them.
      const urls = collectOnboardingDocumentUrls(saved || {}, preferredModule);
      setFiles((prev) => {
        const next = { ...prev };
        for (const key of Object.keys(uploadFiles)) if (urls[key]) next[key] = null;
        return next;
      });
    }
    setDetails((prev) => ({ ...applied, ref: nextDetails.ref || prev.ref || "" }));
    return applied;
  }, [apply, resubmitModules, preferredModule]);

  const value = useMemo(
    () => ({
      loading,
      details,
      setDetails,
      docMarkers,
      files,
      setFile,
      removeFile,
      highlighted,
      modules,
      configLoading: configLoading && !config,
      persistStep,
      resubmitModules,
      isResubmit: resubmitModules.length > 0 || Boolean(onboarding?.isRejected),
      rejectionReason,
    }),
    [loading, details, docMarkers, files, setFile, removeFile, highlighted, modules, configLoading, config, persistStep, resubmitModules, onboarding?.isRejected, rejectionReason],
  );
  return <SignupContext.Provider value={value}>{children}</SignupContext.Provider>;
}

export const useSignup = () => {
  const ctx = useContext(SignupContext);
  if (!ctx) throw new Error("useSignup must be used inside SignupProvider");
  return ctx;
};
