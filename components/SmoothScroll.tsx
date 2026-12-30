"use client";
import Lenis from "lenis";
import { useEffect } from "react";

/** Eases mouse-wheel scrolling and links within the page. Touch screens keep their own scrolling. */
export default function SmoothScroll() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lenis = new Lenis({ autoRaf: true, anchors: true, lerp: 0.09 });
    return () => lenis.destroy();
  }, []);
  return null;
}
