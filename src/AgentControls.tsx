import { useEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { CaptureUpdateAction, convertToExcalidrawElements, newElementWith } from "@excalidraw/excalidraw";
import type { DataURL, ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement, FileId } from "@excalidraw/excalidraw/element/types";
import { AGENT_TEXT_X, agentIconSvg, agentTint } from "./botLibrary";
import { ColorPicker } from "./ColorPicker";
import { PALETTE } from "./palette";
import { newId } from "./storage";

/** Vybraný agent: skupina a jeho aktuální jméno a barva. */
export type AgentTarget = { groupId: string; name: string; color: string };

type Props = {
  api: ExcalidrawImperativeAPI | null;
  target: AgentTarget | null;
};

const toDataUrl = (svg: string) => `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}` as DataURL;

/** Sekce „Agent“ na začátku panelu vlastností vybraného agenta: jméno a barva (obrys, pozadí i ikona). */
export function AgentControls({ api, target }: Props) {
  const [host] = useState(() => {
    const el = document.createElement("div");
    el.className = "skica-extras skica-agent";
    return el;
  });
  const [draft, setDraft] = useState("");
  const [custom, setCustom] = useState(false);

  useEffect(() => {
    const place = () => {
      const panel = document.querySelector(".excalidraw .panelColumn");
      if (!panel) {
        if (host.isConnected) host.remove();
        return;
      }
      // Hned za sekcí „Ikona a text“ (ShapeExtras), jinak na začátek panelu.
      const extras = panel.querySelector(":scope > .skica-extras:not(.skica-agent)");
      if (extras) {
        if (extras.nextSibling !== host) extras.after(host);
      } else if (panel.firstChild !== host) {
        panel.insertBefore(host, panel.firstChild);
      }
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
    setDraft(target?.name ?? "");
    setCustom(false);
  }, [target?.groupId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!target || !api) return null;

  const parts = () => {
    const els = api.getSceneElementsIncludingDeleted().filter((el) => !el.isDeleted && el.groupIds.includes(target.groupId));
    const part = (kind: string) => els.find((el) => el.customData?.skicaAgent === kind);
    return { box: part("box"), icon: part("icon"), name: part("name") };
  };

  const apply = (changes: Map<string, ExcalidrawElement>) => {
    api.updateScene({
      elements: api.getSceneElementsIncludingDeleted().map((el) => changes.get(el.id) ?? el),
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
  };

  const rename = (value: string) => {
    setDraft(value);
    const { box, name } = parts();
    if (!box || !name || name.type !== "text") return;
    const text = value.trim() ? value : " ";
    const [t] = convertToExcalidrawElements([
      {
        type: "text",
        id: name.id,
        x: name.x,
        y: name.y,
        text,
        fontSize: name.fontSize,
        fontFamily: name.fontFamily,
        strokeColor: name.strokeColor,
        roughness: 0,
      },
    ]);
    const next = {
      ...t,
      y: box.y + (box.height - t.height) / 2,
      groupIds: name.groupIds,
      customData: name.customData,
      version: name.version + 1,
      versionNonce: Math.floor(Math.random() * 2 ** 31),
    } as ExcalidrawElement;
    const width = Math.max(180, Math.ceil(AGENT_TEXT_X + t.width + 16));
    apply(new Map([[name.id, next], [box.id, newElementWith(box, { width })]]));
  };

  const recolor = (color: string) => {
    const { box, icon } = parts();
    if (!box) return;
    const changes = new Map<string, ExcalidrawElement>([
      [box.id, newElementWith(box, { strokeColor: color, backgroundColor: agentTint(color) })],
    ]);
    if (icon && icon.type === "image") {
      const fileId = newId() as FileId;
      api.addFiles([{ id: fileId, dataURL: toDataUrl(agentIconSvg(color)), mimeType: "image/svg+xml", created: Date.now() }]);
      changes.set(icon.id, newElementWith(icon, { fileId }));
    }
    apply(changes);
  };

  const current = target.color.toLowerCase();
  const inPalette = PALETTE.some((p) => p.color === current);

  return createPortal(
    <div className="skica-colors">
        <div className="skica-sidebar__section">Agent</div>
        <input
          className="skica-input"
          value={draft}
          placeholder="Jméno agenta"
          aria-label="Jméno agenta"
          onChange={(e) => rename(e.target.value)}
        />
        <div className="skica-colors__row" role="radiogroup" aria-label="Barva agenta">
          {PALETTE.map(({ color, name }) => (
            <button
              key={color}
              type="button"
              role="radio"
              aria-checked={current === color}
              title={name}
              aria-label={name}
              className={`skica-colors__swatch${current === color ? " is-active" : ""}`}
              style={{ "--swatch": color } as CSSProperties}
              onClick={() => recolor(color)}
            />
          ))}
          <button
            type="button"
            role="radio"
            aria-checked={!inPalette}
            title="Vlastní barva"
            aria-label="Vlastní barva"
            className={`skica-colors__swatch skica-colors__custom${!inPalette ? " is-active" : ""}`}
            style={{ "--swatch": current } as CSSProperties}
            onClick={() => setCustom((o) => !o)}
          />
        </div>
        {custom && <ColorPicker value={current} onChange={recolor} />}
    </div>,
    host,
  );
}
