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
function SyncButton({ className = "skica-home__back", prefix = "" }: { className?: string; prefix?: string }) {
  const status = useSyncStatus();
  if (status === "off") return null;
  const onClick = () => {
    if (status === "signed-out" || status === "needs-login") void signIn();
    else if (status === "error") void runSync();
    else if (status === "idle" && window.confirm("Odhlásit od Google Drive? Data na tomto zařízení zůstanou.")) signOut();
  };
  return (
    <button type="button" className={className} onClick={onClick} disabled={status === "syncing"}>
      {prefix}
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
function AnimatedLogo({ className = "skica-home__logo" }: { className?: string }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setI((n) => (n + 1) % LOGO_FONTS.length), 2000);
    return () => window.clearInterval(t);
  }, []);
  return (
    <div className={className} aria-label="Skica">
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

/** Barvy desek sešitů (tmavé dřevo a grafit), střídají se podle pořadí projektu. */
const COVER_COLORS = ["#4a3628", "#5a4434", "#3e3a36", "#6b4a31", "#474340"];

const PencilIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </svg>
);

const TrashIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 6h18" />
    <path d="M8 6V4h8v2" />
    <path d="M6 6l1 14h10l1-14" />
  </svg>
);

const ArrowIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12h14" />
    <path d="M13 6l6 6-6 6" />
  </svg>
);

/** Kolik sešitů ukázat na lístku vybraného projektu. */
const SLIP_PAGES = 4;

/** Úvodní obrazovka: velký nápis vlevo, projekty jako sešity na stole vpravo; vybraný projekt je zvednutý s lístkem sešitů. */
export function ProjectsScreen(props: ProjectsProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  const pagesOf = (id: string) => props.pages.filter((p) => p.projectId === id);
  const selected = props.projects.find((p) => p.id === selectedId) ?? props.projects[0];

  const startRename = (p: Project) => {
    setEditingId(p.id);
    setDraft(p.name);
  };
  const finishRename = () => {
    if (editingId && draft.trim()) props.onRename(editingId, draft.trim());
    setEditingId(null);
  };
  const renameInput = (className: string) => (
    <input
      className={className}
      value={draft}
      autoFocus
      onChange={(e) => setDraft(e.target.value)}
      onBlur={finishRename}
      onKeyDown={(e) => {
        if (e.key === "Enter") finishRename();
        if (e.key === "Escape") setEditingId(null);
      }}
    />
  );

  return (
    <div className="skica-home skica-home--desk">
      <aside className="skica-desk__side">
        <div className="skica-desk__intro">
          <AnimatedLogo className="skica-desk__logo" />
          <p className="skica-desk__tagline">
            Projekty: {props.projects.length} · Sešity: {props.pages.length}. Na čem budeš dnes kreslit?
          </p>
        </div>
        <div className="skica-desk__actions">
          <button type="button" className="skica-desk__new" onClick={props.onCreate}>
            + Nový projekt
          </button>
          <SyncButton className="skica-desk__sync" prefix="Google Drive · " />
        </div>
      </aside>

      <main className="skica-desk__list">
        {props.projects.length === 0 && <p className="skica-home__empty">Zatím žádné projekty.</p>}
        {props.projects.map((p, i) => {
          const pages = pagesOf(p.id);
          const num = String(i + 1).padStart(2, "0");
          const color = COVER_COLORS[i % COVER_COLORS.length];

          if (p.id === selected?.id) {
            return (
              <section key={p.id} className="skica-desk__row skica-desk__row--selected">
                <span className="skica-desk__num skica-desk__num--active">{num}</span>
                <button
                  type="button"
                  className="skica-desk__cover"
                  style={{ backgroundColor: color }}
                  onClick={() => props.onOpen(p.id)}
                  aria-label={`Otevřít ${p.name}`}
                >
                  <span className="skica-desk__label">
                    <span className="skica-desk__label-name">{p.name}</span>
                    <span className="skica-desk__count">Sešity: {pages.length}</span>
                  </span>
                  <span className="skica-desk__ribbon" />
                </button>
                <div className="skica-desk__slip">
                  {editingId === p.id ? (
                    renameInput("skica-desk__input skica-desk__input--slip")
                  ) : (
                    <h2 className="skica-desk__slip-title">{p.name}</h2>
                  )}
                  {pages.length === 0 ? (
                    <p className="skica-desk__slip-empty">Zatím žádné sešity.</p>
                  ) : (
                    <ul className="skica-desk__pages">
                      {pages.slice(0, SLIP_PAGES).map((pg) => (
                        <li key={pg.id} className="skica-desk__page">
                          {pg.name}
                        </li>
                      ))}
                      {pages.length > SLIP_PAGES && (
                        <li className="skica-desk__page skica-desk__page--more">a další ({pages.length - SLIP_PAGES})</li>
                      )}
                    </ul>
                  )}
                  <div className="skica-desk__slip-actions">
                    <button type="button" className="skica-desk__open" onClick={() => props.onOpen(p.id)}>
                      Otevřít projekt
                    </button>
                    <button type="button" className="skica-desk__slip-btn" onClick={() => startRename(p)}>
                      Přejmenovat
                    </button>
                    <button
                      type="button"
                      className="skica-desk__slip-btn skica-desk__slip-btn--icon skica-desk__danger"
                      title="Smazat"
                      aria-label="Smazat"
                      onClick={() => props.onDelete(p.id)}
                    >
                      <TrashIcon />
                    </button>
                  </div>
                </div>
              </section>
            );
          }

          return (
            <div key={p.id} className="skica-desk__row">
              <span className="skica-desk__num">{num}</span>
              <span className="skica-desk__mini" style={{ backgroundColor: color }} />
              {editingId === p.id ? (
                renameInput("skica-desk__input")
              ) : (
                <button type="button" className="skica-desk__pick" onClick={() => setSelectedId(p.id)}>
                  <span className="skica-desk__name">{p.name}</span>
                  <span className="skica-desk__count">Sešity: {pages.length}</span>
                </button>
              )}
              <div className="skica-desk__row-actions">
                <button
                  type="button"
                  className="skica-desk__round"
                  title="Přejmenovat"
                  aria-label="Přejmenovat"
                  onClick={() => startRename(p)}
                >
                  <PencilIcon />
                </button>
                <button
                  type="button"
                  className="skica-desk__round skica-desk__danger"
                  title="Smazat"
                  aria-label="Smazat"
                  onClick={() => props.onDelete(p.id)}
                >
                  <TrashIcon />
                </button>
                <button
                  type="button"
                  className="skica-desk__round skica-desk__round--go"
                  title="Otevřít"
                  aria-label={`Otevřít ${p.name}`}
                  onClick={() => props.onOpen(p.id)}
                >
                  <ArrowIcon />
                </button>
              </div>
            </div>
          );
        })}
      </main>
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
