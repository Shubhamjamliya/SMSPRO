// @native
// A remote image with the web's grey pulse while it loads and its "Image unavailable" state.
import { useState } from "react";
import { Div, Span } from "@/dom/elements";
import { Img } from "@/dom/media";

const ORIGIN = /^(https?:|\/\/|data:|blob:|file:|content:)/i;

export default function OptimizedImage({ src, alt, className = "", objectFit = "cover", onLoad, onError, backendOrigin = "" }) {
  const [state, setState] = useState("loading");
  const url = !src || typeof src !== "string" ? "" : ORIGIN.test(src.trim()) || !backendOrigin ? src : `${backendOrigin.replace(/\/$/, "")}${src.startsWith("/") ? "" : "/"}${src}`;
  return (
    <Div className={`relative overflow-hidden ${className}`}>
      {url && state === "loading" ? <Div className="absolute inset-0 bg-gray-200 animate-pulse" /> : null}
      {url && state !== "error" ? (
        <Img
          src={url}
          alt={alt}
          className={`w-full h-full object-${objectFit}`}
          onLoad={(e) => { setState("done"); onLoad?.(e); }}
          onError={(e) => { setState("error"); onError?.(e); }}
        />
      ) : (
        <Div className="absolute inset-0 flex items-center justify-center bg-gray-100">
          <Span className="text-xs text-gray-400">Image unavailable</Span>
        </Div>
      )}
    </Div>
  );
}
