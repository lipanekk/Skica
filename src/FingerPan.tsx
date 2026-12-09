import { useEffect } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

type Pt = { x: number; y: number };

/**
 * Pero kreslí a označuje, prst jen posouvá plátno (jeden prst) a zoomuje (dva prsty).
 * Platí po prvním dotyku perem, když je zapnutý pen mode Excalidraw. Bez UI.
 */
export function FingerPan({ api }: { api: ExcalidrawImperativeAPI | null }) {
  useEffect(() => {
    if (!api) return;
    const touches = new Map<number, Pt>();

    const active = () => {
      const st = api.getAppState();
      return st.penDetected && st.penMode;
    };

    const down = (e: PointerEvent) => {
      if (e.pointerType !== "touch" || !active()) return;
      if (!(e.target as Element | null)?.closest("canvas.interactive")) return;
      e.stopPropagation();
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    };

    const move = (e: PointerEvent) => {
      const prev = touches.get(e.pointerId);
      if (!prev) return;
      const cur = { x: e.clientX, y: e.clientY };
      const st = api.getAppState();
      const zoom = st.zoom.value;
      let scrollX = st.scrollX;
      let scrollY = st.scrollY;
      let newZoom: number = zoom;

      if (touches.size >= 2) {
        const other = [...touches.entries()].find(([id]) => id !== e.pointerId)![1];
        const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
        const before = dist(prev, other) || 1;
        const after = dist(cur, other);
        newZoom = Math.min(30, Math.max(0.1, zoom * (after / before)));
        const midBefore = { x: (prev.x + other.x) / 2, y: (prev.y + other.y) / 2 };
        const midAfter = { x: (cur.x + other.x) / 2, y: (cur.y + other.y) / 2 };
        scrollX += (midAfter.x - midBefore.x) / newZoom + midAfter.x / newZoom - midAfter.x / zoom;
        scrollY += (midAfter.y - midBefore.y) / newZoom + midAfter.y / newZoom - midAfter.y / zoom;
      } else {
        scrollX += (cur.x - prev.x) / zoom;
        scrollY += (cur.y - prev.y) / zoom;
      }
      touches.set(e.pointerId, cur);
      api.updateScene({ appState: { scrollX, scrollY, zoom: { value: newZoom as never } } });
    };

    const up = (e: PointerEvent) => {
      touches.delete(e.pointerId);
    };

    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
    };
  }, [api]);

  return null;
}
