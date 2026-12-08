import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  CaptureUpdateAction,
  convertToExcalidrawElements,
  FONT_FAMILY,
  restoreElements,
} from "@excalidraw/excalidraw";
import type { BinaryFileData, DataURL, ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement, ExcalidrawTextElement, FileId } from "@excalidraw/excalidraw/element/types";
import { newId } from "./storage";

/** Vestavěné ikony (vnitřek SVG 24×24, kreslené čarou). */
const ICONS: { name: string; svg: string }[] = [
  { name: "Hvězda", svg: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z"/>' },
  { name: "Srdce", svg: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>' },
  { name: "Fajfka", svg: '<path d="M5 12.5l4.5 4.5L19 7.5"/>' },
  { name: "Křížek", svg: '<path d="M6 6l12 12M18 6L6 18"/>' },
  { name: "Plus", svg: '<path d="M12 5v14M5 12h14"/>' },
  { name: "Uživatel", svg: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>' },
  {
    name: "Robot",
    svg: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4"/><circle cx="12" cy="3.5" r="1"/><circle cx="9.5" cy="13" r="1.2"/><circle cx="14.5" cy="13" r="1.2"/>',
  },
  { name: "Žárovka", svg: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>' },
  { name: "Blesk", svg: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>' },
  { name: "Vlajka", svg: '<path d="M5 21V4h11l-2 4 2 4H5"/>' },
  { name: "Domů", svg: '<path d="M4 11l8-7 8 7M6 9.5V20h12V9.5"/>' },
  { name: "Pošta", svg: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>' },
  { name: "Zpráva", svg: '<path d="M4 5h16v11H9l-5 4z"/>' },
  { name: "Kalendář", svg: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>' },
  { name: "Hodiny", svg: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>' },
  { name: "Zámek", svg: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>' },
  { name: "Hledat", svg: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>' },
  { name: "Soubor", svg: '<path d="M6 3h8l4 4v14H6zM14 3v4h4"/>' },
  {
    name: "Databáze",
    svg: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/>',
  },
  { name: "Mrak", svg: '<path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z"/>' },
  { name: "Kód", svg: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5"/>' },
  { name: "Košík", svg: '<path d="M3 4h2l2.5 11h11L21 7H6.2"/><circle cx="9" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/>' },
  { name: "Pozor", svg: '<path d="M12 3l10 18H2zM12 10v5M12 18v.5"/>' },
  { name: "Info", svg: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>' },
];

/** Písma k výběru (Excalidraw je umí načíst). */
const FONTS: { name: string; family: number; css: string }[] = [
  { name: "Ručně psané", family: FONT_FAMILY.Excalifont, css: "Excalifont" },
  { name: "Normální", family: FONT_FAMILY.Nunito, css: "Nunito" },
  { name: "Lilita One", family: FONT_FAMILY["Lilita One"], css: "Lilita One" },
  { name: "Comic Shanns", family: FONT_FAMILY["Comic Shanns"], css: "Comic Shanns" },
  { name: "Liberation Sans", family: FONT_FAMILY["Liberation Sans"], css: "Liberation Sans" },
  { name: "Kód", family: FONT_FAMILY.Cascadia, css: "Cascadia" },
];

const svgDataUrl = (inner: string, color: string) =>
  `data:image/svg+xml;base64,${btoa(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="96" height="96" fill="none" stroke="${color}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`,
  )}` as DataURL;

const readFile = (file: File) =>
  new Promise<DataURL>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as DataURL);
    r.onerror = reject;
    r.readAsDataURL(file);
  });

const imageRatio = (src: string) =>
  new Promise<number>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1);
    img.onerror = () => resolve(1);
    img.src = src;
  });

/** Vybraný tvar, pro který se ukazuje sekce. */
export type ExtrasTarget = { id: string; fontFamily: number; hasText: boolean };

type Props = {
  api: ExcalidrawImperativeAPI | null;
  target: ExtrasTarget | null;
};

/**
 * Sekce v panelu vlastností vybraného tvaru: přidat ikonu (vestavěnou nebo vlastní obrázek),
 * přidat / upravit text a vybrat písmo textu.
 */
export function ShapeExtras({ api, target }: Props) {
  const [host] = useState(() => {
    const el = document.createElement("div");
    el.className = "skica-extras";
    return el;
  });
  const [showIcons, setShowIcons] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Vložit sekci na začátek panelu vlastností (panel se může překreslit).
  useEffect(() => {
    const place = () => {
      const panel = document.querySelector(".excalidraw .panelColumn");
      if (!panel) {
        if (host.isConnected) host.remove();
        return;
      }
      if (panel.firstChild !== host) panel.insertBefore(host, panel.firstChild);
    };
    place();
    const observer = new MutationObserver(place);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      host.remove();
    };
  }, [host]);

  useEffect(() => setShowIcons(false), [target?.id]);

  if (!target || !api) return null;

  const getShape = () => api.getSceneElements().find((el) => el.id === target.id);

  /** Vloží obrázek do tvaru vlevo a seskupí ho s tvarem (stará ikona tvaru se nahradí). */
  const insertIcon = async (dataURL: DataURL, mimeType: BinaryFileData["mimeType"]) => {
    const shape = getShape();
    if (!shape) return;
    const ratio = await imageRatio(dataURL);
    const fileId = newId() as FileId;
    api.addFiles([{ id: fileId, dataURL, mimeType, created: Date.now() }]);

    const size = Math.max(16, Math.min(64, shape.height * 0.55, shape.width * 0.35));
    const width = ratio >= 1 ? size : size * ratio;
    const height = ratio >= 1 ? size / ratio : size;
    const pad = shape.type === "rectangle" ? Math.min(16, (shape.height - height) / 2) : shape.width * 0.18;

    const all = api.getSceneElementsIncludingDeleted();
    const oldIcon = all.find((el) => !el.isDeleted && el.customData?.skicaIconFor === shape.id);
    const groupId = oldIcon?.groupIds[0] ?? newId();
    const inGroup = (el: ExcalidrawElement) =>
      el.groupIds.includes(groupId) ? el.groupIds : [groupId, ...el.groupIds];

    const [icon] = convertToExcalidrawElements([
      {
        type: "image",
        fileId,
        x: shape.x + Math.max(6, pad),
        y: shape.y + (shape.height - height) / 2,
        width,
        height,
        customData: { skicaIconFor: shape.id },
      },
    ]);

    api.updateScene({
      elements: [
        ...all.map((el) => {
          if (el.id === oldIcon?.id) return { ...el, isDeleted: true };
          if (el.id === shape.id || (el.type === "text" && el.containerId === shape.id))
            return { ...el, groupIds: inGroup(el) };
          return el;
        }),
        { ...icon, groupIds: inGroup(shape), status: "saved" } as ExcalidrawElement,
      ],
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    setShowIcons(false);
  };

  const pickBuiltIn = (svg: string) => {
    const shape = getShape();
    void insertIcon(svgDataUrl(svg, shape?.strokeColor ?? "#1e1e1e"), "image/svg+xml");
  };

  const pickUpload = async (file: File | undefined) => {
    if (!file || !file.type.startsWith("image/")) return;
    void insertIcon(await readFile(file), file.type as BinaryFileData["mimeType"]);
  };

  /** Otevře psaní textu ve tvaru (Excalidraw začne psát po Enteru na vybraném tvaru). */
  const addText = () => {
    const shape = getShape();
    if (!shape) return;
    api.updateScene({
      appState: { selectedElementIds: { [shape.id]: true }, selectedGroupIds: {}, editingGroupId: shape.groupIds[0] ?? null },
    });
    requestAnimationFrame(() =>
      document
        .querySelector(".excalidraw canvas.interactive")
        ?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })),
    );
  };

  /** Písmo textu v tvaru (a výchozí písmo pro nový text). */
  const setFont = (family: number) => {
    const all = api.getSceneElementsIncludingDeleted();
    const text = all.find(
      (el) => !el.isDeleted && el.type === "text" && el.containerId === target.id,
    );
    const container = all.find((el) => el.id === target.id);
    let updated = new Map<string, ExcalidrawElement>();
    if (text && container) {
      // Přepočítat velikost textu pro nové písmo.
      const fixed = restoreElements([container, { ...(text as ExcalidrawTextElement), fontFamily: family as ExcalidrawTextElement["fontFamily"] }], null, { refreshDimensions: true });
      updated = new Map(fixed.map((el) => [el.id, el]));
    }
    api.updateScene({
      elements: all.map((el) => updated.get(el.id) ?? el),
      appState: { currentItemFontFamily: family },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
  };

  return createPortal(
    <>
      <fieldset>
        <legend>Ikona a text</legend>
        <div className="skica-extras__row">
          <button
            type="button"
            className={`skica-extras__btn${showIcons ? " is-active" : ""}`}
            onClick={() => setShowIcons((s) => !s)}
          >
            Přidat ikonu
          </button>
          <button type="button" className="skica-extras__btn" onClick={addText}>
            {target.hasText ? "Upravit text" : "Přidat text"}
          </button>
        </div>
        {showIcons && (
          <div className="skica-extras__icons">
            {ICONS.map((icon) => (
              <button
                key={icon.name}
                type="button"
                className="skica-extras__icon"
                title={icon.name}
                aria-label={icon.name}
                onClick={() => pickBuiltIn(icon.svg)}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  dangerouslySetInnerHTML={{ __html: icon.svg }}
                />
              </button>
            ))}
            <button type="button" className="skica-extras__upload" onClick={() => fileRef.current?.click()}>
              ⬆ Nahrát vlastní (logo, obrázek)
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/svg+xml,image/gif,image/webp"
              hidden
              onChange={(e) => {
                void pickUpload(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>
        )}
      </fieldset>
      <fieldset>
        <legend>Písmo textu</legend>
        <div className="skica-extras__fonts">
          {FONTS.map((f) => (
            <button
              key={f.family}
              type="button"
              className={`skica-extras__font${target.fontFamily === f.family ? " is-active" : ""}`}
              style={{ fontFamily: `"${f.css}", sans-serif` }}
              title={f.name}
              onClick={() => setFont(f.family)}
            >
              {f.name}
            </button>
          ))}
        </div>
      </fieldset>
    </>,
    host,
  );
}
