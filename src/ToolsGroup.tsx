import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

const svg = (children: ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);

/** Nástroje schované ve skupině „Tvary“ (pořadí a klávesy jako v Excalidraw). */
export const SHAPE_TOOLS = [
  { type: "rectangle", label: "Obdélník", key: "2", icon: svg(<rect x="4" y="4" width="16" height="16" rx="3" />) },
  { type: "diamond", label: "Kosočtverec", key: "3", icon: svg(<path d="M12 3.5 20.5 12 12 20.5 3.5 12Z" />) },
  { type: "ellipse", label: "Elipsa", key: "4", icon: svg(<circle cx="12" cy="12" r="8.5" />) },
  { type: "arrow", label: "Šipka", key: "5", icon: svg(<path d="M5 19 19 5M10 5h9v9" />) },
  { type: "line", label: "Čára", key: "6", icon: svg(<path d="M4 12h16" />) },
  { type: "freedraw", label: "Kreslení", key: "7", icon: svg(<path d="M4 20l4-1L19 8l-3-3L5 16Z M14 7l3 3" />) },
] as const;

export type ShapeTool = (typeof SHAPE_TOOLS)[number]["type"];

export const isShapeTool = (t: string): t is ShapeTool => SHAPE_TOOLS.some((s) => s.type === t);

const toolOf = (type: ShapeTool) => SHAPE_TOOLS.find((s) => s.type === type)!;

type Props = {
  activeTool: string;
  pinned: ShapeTool[];
  dark: boolean;
  onSelect: (type: ShapeTool) => void;
  onPinnedChange: (pinned: ShapeTool[]) => void;
};

type Drag = { tool: ShapeTool; from: "menu" | "bar"; startX: number; startY: number; moved: boolean };

/**
 * Tlačítko „Tvary“ v liště Excalidraw (místo šesti samostatných tlačítek) a připnuté nástroje vedle něj.
 * Nástroj z nabídky jde přetáhnout do lišty (připnout) a z lišty zase ven (odepnout).
 */
export function ToolsGroup({ activeTool, pinned, dark, onSelect, onPinnedChange }: Props) {
  const [host] = useState(() => {
    const el = document.createElement("div");
    el.className = "skica-tools";
    return el;
  });
  const [open, setOpen] = useState(false);
  const [lastTool, setLastTool] = useState<ShapeTool>("rectangle");
  const [ghost, setGhost] = useState<{ tool: ShapeTool; x: number; y: number } | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const groupBtnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuPos, setMenuPos] = useState<{ left: number; top?: number; bottom?: number }>({ left: 0 });

  // Umístí tlačítka do lišty Excalidraw místo skrytého tlačítka obdélníku (lišta se může překreslit).
  useEffect(() => {
    const place = () => {
      const anchor = document
        .querySelector('.excalidraw .App-toolbar input[data-testid="toolbar-rectangle"]')
        ?.closest(".ToolIcon");
      if (!anchor) {
        if (host.isConnected) host.remove();
        return;
      }
      if (host.nextSibling !== anchor) anchor.parentNode?.insertBefore(host, anchor);
    };
    place();
    const observer = new MutationObserver(place);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      host.remove();
    };
  }, [host]);

  useEffect(() => {
    if (isShapeTool(activeTool)) setLastTool(activeTool);
  }, [activeTool]);

  // Zavřít nabídku klikem mimo nebo Escapem.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!menuRef.current?.contains(t) && !groupBtnRef.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const toggleMenu = () => {
    const r = groupBtnRef.current?.getBoundingClientRect();
    if (r) {
      const left = Math.min(Math.max(r.left + r.width / 2, 140), window.innerWidth - 140);
      // Lišta nahoře → nabídka pod ní; lišta dole (mobil) → nad ní.
      setMenuPos(
        r.top < window.innerHeight / 2
          ? { left, top: r.bottom + 10 }
          : { left, bottom: window.innerHeight - r.top + 10 },
      );
    }
    setOpen((o) => !o);
  };

  const isOverToolbar = (x: number, y: number) => {
    const r = host.closest(".App-toolbar")?.getBoundingClientRect();
    return !!r && x >= r.left && x <= r.right && y >= r.top - 8 && y <= r.bottom + 8;
  };

  const startDrag = (e: ReactPointerEvent, tool: ShapeTool, from: Drag["from"]) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { tool, from, startX: e.clientX, startY: e.clientY, moved: false };
  };

  const moveDrag = (e: ReactPointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 6) return;
    d.moved = true;
    setGhost({ tool: d.tool, x: e.clientX, y: e.clientY });
  };

  const endDrag = (e: ReactPointerEvent) => {
    const d = dragRef.current;
    dragRef.current = null;
    setGhost(null);
    if (!d) return;
    if (!d.moved) {
      onSelect(d.tool);
      setOpen(false);
      return;
    }
    const over = isOverToolbar(e.clientX, e.clientY);
    if (d.from === "menu" && over && !pinned.includes(d.tool)) {
      onPinnedChange([...pinned, d.tool]);
      setOpen(false);
    } else if (d.from === "bar" && !over) {
      onPinnedChange(pinned.filter((t) => t !== d.tool));
    }
  };

  const cancelDrag = () => {
    dragRef.current = null;
    setGhost(null);
  };

  const dragProps = (tool: ShapeTool, from: Drag["from"]) => ({
    onPointerDown: (e: ReactPointerEvent) => startDrag(e, tool, from),
    onPointerMove: moveDrag,
    onPointerUp: endDrag,
    onPointerCancel: cancelDrag,
    onKeyDown: (e: ReactKeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onSelect(tool);
        setOpen(false);
      }
    },
  });

  const groupTool = isShapeTool(activeTool) && !pinned.includes(activeTool) ? activeTool : lastTool;
  const groupActive = isShapeTool(activeTool) && !pinned.includes(activeTool);

  return (
    <>
      {createPortal(
        <>
          <button
            ref={groupBtnRef}
            type="button"
            className={`skica-tool skica-tool--group${groupActive ? " is-active" : ""}${open ? " is-open" : ""}`}
            title="Tvary"
            aria-label="Tvary"
            aria-expanded={open}
            onClick={toggleMenu}
          >
            {toolOf(groupTool).icon}
          </button>
          {pinned.map((type) => {
            const t = toolOf(type);
            return (
              <button
                key={type}
                type="button"
                className={`skica-tool${activeTool === type ? " is-active" : ""}`}
                title={`${t.label} — ${t.key} (přetažením z lišty odepneš)`}
                aria-label={t.label}
                {...dragProps(type, "bar")}
              >
                {t.icon}
              </button>
            );
          })}
        </>,
        host,
      )}

      {open &&
        createPortal(
          <div
            ref={menuRef}
            className={`skica-tools-menu${dark ? " is-dark" : ""}`}
            style={{ left: menuPos.left, top: menuPos.top, bottom: menuPos.bottom }}
            role="menu"
          >
            <div className="skica-tools-menu__grid">
              {SHAPE_TOOLS.map((t) => (
                <button
                  key={t.type}
                  type="button"
                  role="menuitem"
                  className={`skica-tools-menu__item${activeTool === t.type ? " is-active" : ""}`}
                  title={`${t.label} — ${t.key}`}
                  {...dragProps(t.type, "menu")}
                >
                  {t.icon}
                  <span>{t.label}</span>
                </button>
              ))}
            </div>
            <p className="skica-tools-menu__hint">Přetáhni nástroj do lišty a připni si ho.</p>
          </div>,
          document.body,
        )}

      {ghost &&
        createPortal(
          <div className="skica-tool-ghost" style={{ left: ghost.x, top: ghost.y }}>
            {toolOf(ghost.tool).icon}
          </div>,
          document.body,
        )}
    </>
  );
}
