import { useEffect, useMemo, useState } from "react";
import { exportToSvg, Sidebar } from "@excalidraw/excalidraw";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { newId, type Block } from "./storage";
import { mcpBlock, SERVICES, serviceBlock } from "./botLibrary";

export const BLOCKS_SIDEBAR = "skica-blocks";

/**
 * Kopie prvků bloku s novými id (i skupiny, text v tvarech, šipky) posunutá o dx/dy,
 * aby šel blok vložit vícekrát.
 */
export function cloneBlockElements(elements: readonly ExcalidrawElement[], dx: number, dy: number): ExcalidrawElement[] {
  const ids = new Map<string, string>();
  const groups = new Map<string, string>();
  const idOf = (id: string) => ids.get(id) ?? id;
  for (const el of elements) ids.set(el.id, newId());
  const groupOf = (g: string) => {
    if (!groups.has(g)) groups.set(g, newId());
    return groups.get(g)!;
  };
  return elements.map((el) => {
    const copy: Record<string, unknown> = {
      ...el,
      id: idOf(el.id),
      x: el.x + dx,
      y: el.y + dy,
      groupIds: el.groupIds.map(groupOf),
      frameId: el.frameId ? idOf(el.frameId) : null,
      boundElements: el.boundElements?.map((b) => ({ ...b, id: idOf(b.id) })) ?? null,
      index: null,
      seed: Math.floor(Math.random() * 2 ** 31),
    };
    if ("containerId" in el && el.containerId) copy.containerId = idOf(el.containerId);
    if ("startBinding" in el && el.startBinding)
      copy.startBinding = { ...el.startBinding, elementId: idOf(el.startBinding.elementId) };
    if ("endBinding" in el && el.endBinding)
      copy.endBinding = { ...el.endBinding, elementId: idOf(el.endBinding.elementId) };
    return copy as unknown as ExcalidrawElement;
  });
}

/** Náhled bloku jako obrázek (SVG). */
function useBlockPreview(block: Block) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    exportToSvg({
      elements: block.elements,
      files: block.files,
      appState: { exportBackground: false, viewBackgroundColor: "transparent" },
      exportPadding: 6,
    })
      .then((svg: SVGSVGElement) => {
        if (!cancelled) setSrc(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.outerHTML)}`);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [block]);
  return src;
}

type ItemProps = {
  block: Block;
  onInsert: () => void;
  /** Bez onRename / onDelete (hotové bloky) se tlačítka nezobrazí. */
  onRename?: (name: string) => void;
  onDelete?: () => void;
};

export function BlockItem({ block, onInsert, onRename, onDelete }: ItemProps) {
  const preview = useBlockPreview(block);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(block.name);

  const finish = () => {
    if (draft.trim()) onRename?.(draft.trim());
    setEditing(false);
  };

  return (
    <li className="skica-block">
      <button type="button" className="skica-block__preview" title={`Vložit „${block.name}“`} onClick={onInsert}>
        {preview && <img src={preview} alt="" />}
      </button>
      <div className="skica-list__item">
        {editing ? (
          <input
            className="skica-input"
            value={draft}
            autoFocus
            onChange={(e) => setDraft(e.target.value)}
            onBlur={finish}
            onKeyDown={(e) => {
              if (e.key === "Enter") finish();
              if (e.key === "Escape") setEditing(false);
            }}
          />
        ) : (
          <span className="skica-list__label">{block.name}</span>
        )}
        {onRename && (
          <button
            type="button"
            className="skica-icon-btn"
            title="Přejmenovat"
            onClick={() => {
              setDraft(block.name);
              setEditing(true);
            }}
          >
            ✎
          </button>
        )}
        {onDelete && (
          <button type="button" className="skica-icon-btn" title="Smazat blok" onClick={onDelete}>
            ×
          </button>
        )}
      </div>
    </li>
  );
}

type Props = {
  blocks: Block[];
  canSave: boolean;
  onSave: () => void;
  onInsert: (id: string) => void;
  onInsertBuiltin: (elements: readonly ExcalidrawElement[], files: Block["files"]) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
};

/** Postranní panel s bloky: uložit výběr jako blok, vložit, přejmenovat, smazat. */
export function BlocksSidebar({ blocks, canSave, onSave, onInsert, onInsertBuiltin, onRename, onDelete }: Props) {
  const builtin = useMemo(() => [...SERVICES.map((s) => serviceBlock(s)), mcpBlock()], []);
  return (
    <Sidebar name={BLOCKS_SIDEBAR} className="skica-sidebar">
      <Sidebar.Header>
        <span className="skica-sidebar__title">Bloky</span>
      </Sidebar.Header>
      <div className="skica-sidebar__body">
        <button type="button" className="skica-btn" disabled={!canSave} onClick={onSave}>
          + Uložit výběr jako blok
        </button>
        <div className="skica-sidebar__section">Hotové</div>
        <ul className="skica-blocks skica-blocks--two">
          {builtin.map((b) => (
            <BlockItem key={b.id} block={b} onInsert={() => onInsertBuiltin(b.elements, b.files)} />
          ))}
        </ul>
        <div className="skica-sidebar__section">Moje bloky</div>
        {blocks.length === 0 ? (
          <p className="skica-hint">
            Zatím žádné bloky. Nakresli něco (třeba kartičku s logem), označ to a ulož jako blok.
          </p>
        ) : (
          <ul className="skica-blocks">
            {blocks.map((b) => (
              <BlockItem
                key={b.id}
                block={b}
                onInsert={() => onInsert(b.id)}
                onRename={(name) => onRename(b.id, name)}
                onDelete={() => onDelete(b.id)}
              />
            ))}
          </ul>
        )}
      </div>
    </Sidebar>
  );
}
