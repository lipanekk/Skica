import { useState } from "react";
import { Sidebar } from "@excalidraw/excalidraw";
import type { PageMeta, PageType, Template } from "./storage";

export const TYPE_LABELS: Record<PageType, string> = {
  whiteboard: "Whiteboard",
  appmaker: "Appmaker",
  systemmaker: "Systemmaker",
};

export const PAGES_SIDEBAR = "skica-pages";

type Props = {
  pages: PageMeta[];
  activeId: string;
  templates: Template[];
  onSelect: (id: string) => void;
  onAdd: (type: PageType) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onSaveTemplate: () => void;
  onUseTemplate: (id: string) => void;
  onDeleteTemplate: (id: string) => void;
};

export function PagesSidebar(props: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [newType, setNewType] = useState<PageType>("whiteboard");

  const startRename = (page: PageMeta) => {
    setEditingId(page.id);
    setDraft(page.name);
  };

  const finishRename = () => {
    if (editingId && draft.trim()) props.onRename(editingId, draft.trim());
    setEditingId(null);
  };

  return (
    <Sidebar name={PAGES_SIDEBAR} className="skica-sidebar">
      <Sidebar.Header>
        <span className="skica-sidebar__title">Stránky</span>
      </Sidebar.Header>

      <div className="skica-sidebar__body">
        <ul className="skica-list">
          {props.pages.map((page) => {
            const active = page.id === props.activeId;
            return (
              <li key={page.id} className={`skica-list__item${active ? " is-active" : ""}`}>
                {editingId === page.id ? (
                  <input
                    className="skica-input"
                    value={draft}
                    autoFocus
                    onChange={(e) => setDraft(e.target.value)}
                    onBlur={finishRename}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") finishRename();
                      if (e.key === "Escape") setEditingId(null);
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    className="skica-list__name"
                    onClick={() => props.onSelect(page.id)}
                    onDoubleClick={() => startRename(page)}
                  >
                    {page.name}
                  </button>
                )}
                <button type="button" className="skica-icon-btn" title="Přejmenovat" onClick={() => startRename(page)}>
                  ✎
                </button>
                <button
                  type="button"
                  className="skica-icon-btn"
                  title="Smazat stránku"
                  disabled={props.pages.length <= 1}
                  onClick={() => props.onDelete(page.id)}
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
        <div className="skica-new-page">
          <select
            className="skica-input"
            title="Druh nové stránky"
            value={newType}
            onChange={(e) => setNewType(e.target.value as PageType)}
          >
            {(Object.keys(TYPE_LABELS) as PageType[]).map((t) => (
              <option key={t} value={t}>
                {TYPE_LABELS[t]}
              </option>
            ))}
          </select>
          <button type="button" className="skica-btn" onClick={() => props.onAdd(newType)}>
            + Nová stránka
          </button>
        </div>

        <div className="skica-sidebar__section">Šablony</div>
        <button type="button" className="skica-btn" onClick={props.onSaveTemplate}>
          Uložit tuto stránku jako šablonu
        </button>
        {props.templates.length === 0 ? (
          <p className="skica-hint">Zatím žádné šablony.</p>
        ) : (
          <ul className="skica-list">
            {props.templates.map((t) => (
              <li key={t.id} className="skica-list__item">
                <span className="skica-list__label">{t.name}</span>
                <button
                  type="button"
                  className="skica-small-btn"
                  title="Vytvořit novou stránku z této šablony"
                  onClick={() => props.onUseTemplate(t.id)}
                >
                  Použít
                </button>
                <button
                  type="button"
                  className="skica-icon-btn"
                  title="Smazat šablonu"
                  onClick={() => props.onDeleteTemplate(t.id)}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sidebar>
  );
}
