import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CaptureUpdateAction, FONT_FAMILY, newElementWith, restoreElements } from "@excalidraw/excalidraw";
import type { AppState, ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement, ExcalidrawTextElement } from "@excalidraw/excalidraw/element/types";

/** Písma v rozbalovacím seznamu (Excalidraw je umí načíst). */
const FONTS: { name: string; family: number; css: string }[] = [
  { name: "Nunito", family: FONT_FAMILY.Nunito, css: "Nunito" },
  { name: "Ručně psané", family: FONT_FAMILY.Excalifont, css: "Excalifont" },
  { name: "Lilita One", family: FONT_FAMILY["Lilita One"], css: "Lilita One" },
  { name: "Comic Shanns", family: FONT_FAMILY["Comic Shanns"], css: "Comic Shanns" },
  { name: "Liberation Sans", family: FONT_FAMILY["Liberation Sans"], css: "Liberation Sans" },
  { name: "Kód (Cascadia)", family: FONT_FAMILY.Cascadia, css: "Cascadia" },
  { name: "Virgil", family: FONT_FAMILY.Virgil, css: "Virgil" },
  { name: "Helvetica", family: FONT_FAMILY.Helvetica, css: "Helvetica" },
];

const SIZES = [
  { label: "S", value: 16 },
  { label: "M", value: 20 },
  { label: "L", value: 28 },
];

const MIN_SIZE = 8;
const MAX_SIZE = 200;
const PAD = 5; // odsazení textu v tvaru (jako v Excalidraw)

/** Aktuální písmo a velikost vybraného textu (nebo výchozí pro nový text). */
export type TextTarget = { fontFamily: number; fontSize: number };

/** Odsazení textu uvnitř tvaru podle typu tvaru (jako v Excalidraw). */
function containerOffsets(c: ExcalidrawElement) {
  if (c.type === "ellipse") {
    return { x: (c.width / 2) * (1 - Math.SQRT2 / 2) + PAD, y: (c.height / 2) * (1 - Math.SQRT2 / 2) + PAD };
  }
  if (c.type === "diamond") return { x: c.width / 4 + PAD, y: c.height / 4 + PAD };
  return { x: PAD, y: PAD };
}

/** Výška tvaru, aby se do něj vešel text dané výšky. */
function neededHeight(type: string, textHeight: number) {
  const h = Math.ceil(textHeight) + PAD * 2;
  if (type === "ellipse") return Math.round((h / Math.SQRT2) * 2);
  if (type === "diamond") return 2 * h;
  return h;
}

/** Text v tvaru znovu umístí podle zarovnání (a tvar případně zvětší). */
function placeBoundText(text: ExcalidrawTextElement, container: ExcalidrawElement) {
  const height = Math.max(container.height, neededHeight(container.type, text.height));
  const c = { ...container, height };
  const off = containerOffsets(c);
  const x =
    text.textAlign === "left"
      ? c.x + off.x
      : text.textAlign === "right"
        ? c.x + c.width - off.x - text.width
        : c.x + (c.width - text.width) / 2;
  const y =
    text.verticalAlign === "top"
      ? c.y + off.y
      : text.verticalAlign === "bottom"
        ? c.y + c.height - off.y - text.height
        : c.y + (c.height - text.height) / 2;
  return { text: { ...text, x, y }, container: c };
}

/** Změní písmo / velikost vybraných textů (i textů ve vybraných tvarech) a výchozí hodnoty pro nový text. */
function applyTextStyle(api: ExcalidrawImperativeAPI, patch: { fontFamily?: number; fontSize?: number }) {
  const all = api.getSceneElementsIncludingDeleted();
  const st = api.getAppState();
  const selected = st.selectedElementIds;
  // Při psaní textu je vybrané prázdné – mění se právě psaný text.
  const editingId = st.editingTextElement?.id;
  const byId = new Map(all.map((el) => [el.id, el]));
  const updated = new Map<string, ExcalidrawElement>();

  for (const el of all) {
    if (el.isDeleted || el.type !== "text") continue;
    const container = el.containerId ? byId.get(el.containerId) : undefined;
    if (!selected[el.id] && el.id !== editingId && !(container && selected[container.id])) continue;
    const changed = { ...el, ...patch } as ExcalidrawTextElement;
    // Přepočítat rozměry textu (zalomení v tvaru) pro nové písmo / velikost.
    const restored = restoreElements(container ? [container, changed] : [changed], null, {
      refreshDimensions: true,
      repairBindings: true,
    });
    const text = restored.find((x) => x.id === el.id) as ExcalidrawTextElement;
    if (container) {
      const placed = placeBoundText(text, container);
      updated.set(text.id, placed.text);
      updated.set(container.id, placed.container);
    } else {
      updated.set(text.id, text);
    }
  }

  api.updateScene({
    elements: all.map((el) => {
      const u = updated.get(el.id);
      return u ? newElementWith(u, {}, true) : el;
    }),
    appState: {
      currentItemFontFamily: (patch.fontFamily ?? api.getAppState().currentItemFontFamily) as AppState["currentItemFontFamily"],
      currentItemFontSize: patch.fontSize ?? api.getAppState().currentItemFontSize,
    },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
}

type Props = {
  api: ExcalidrawImperativeAPI | null;
  target: TextTarget | null;
};

/**
 * V panelu vlastností textu místo ikonek písma a S/M/L/XL:
 * rozbalovací seznam písem a velikost v px + tlačítka S, M, L.
 */
export function TextControls({ api, target }: Props) {
  const [host] = useState(() => {
    const el = document.createElement("div");
    el.className = "skica-text-controls";
    return el;
  });
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  // Umístit na místo (skryté) sekce Písmo v panelu vlastností.
  useEffect(() => {
    const place = () => {
      const anchor = document
        .querySelector('.excalidraw .panelColumn [data-testid="font-family-normal"]')
        ?.closest("fieldset");
      if (!anchor) {
        if (host.isConnected) host.remove();
        return;
      }
      if (anchor.previousSibling !== host) anchor.parentNode?.insertBefore(host, anchor);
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
    if (target) setDraft(String(Math.round(target.fontSize)));
  }, [target?.fontSize]);

  if (!api || !target) return null;

  const current = FONTS.find((f) => f.family === target.fontFamily) ?? FONTS[0];

  const commitSize = () => {
    const n = Math.round(Number(draft));
    if (Number.isFinite(n) && n >= MIN_SIZE && n <= MAX_SIZE) applyTextStyle(api, { fontSize: n });
    else setDraft(String(Math.round(target.fontSize)));
  };

  return createPortal(
    <>
      <fieldset>
        <legend>Písmo</legend>
        <button
          type="button"
          className={`skica-font-select${open ? " is-open" : ""}`}
          style={{ fontFamily: `"${current.css}", sans-serif` }}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <span>{current.name}</span>
          <span aria-hidden="true">▾</span>
        </button>
        {open && (
          <ul className="skica-font-list" role="listbox">
            {FONTS.map((f) => (
              <li key={f.family}>
                <button
                  type="button"
                  role="option"
                  aria-selected={f.family === current.family}
                  className={`skica-font-list__item${f.family === current.family ? " is-active" : ""}`}
                  style={{ fontFamily: `"${f.css}", sans-serif` }}
                  onClick={() => {
                    applyTextStyle(api, { fontFamily: f.family });
                    setOpen(false);
                  }}
                >
                  {f.name}
                </button>
              </li>
            ))}
          </ul>
        )}
      </fieldset>
      <fieldset>
        <legend>Velikost písma</legend>
        <div className="skica-size">
          <label className="skica-size__input">
            <input
              type="number"
              inputMode="numeric"
              min={MIN_SIZE}
              max={MAX_SIZE}
              ref={inputRef}
              value={draft}
              aria-label="Velikost písma v px"
              onPointerDown={() => {
                // Při psaní textu Excalidraw po kliknutí sem psaní ukončí a vezme si fokus – vrátit ho do pole.
                if (!api.getAppState().editingTextElement) return;
                setTimeout(() => {
                  inputRef.current?.focus();
                  inputRef.current?.select();
                }, 50);
              }}
              onChange={(e) => {
                setDraft(e.target.value);
                // Změnit hned, jakmile je číslo platné.
                const n = Math.round(Number(e.target.value));
                if (e.target.value && n >= MIN_SIZE && n <= MAX_SIZE) applyTextStyle(api, { fontSize: n });
              }}
              onBlur={commitSize}
              onKeyDown={(e) => e.key === "Enter" && commitSize()}
            />
            <span>px</span>
          </label>
          {SIZES.map((s) => (
            <button
              key={s.label}
              type="button"
              title={`${s.value} px`}
              className={`skica-size__btn${Math.round(target.fontSize) === s.value ? " is-active" : ""}`}
              onClick={() => applyTextStyle(api, { fontSize: s.value })}
            >
              {s.label}
            </button>
          ))}
        </div>
      </fieldset>
    </>,
    host,
  );
}
