import { Button } from "@/dom/elements";
import React from "react";
import { useNavigate } from "@/dom/router";
import { ArrowLeft } from "@/dom/lucide";

/**
 * Round back button pinned to the top-left of a partner app's login page.
 * Always returns to the partner app picker (/partners), not browser history,
 * so it works even when the login page was opened directly.
 */
export default function BackToVendorAppsButton() {
  const navigate = useNavigate();

  return (
    <Button
      type="button"
      aria-label="Back to partner apps"
      onClick={() => navigate("/partners")}
      className="fixed left-3 top-3 z-50 flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-800 shadow-md transition active:scale-95"
    >
      <ArrowLeft className="h-5 w-5" strokeWidth={2.2} />
    </Button>
  );
}
