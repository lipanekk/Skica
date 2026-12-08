import { useCallback, useMemo, useRef, useState } from "react";
import {
  CaptureUpdateAction,
  Excalidraw,
  FONT_FAMILY,
  MainMenu,
  THEME,
} from "@excalidraw/excalidraw";
import type {
  AppState,
  BinaryFiles,
  ExcalidrawImperativeAPI,
  ExcalidrawInitialDataState,
} from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import {
  createSaver,
  deletePage,
  emptyScene,
  loadIndex,
  loadLibrary,
  loadPage,
  loadTemplates,
  newId,
  pickAppState,
  saveIndex,
  saveLibrary,
  saveTemplates,
  writePage,
  type PagesIndex,
  type SceneData,
  type Template,
} from "./storage";
import { defaultLibraryItems } from "./botLibrary";
import { PAGES_SIDEBAR, PagesSidebar } from "./PagesSidebar";

/** Výchozí styl nových tvarů: čisté čáry a ostré rohy (ne „ručně kreslené“). */
const CLEAN_STYLE: Partial<AppState> = {
  currentItemRoughness: 0,
  currentItemRoundness: "sharp",
  currentItemFontFamily: FONT_FAMILY.Nunito,
};

const PagesIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <rect x="7" y="3" width="13" height="15" rx="2" />
    <path d="M4 7v12a2 2 0 0 0 2 2h10" />
  </svg>
);

export default function App() {
  const saver = useMemo(() => createSaver(500), []);
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [index, setIndex] = useState<PagesIndex | null>(null);
  const [templates, setTemplates] = useState<Template[]>([]);

  // Aktivní stránka pro ukládání; null = ještě se nenačetlo, nic se neukládá.
  const activeIdRef = useRef<string | null>(null);
  const indexRef = useRef<PagesIndex | null>(null);
  const prevNewElementRef = useRef<AppState["newElement"]>(null);

  const updateIndex = useCallback((next: PagesIndex) => {
    indexRef.current = next;
    setIndex(next);
    void saveIndex(next);
  }, []);

  const initialData = useMemo(
    () => async (): Promise<ExcalidrawInitialDataState> => {
      const [idx, tmpl, library] = await Promise.all([loadIndex(), loadTemplates(), loadLibrary()]);
      const scene = await loadPage(idx.activeId);
      indexRef.current = idx;
      activeIdRef.current = idx.activeId;
      setIndex(idx);
      setTemplates(tmpl);
      return {
        elements: scene.elements,
        appState: { ...scene.appState, ...CLEAN_STYLE },
        files: scene.files,
        libraryItems: library ?? defaultLibraryItems(),
      };
    },
    [],
  );

  /** Zobrazí scénu v editoru (po přepnutí stránky). */
  const showScene = useCallback(
    (scene: SceneData) => {
      if (!api) return;
      api.addFiles(Object.values(scene.files));
      api.updateScene({
        elements: scene.elements,
        appState: { ...scene.appState, editingTextElement: null, selectedElementIds: {} },
        captureUpdate: CaptureUpdateAction.NEVER,
      });
      api.history.clear();
    },
    [api],
  );

  const switchTo = useCallback(
    async (id: string, nextIndex?: PagesIndex) => {
      const idx = nextIndex ?? indexRef.current;
      if (!api || !idx) return;
      await saver.flush();
      const scene = await loadPage(id);
      activeIdRef.current = id;
      updateIndex({ ...idx, activeId: id });
      showScene(scene);
    },
    [api, saver, showScene, updateIndex],
  );

  /** Založí novou stránku s danou scénou a přepne na ni. */
  const addPage = useCallback(
    async (name: string, scene: SceneData) => {
      const idx = indexRef.current;
      if (!idx) return;
      const id = newId();
      await writePage(id, scene);
      await switchTo(id, { ...idx, pages: [...idx.pages, { id, name }] });
    },
    [switchTo],
  );

  const handleAdd = () => {
    const count = indexRef.current?.pages.length ?? 0;
    void addPage(`Stránka ${count + 1}`, emptyScene());
  };

  const handleRename = (id: string, name: string) => {
    const idx = indexRef.current;
    if (!idx) return;
    updateIndex({ ...idx, pages: idx.pages.map((p) => (p.id === id ? { ...p, name } : p)) });
  };

  const handleDelete = async (id: string) => {
    const idx = indexRef.current;
    if (!idx || idx.pages.length <= 1) return;
    const page = idx.pages.find((p) => p.id === id);
    if (!window.confirm(`Opravdu smazat stránku „${page?.name}“?`)) return;
    const pages = idx.pages.filter((p) => p.id !== id);
    if (id === idx.activeId) {
      const pos = idx.pages.findIndex((p) => p.id === id);
      const nextActive = pages[Math.min(pos, pages.length - 1)].id;
      await saver.flush();
      // Smazanou stránku už neukládat.
      activeIdRef.current = null;
      await switchTo(nextActive, { pages, activeId: nextActive });
    } else {
      updateIndex({ ...idx, pages });
    }
    await deletePage(id);
  };

  const handleSaveTemplate = () => {
    if (!api) return;
    const pageName = indexRef.current?.pages.find((p) => p.id === activeIdRef.current)?.name ?? "";
    const name = window.prompt("Název šablony:", pageName);
    if (!name?.trim()) return;
    const template: Template = {
      id: newId(),
      name: name.trim(),
      elements: api.getSceneElements(),
      appState: pickAppState(api.getAppState()),
      files: api.getFiles(),
    };
    const next = [...templates, template];
    setTemplates(next);
    void saveTemplates(next);
  };

  const handleUseTemplate = (id: string) => {
    const t = templates.find((x) => x.id === id);
    if (!t) return;
    void addPage(t.name, { elements: t.elements, appState: t.appState, files: t.files });
  };

  const handleDeleteTemplate = (id: string) => {
    const t = templates.find((x) => x.id === id);
    if (!window.confirm(`Opravdu smazat šablonu „${t?.name}“?`)) return;
    const next = templates.filter((x) => x.id !== id);
    setTemplates(next);
    void saveTemplates(next);
  };

  const handleChange = (
    elements: readonly ExcalidrawElement[],
    appState: AppState,
    files: BinaryFiles,
  ) => {
    // Nově nakreslený obdélník → rovnou otevřít psaní textu uvnitř.
    const prev = prevNewElementRef.current;
    prevNewElementRef.current = appState.newElement;
    if (prev?.type === "rectangle" && !appState.newElement && !appState.editingTextElement) {
      const rect = elements.find((el) => el.id === prev.id && !el.isDeleted);
      if (
        rect &&
        appState.selectedElementIds[rect.id] &&
        !rect.boundElements?.some((b) => b.type === "text")
      ) {
        // Excalidraw při Enteru na vybraném obdélníku začne psát text v něm.
        setTimeout(() => {
          document
            .querySelector(".excalidraw canvas.interactive")
            ?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
        }, 0);
      }
    }

    const pageId = activeIdRef.current;
    if (pageId) saver.schedule(pageId, { elements, appState: pickAppState(appState), files });
  };

  const activeName = index?.pages.find((p) => p.id === index.activeId)?.name ?? "";
  const openPages = () => api?.toggleSidebar({ name: PAGES_SIDEBAR });

  return (
    <Excalidraw
      langCode="cs-CZ"
      initialData={initialData}
      onChange={handleChange}
      onLibraryChange={(items) => saveLibrary(items)}
      excalidrawAPI={setApi}
      renderTopRightUI={(isMobile, appState) => {
        // Na mobilu se vedle lišty nevejde; stránky i tmavý režim jsou tam v menu ☰.
        if (isMobile) return null;
        const isDark = appState.theme === THEME.DARK;
        return (
          <div className="skica-top-right">
            <button type="button" className="skica-pages-button" title="Stránky a šablony" onClick={openPages}>
              <PagesIcon />
              <span className="skica-pages-button__name">{activeName}</span>
            </button>
            <button
              type="button"
              className="skica-theme-button"
              title={isDark ? "Světlý režim" : "Tmavý režim"}
              aria-label={isDark ? "Světlý režim" : "Tmavý režim"}
              onClick={() =>
                api?.updateScene({ appState: { theme: isDark ? THEME.LIGHT : THEME.DARK } })
              }
            >
              {isDark ? (
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              )}
            </button>
          </div>
        );
      }}
    >
      <MainMenu>
        <MainMenu.Item icon={<PagesIcon />} onSelect={openPages}>
          Stránky a šablony
        </MainMenu.Item>
        <MainMenu.Separator />
        <MainMenu.DefaultItems.LoadScene />
        <MainMenu.DefaultItems.SaveToActiveFile />
        <MainMenu.DefaultItems.Export />
        <MainMenu.DefaultItems.SaveAsImage />
        <MainMenu.DefaultItems.SearchMenu />
        <MainMenu.DefaultItems.Help />
        <MainMenu.DefaultItems.ClearCanvas />
        <MainMenu.Separator />
        <MainMenu.DefaultItems.ToggleTheme />
        <MainMenu.DefaultItems.ChangeCanvasBackground />
      </MainMenu>

      {index && (
        <PagesSidebar
          pages={index.pages}
          activeId={index.activeId}
          templates={templates}
          onSelect={(id) => void switchTo(id)}
          onAdd={handleAdd}
          onRename={handleRename}
          onDelete={(id) => void handleDelete(id)}
          onSaveTemplate={handleSaveTemplate}
          onUseTemplate={handleUseTemplate}
          onDeleteTemplate={handleDeleteTemplate}
        />
      )}
    </Excalidraw>
  );
}
