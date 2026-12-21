import { A, Button, Div, P, Span } from "@/dom/elements";
import { Img } from "@/dom/media";
import React, { useState } from "react";
import { Download, ExternalLink, X, ZoomIn } from "@/dom/lucide";

const formatUploadedAt = (value) => {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
};

const formatUploader = (entry = {}) => {
  const role = String(entry.uploadedByRole || "DELIVERY_PARTNER").replace(/_/g, " ");
  return role.charAt(0).toUpperCase() + role.slice(1).toLowerCase();
};

const ReturnPickupImageGallery = ({ entries = [], title = "Pickup Images" }) => {
  const [previewUrl, setPreviewUrl] = useState("");

  const images = (Array.isArray(entries) ? entries : []).filter((row) => row?.url);

  if (!images.length) {
    return (
      <Div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4 text-xs text-slate-500">
        No pickup images uploaded yet.
      </Div>
    );
  }

  return (
    <>
      <Div className="space-y-2">
        <P className="text-xs font-bold text-slate-600 uppercase tracking-widest">{title}</P>
        <Div className="grid grid-cols-2 gap-3">
          {images.map((entry, idx) => (
            <Div
              key={`${entry.url}-${idx}`}
              className="rounded-2xl border border-slate-100 bg-white overflow-hidden shadow-sm"
            >
              <Button
                type="button"
                onClick={() => setPreviewUrl(entry.url)}
                className="relative block w-full aspect-square group"
              >
                <Img
                  src={entry.url}
                  alt={`Pickup ${idx + 1}`}
                  className="w-full h-full object-cover"
                />
                <Span className="absolute inset-0 bg-slate-900/0 transition-colors flex items-center justify-center">
                  <ZoomIn className="w-6 h-6 text-white opacity-0 transition-opacity" />
                </Span>
              </Button>
              <Div className="p-2 space-y-1">
                <P className="text-[10px] text-slate-500">{formatUploadedAt(entry.uploadedAt)}</P>
                <P className="text-[10px] font-semibold text-slate-700">{formatUploader(entry)}</P>
                <Div className="flex gap-2 pt-1">
                  <A
                    href={entry.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-red-600"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Open
                  </A>
                  <A
                    href={entry.url}
                    download
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-600"
                  >
                    <Download className="w-3 h-3" />
                    Download
                  </A>
                </Div>
              </Div>
            </Div>
          ))}
        </Div>
      </Div>

      {previewUrl && (
        <Div className="fixed inset-0 z-[200] bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4">
          <Button
            type="button"
            onClick={() => setPreviewUrl("")}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white"
          >
            <X className="w-5 h-5" />
          </Button>
          <Img
            src={previewUrl}
            alt="Pickup preview"
            className="max-w-full max-h-[85vh] rounded-2xl shadow-2xl object-contain"
          />
        </Div>
      )}
    </>
  );
};

export default ReturnPickupImageGallery;
