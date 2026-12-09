import { useEffect, useRef, useState } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { PALETTE } from "./palette";

const TOOLS = [
  { type: "selection", label: "Výběr" },
  { type: "freedraw", label: "Tužka" },
  { type: "eraser", label: "Guma" },
  { type: "text", label: "Text" },
] as const;

const WIDTHS = [
  { value: 1, label: "Tenká" },
  { value: 2, label: "Střední" },
  { value: 4, label: "Silná" },
] as const;

type Props = {
  api: ExcalidrawImperativeAPI | null;
  open: boolean;
  onClose: () => void;
  activeTool: string;
  strokeColor: string;
  onColor: (color: string) => void;
  dark: boolean;
};

const PANEL_W = 232;
const PANEL_H = 190;

/**
 * Rychlý panel nástrojů pro Apple Pencil (náhrada stisku Pencil Pro, který Safari webu nepředává):
 * objeví se u pera, nabízí nástroje, barvu a tloušťku. Tlačítko Guma přepíná gumu ⇄ předchozí nástroj.
 * Hover náhled: při vznášení pera nad plátnem kolečko v barvě a tloušťce čáry (tužka) / velikosti gumy.
 */
export function PencilQuickPanel({ api, open, onClose, activeTool, strokeColor, onColor, dark }: Props) {
  const penPos = useRef({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [width, setWidth] = useState(2);
  const beforeEraser = useRef("freedraw");
  const hoverRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Poslední místo pera + hover kolečko.
  useEffect(() => {
    const hide = () => {
      if (hoverRef.current) hoverRef.current.style.display = "none";
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "pen") return;
      penPos.current = { x: e.clientX, y: e.clientY };
      const el = hoverRef.current;
      if (!el || !api) return;
      const st = api.getAppState();
      const tool = st.activeTool.type;
      if (e.buttons !== 0 || (tool !== "freedraw" && tool !== "eraser")) return hide();
      const target = e.target as Element | null;
      if (!target?.closest("canvas.interactive")) return hide();
      const size = tool === "eraser" ? 20 : Math.max(4, st.currentItemStrokeWidth * st.zoom.value);
      el.style.display = "block";
      el.style.width = el.style.height = `${size}px`;
      el.style.transform = `translate(${e.clientX - size / 2}px, ${e.clientY - size / 2}px)`;
      el.style.background = tool === "eraser" ? "transparent" : st.currentItemStrokeColor;
      el.style.borderColor = tool === "eraser" ? "#888" : "transparent";
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType === "pen") penPos.current = { x: e.clientX, y: e.clientY };
      hide();
    };
    window.addEventListener("pointermove", move, { capture: true, passive: true });
    window.addEventListener("pointerdown", down, { capture: true, passive: true });
    document.addEventListener("pointerleave", hide);
    return () => {
      window.removeEventListener("pointermove", move, { capture: true });
      window.removeEventListener("pointerdown", down, { capture: true });
      document.removeEventListener("pointerleave", hide);
    };
  }, [api]);

  // Při otevření umístit panel k peru (v rámci okna) a vzít tloušťku z Excalidraw.
  useEffect(() => {
    if (!open) return;
    const { x, y } = penPos.current;
    setPos({
      x: Math.max(8, Math.min(window.innerWidth - PANEL_W - 8, x - PANEL_W / 2)),
      y: Math.max(8, Math.min(window.innerHeight - PANEL_H - 8, y + 24)),
    });
    if (api) setWidth(api.getAppState().currentItemStrokeWidth);
  }, [open, api]);

  // Zavřít klepnutím mimo panel.
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!panelRef.current?.contains(e.target as Node) && !(e.target as Element).closest(".skica-pen-open")) onClose();
    };
    window.addEventListener("pointerdown", outside, true);
    return () => window.removeEventListener("pointerdown", outside, true);
  }, [open, onClose]);

  useEffect(() => {
    if (activeTool !== "eraser") beforeEraser.current = activeTool === "selection" ? beforeEraser.current : activeTool;
  }, [activeTool]);

  const pickTool = (type: string) => {
    if (!api) return;
    if (type === "eraser" && activeTool === "eraser") type = beforeEraser.current;
    api.setActiveTool({ type: type as never });
    onClose();
  };

  const pickWidth = (value: number) => {
    if (!api) return;
    setWidth(value);
    const st = api.getAppState();
    api.updateScene({
      elements: api
        .getSceneElementsIncludingDeleted()
        .map((el) => (st.selectedElementIds[el.id] && !el.isDeleted && el.type !== "text" ? { ...el, strokeWidth: value } : el)),
      appState: { currentItemStrokeWidth: value },
    });
  };

  return (
    <>
      <div ref={hoverRef} className="skica-pen-hover" aria-hidden="true" />
      {open && (
        <div
          ref={panelRef}
          className={`skica-pen-panel${dark ? " is-dark" : ""}`}
          style={{ left: pos.x, top: pos.y, width: PANEL_W }}
        >
          <div className="skica-pen-panel__row">
            {TOOLS.map((t) => (
              <button
                key={t.type}
                type="button"
                className={activeTool === t.type ? "is-active" : ""}
                onClick={() => pickTool(t.type)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="skica-pen-panel__row">
            {PALETTE.map((p) => (
              <button
                key={p.color}
                type="button"
                title={p.name}
                aria-label={p.name}
                className={`skica-pen-panel__color${strokeColor.toLowerCase() === p.color ? " is-active" : ""}`}
                style={{ background: p.color }}
                onClick={() => onColor(p.color)}
              />
            ))}
          </div>
          <div className="skica-pen-panel__row">
            {WIDTHS.map((w) => (
              <button
                key={w.value}
                type="button"
                className={width === w.value ? "is-active" : ""}
                onClick={() => pickWidth(w.value)}
              >
                {w.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
