"use client";
import { useEffect, useState } from "react";

/** SMIL inside an image ignores the embedding page's motion CSS. */
export function stillSvg(svg: string): string {
  return svg.replace(/<animate(?:Motion|Transform)?\b[^>]*\/>/gi, "").replace(/<animate(?:Motion|Transform)?\b[^>]*>[\s\S]*?<\/animate(?:Motion|Transform)?>/gi, "");
}
export function useReducedMotion() {
  // Start still until the preference is known, including during hydration.
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media?.matches ?? true);
    update(); media?.addEventListener("change", update);
    return () => media?.removeEventListener("change", update);
  }, []);
  return reduced;
}
