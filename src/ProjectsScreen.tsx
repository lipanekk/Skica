import { useEffect, useState } from "react";
import type { PageMeta, Project } from "./storage";
import { runSync, signIn, signOut, useSyncStatus } from "./sync";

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

const SYNC_LABEL = {
  "signed-out": "Přihlásit Googlem",
  "needs-login": "Přihlásit znovu",
  idle: "Synchronizováno ✓",
  syncing: "Synchronizuji…",
  error: "Chyba – zkusit znovu",
} as const;

/** Přihlášení k Google Drive a stav synchronizace mezi zařízeními. */
function SyncButton() {
  const status = useSyncStatus();
  if (status === "off") return null;
  const onClick = () => {
    if (status === "signed-out" || status === "needs-login") void signIn();
    else if (status === "error") void runSync();
    else if (status === "idle" && window.confirm("Odhlásit od Google Drive? Data na tomto zařízení zůstanou.")) signOut();
  };
  return (
    <button type="button" className="skica-home__back" onClick={onClick} disabled={status === "syncing"}>
      {SYNC_LABEL[status]}
    </button>
  );
}

/** Písma, mezi kterými se střídá nápis „Skica“ (systémová, bez stahování). */
const LOGO_FONTS = [
  'Georgia, "Times New Roman", serif',
  '"Brush Script MT", "Snell Roundhand", "Segoe Script", cursive',
  '"Courier New", Courier, monospace',
  'Impact, "Arial Black", "Helvetica Neue", sans-serif',
  '"Trebuchet MS", "Gill Sans", system-ui, sans-serif',
];

/** Šedý nápis „Skica“ vlevo nahoře, každé 2 s jiným písmem. */
function AnimatedLogo() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setI((n) => (n + 1) % LOGO_FONTS.length), 2000);
    return () => window.clearInterval(t);
  }, []);
  return (
    <div className="skica-home__logo" aria-label="Skica">
      <span key={i} style={{ fontFamily: LOGO_FONTS[i] }}>
        Skica
      </span>
    </div>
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
      <AnimatedLogo />
      <div className="skica-home__panel">
        <header className="skica-home__header">
          <h1 className="skica-home__title">Projekty</h1>
          <SyncButton />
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
  onCreate: () => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
};

/** Otevřený projekt: seznam jeho sešitů. */
export function ProjectScreen(props: ProjectProps) {
  return (
    <div className="skica-home">
      <div className="skica-home__panel">
        <header className="skica-home__header">
          <button type="button" className="skica-home__back" onClick={props.onBack}>
            ← Zpět
          </button>
          <h1 className="skica-home__title">{props.project.name}</h1>
        </header>
        <button type="button" className="skica-home__primary" onClick={props.onCreate}>
          + Nový sešit
        </button>
        <ItemList
          items={props.pages.map((p) => ({ id: p.id, name: p.name }))}
          empty="Zatím žádné sešity."
          onOpen={props.onOpen}
          onRename={props.onRename}
          onDelete={props.onDelete}
        />
      </div>
    </div>
  );
}
