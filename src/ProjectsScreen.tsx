import { useState } from "react";
import { PAGE_TYPES, type PageMeta, type PageType, type Project } from "./storage";
import { TYPE_LABELS } from "./PagesSidebar";

type Item = { id: string; name: string; hint?: string };

type ListProps = {
  items: Item[];
  empty: string;
  onOpen: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
};

/** Seznam s otevřením, přejmenováním a smazáním (projekty i sešity). */
function ItemList(props: ListProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  const finishRename = () => {
    if (editingId && draft.trim()) props.onRename(editingId, draft.trim());
    setEditingId(null);
  };

  if (props.items.length === 0) return <p className="skica-home__empty">{props.empty}</p>;

  return (
    <ul className="skica-home__list">
      {props.items.map((item) => (
        <li key={item.id} className="skica-home__item">
          {editingId === item.id ? (
            <input
              className="skica-home__input"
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
            <button type="button" className="skica-home__open" onClick={() => props.onOpen(item.id)}>
              <span className="skica-home__name">{item.name}</span>
              {item.hint && <span className="skica-home__hint">{item.hint}</span>}
            </button>
          )}
          <button
            type="button"
            className="skica-home__icon"
            title="Přejmenovat"
            aria-label="Přejmenovat"
            onClick={() => {
              setEditingId(item.id);
              setDraft(item.name);
            }}
          >
            ✎
          </button>
          <button
            type="button"
            className="skica-home__icon"
            title="Smazat"
            aria-label="Smazat"
            onClick={() => props.onDelete(item.id)}
          >
            ×
          </button>
        </li>
      ))}
    </ul>
  );
}

type ProjectsProps = {
  projects: Project[];
  pages: PageMeta[];
  onOpen: (id: string) => void;
  onCreate: () => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
};

/** Úvodní obrazovka: seznam projektů. */
export function ProjectsScreen(props: ProjectsProps) {
  const count = (id: string) => props.pages.filter((p) => p.projectId === id).length;
  return (
    <div className="skica-home">
      <div className="skica-home__panel">
        <header className="skica-home__header">
          <h1 className="skica-home__title">Projekty</h1>
        </header>
        <button type="button" className="skica-home__primary" onClick={props.onCreate}>
          + Nový projekt
        </button>
        <ItemList
          items={props.projects.map((p) => ({ id: p.id, name: p.name, hint: `Sešity: ${count(p.id)}` }))}
          empty="Zatím žádné projekty."
          onOpen={props.onOpen}
          onRename={props.onRename}
          onDelete={props.onDelete}
        />
      </div>
    </div>
  );
}

type ProjectProps = {
  project: Project;
  pages: PageMeta[];
  onBack: () => void;
  onOpen: (id: string) => void;
  onCreate: (type: PageType) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
};

/** Otevřený projekt: seznam jeho sešitů. */
export function ProjectScreen(props: ProjectProps) {
  const [choosing, setChoosing] = useState(false);
  return (
    <div className="skica-home">
      <div className="skica-home__panel">
        <header className="skica-home__header">
          <button type="button" className="skica-home__back" onClick={props.onBack}>
            ← Zpět
          </button>
          <h1 className="skica-home__title">{props.project.name}</h1>
        </header>
        {choosing ? (
          <div className="skica-home__types">
            {PAGE_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                className="skica-home__primary"
                onClick={() => {
                  setChoosing(false);
                  props.onCreate(t);
                }}
              >
                {TYPE_LABELS[t]}
              </button>
            ))}
            <button type="button" className="skica-home__secondary" onClick={() => setChoosing(false)}>
              Zrušit
            </button>
          </div>
        ) : (
          <button type="button" className="skica-home__primary" onClick={() => setChoosing(true)}>
            + Nový sešit
          </button>
        )}
        <ItemList
          items={props.pages.map((p) => ({ id: p.id, name: p.name, hint: TYPE_LABELS[p.type] }))}
          empty="Zatím žádné sešity."
          onOpen={props.onOpen}
          onRename={props.onRename}
          onDelete={props.onDelete}
        />
      </div>
    </div>
  );
}
