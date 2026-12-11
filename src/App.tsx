import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CaptureUpdateAction,
  convertToExcalidrawElements,
  Excalidraw,
  FONT_FAMILY,
  getCommonBounds,
  MainMenu,
  newElementWith,
  ROUNDNESS,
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
  loadWorkspace,
  saveProjects,
  type Project,
  emptyScene,
  loadIndex,
  loadLibrary,
  loadPage,
  loadPinned,
  loadRadius,
  DEFAULT_RADIUS,
  loadTemplates,
  loadBlocks,
  saveBlocks,
  loadBigBlocks,
  saveBigBlocks,
  type Block,
  newId,
  pickAppState,
  saveIndex,
  saveLibrary,
  savePinned,
  saveRadius,
  saveTemplates,
  writePage,
  type PagesIndex,
  type SceneData,
  type Template,
} from "./storage";
import { PAGES_SIDEBAR, PagesSidebar } from "./PagesSidebar";
import { ShapeExtras, type ExtrasTarget } from "./ShapeExtras";
import { TextControls, type TextTarget } from "./TextControls";
import { BLOCKS_SIDEBAR, BlocksSidebar, cloneBlockElements } from "./BlocksSidebar";
import { MAKER_SIDEBAR, MAKER_TITLE, MakerSidebar } from "./MakerSidebar";
import { RadiusControl } from "./RadiusControl";
import { ProjectScreen, ProjectsScreen } from "./ProjectsScreen";
import { ColorBar, type ColorKind } from "./ColorBar";
import { AgentControls, type AgentTarget } from "./AgentControls";
import { PencilQuickPanel } from "./PencilQuickPanel";
import { FingerPan } from "./FingerPan";
import { isShapeTool, ToolsGroup, type ShapeTool } from "./ToolsGroup";
import { setPullAllowed, useSyncVersion } from "./sync";

/** Výchozí styl nových tvarů: čisté čáry (ne „ručně kreslené“) a normální písmo. */
const CLEAN_STYLE: Partial<AppState> = {
  currentItemRoughness: 0,
  currentItemFontFamily: FONT_FAMILY.Nunito,
};

/** Tvary, do kterých jde psát text. */
const TEXT_CONTAINERS = new Set(["rectangle", "diamond", "ellipse"]);

/** Prvky, u kterých jde nastavit zaoblení rohů v px (místo „Hrany“ ostré / kulaté). */
const ROUNDED_TYPES = new Set(["rectangle", "diamond", "image"]);

/** Zaoblení rohů v px (bez hodnoty = výchozí 32 px z Excalidraw). */
const radiusOf = (el: ExcalidrawElement) =>
  el.roundness ? (el.roundness.value ?? 32) : 0;

const roundnessFor = (radius: number): ExcalidrawElement["roundness"] =>
  radius > 0 ? { type: ROUNDNESS.ADAPTIVE_RADIUS, value: radius } : null;

/** Rozestup teček na pozadí (v jednotkách plátna). */
const DOT_GAP = 32;

/**
 * Pen mode Excalidraw (tužka kreslí, prst jen vybírá a dvěma prsty posouvá / zoomuje) se zapne sám
 * při prvním dotyku tužkou. Pamatuje se tu, aby platil i po návratu do projektu a otevření dalšího sešitu.
 */
let penState: Pick<AppState, "penMode" | "penDetected"> = { penMode: false, penDetected: false };

/** Výchozí je tmavý režim; přepnutí se pamatuje i pro další otevřené sešity. */
let themeState: AppState["theme"] = THEME.DARK;

/** Stav panelu zaoblení: zobrazený, pro které obdélníky a s jakou hodnotou. */
type RadiusUi = { visible: boolean; ids: string; value: number; dark: boolean };

const PenIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 20l4-1L19 8l-3-3L5 16Z M14 7l3 3" />
  </svg>
);

const BlocksIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="8" height="8" rx="1.5" />
    <rect x="13" y="3" width="8" height="8" rx="1.5" />
    <rect x="3" y="13" width="8" height="8" rx="1.5" />
    <path d="M17 13v8M13 17h8" />
  </svg>
);

const MakerIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path d="M15 3v18" />
  </svg>
);

const PagesIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <rect x="7" y="3" width="13" height="15" rx="2" />
    <path d="M4 7v12a2 2 0 0 0 2 2h10" />
  </svg>
);

const BackIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <path d="M15 18l-6-6 6-6" />
  </svg>
);

/** Obrazovka: seznam projektů → projekt (sešity) → plátno sešitu. */
type Screen =
  | { kind: "projects" }
  | { kind: "project"; projectId: string }
  | { kind: "canvas"; projectId: string; pageId: string };

export default function App() {
  const [screen, setScreen] = useState<Screen>({ kind: "projects" });
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [index, setIndex] = useState<PagesIndex | null>(null);
  const onCanvas = screen.kind === "canvas";
  const syncVersion = useSyncVersion();

  // Synchronizace smí stahovat nová data jen mimo plátno (aby se nepřepsal otevřený sešit).
  useEffect(() => {
    setPullAllowed(!onCanvas);
  }, [onCanvas]);

  // Seznamy se načtou po startu, po návratu z plátna (plátno si stránky ukládá samo) a po stažení dat z Drive.
  useEffect(() => {
    if (onCanvas) return;
    let cancelled = false;
    void loadWorkspace().then((ws) => {
      if (cancelled) return;
      setProjects(ws.projects);
      setIndex(ws.index);
    });
    return () => {
      cancelled = true;
    };
  }, [onCanvas, syncVersion]);

  const updateProjects = (next: Project[]) => {
    setProjects(next);
    void saveProjects(next);
  };

  const updateIndex = (next: PagesIndex) => {
    setIndex(next);
    void saveIndex(next);
  };

  if (screen.kind === "canvas") {
    return (
      <Canvas
        key={screen.projectId}
        projectId={screen.projectId}
        pageId={screen.pageId}
        onBack={() => setScreen({ kind: "project", projectId: screen.projectId })}
      />
    );
  }

  if (!projects || !index) return <div className="skica-home" />;

  if (screen.kind === "project") {
    const project = projects.find((p) => p.id === screen.projectId);
    if (!project) {
      setScreen({ kind: "projects" });
      return null;
    }
    const pages = index.pages.filter((p) => p.projectId === project.id);
    return (
      <ProjectScreen
        project={project}
        pages={pages}
        onBack={() => setScreen({ kind: "projects" })}
        onOpen={(id) => setScreen({ kind: "canvas", projectId: project.id, pageId: id })}
        onCreate={async () => {
          const id = newId();
          await writePage(id, emptyScene());
          updateIndex({
            ...index,
            pages: [...index.pages, { id, name: `Sešit ${pages.length + 1}`, projectId: project.id }],
          });
        }}
        onRename={(id, name) =>
          updateIndex({ ...index, pages: index.pages.map((p) => (p.id === id ? { ...p, name } : p)) })
        }
        onDelete={(id) => {
          const page = pages.find((p) => p.id === id);
          if (!window.confirm(`Opravdu smazat sešit „${page?.name}“?`)) return;
          const rest = index.pages.filter((p) => p.id !== id);
          updateIndex({ pages: rest, activeId: index.activeId === id ? (rest[0]?.id ?? "") : index.activeId });
          void deletePage(id);
        }}
      />
    );
  }

  return (
    <ProjectsScreen
      projects={projects}
      pages={index.pages}
      onOpen={(id) => setScreen({ kind: "project", projectId: id })}
      onCreate={() => updateProjects([...projects, { id: newId(), name: `Projekt ${projects.length + 1}` }])}
      onRename={(id, name) => updateProjects(projects.map((p) => (p.id === id ? { ...p, name } : p)))}
      onDelete={(id) => {
        const project = projects.find((p) => p.id === id);
        const doomed = index.pages.filter((p) => p.projectId === id);
        const msg =
          doomed.length > 0
            ? `Opravdu smazat projekt „${project?.name}“ i se sešity (${doomed.length})?`
            : `Opravdu smazat projekt „${project?.name}“?`;
        if (!window.confirm(msg)) return;
        const rest = index.pages.filter((p) => p.projectId !== id);
        // Nejdřív seznam stránek (bez projektu by se sešity jinak přiřadily jinam), pak projekt a obsah.
        updateIndex({
          pages: rest,
          activeId: rest.some((p) => p.id === index.activeId) ? index.activeId : (rest[0]?.id ?? ""),
        });
        updateProjects(projects.filter((p) => p.id !== id));
        for (const p of doomed) void deletePage(p.id);
      }}
    />
  );
}

type CanvasProps = { projectId: string; pageId: string; onBack: () => void };

/** Plátno sešitu (Excalidraw); postranní panel stránek ukazuje jen sešity daného projektu. */
function Canvas({ projectId, pageId, onBack }: CanvasProps) {
  const saver = useMemo(() => createSaver(500), []);
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [index, setIndex] = useState<PagesIndex | null>(null);
  const [templates, setTemplates] = useState<Template[]>([]);

  // Aktivní stránka pro ukládání; null = ještě se nenačetlo, nic se neukládá.
  const activeIdRef = useRef<string | null>(null);
  const indexRef = useRef<PagesIndex | null>(null);
  const prevNewElementRef = useRef<AppState["newElement"]>(null);
  const radiusRef = useRef(DEFAULT_RADIUS);
  /** Řetěz bloků v systemmakeru: hlavní tvar posledního bloku a všechna id řetězu. */
  const chainLastRef = useRef<string | null>(null);
  const chainIdsRef = useRef<Set<string>>(new Set());
  const [radiusUi, setRadiusUi] = useState<RadiusUi>({
    visible: false,
    ids: "",
    value: DEFAULT_RADIUS,
    dark: themeState === THEME.DARK,
  });

  const [activeTool, setActiveTool] = useState("selection");
  const [penPanelOpen, setPenPanelOpen] = useState(false);
  const [strokeColor, setStrokeColor] = useState("#1e1e1e");
  const [bgColor, setBgColor] = useState("transparent");
  const [pinned, setPinned] = useState<ShapeTool[]>([]);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [bigBlocks, setBigBlocks] = useState<Block[]>([]);
  const [hasSelection, setHasSelection] = useState(false);
  const [agentTarget, setAgentTarget] = useState<AgentTarget | null>(null);
  const [extrasTarget, setExtrasTarget] = useState<ExtrasTarget | null>(null);
  const [textTarget, setTextTarget] = useState<TextTarget | null>(null);
  // Plátno Excalidraw je průhledné, barvu pozadí stránky (a tečky) kreslí vrstva pod ním.
  const bgRef = useRef("#ffffff");
  const dotsRef = useRef<HTMLDivElement>(null);

  /** Posune a zvětší tečky podle posunu a zoomu plátna. */
  const updateDots = useCallback((appState: Pick<AppState, "scrollX" | "scrollY" | "zoom" | "theme">) => {
    const el = dotsRef.current;
    if (!el) return;
    const size = DOT_GAP * appState.zoom.value;
    el.style.backgroundColor = bgRef.current;
    el.style.backgroundSize = `${size}px ${size}px`;
    el.style.backgroundPosition = `${appState.scrollX * appState.zoom.value - size / 2}px ${
      appState.scrollY * appState.zoom.value - size / 2
    }px`;
    el.classList.toggle("is-hidden", size < 8);
    el.classList.toggle("is-dark", appState.theme === THEME.DARK);
    el.classList.toggle("is-custom", !/^(#fff(fff)?|white)$/i.test(bgRef.current));
  }, []);

  useEffect(() => {
    void loadPinned().then((p) => setPinned(p.filter(isShapeTool)));
    void loadBlocks().then(setBlocks);
    void loadBigBlocks().then(setBigBlocks);
  }, []);

  const handlePinned = (next: ShapeTool[]) => {
    setPinned(next);
    void savePinned(next);
  };

  const updateIndex = useCallback((next: PagesIndex) => {
    indexRef.current = next;
    setIndex(next);
    void saveIndex(next);
  }, []);

  const initialData = useMemo(
    () => async (): Promise<ExcalidrawInitialDataState> => {
      const [idx, tmpl, library, radius] = await Promise.all([
        loadIndex(),
        loadTemplates(),
        loadLibrary(),
        loadRadius(),
      ]);
      radiusRef.current = radius;
      if (idx.pages.some((p) => p.id === pageId)) {
        idx.activeId = pageId;
        void saveIndex(idx);
      }
      const scene = await loadPage(idx.activeId);
      bgRef.current = scene.appState.viewBackgroundColor;
      indexRef.current = idx;
      activeIdRef.current = idx.activeId;
      setIndex(idx);
      setTemplates(tmpl);
      return {
        elements: scene.elements,
        appState: {
          ...scene.appState,
          ...CLEAN_STYLE,
          ...penState,
          theme: themeState,
          viewBackgroundColor: "transparent",
          currentItemRoundness: radius > 0 ? "round" : "sharp",
        },
        files: scene.files,
        libraryItems: library ?? [],
      };
    },
    [pageId],
  );

  /** Zobrazí scénu v editoru (po přepnutí stránky). */
  const showScene = useCallback(
    (scene: SceneData) => {
      if (!api) return;
      api.addFiles(Object.values(scene.files));
      bgRef.current = scene.appState.viewBackgroundColor;
      api.updateScene({
        elements: scene.elements,
        appState: {
          ...scene.appState,
          viewBackgroundColor: "transparent",
          editingTextElement: null,
          selectedElementIds: {},
        },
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
    async (name: string, scene: SceneData, returnTo?: string) => {
      const idx = indexRef.current;
      if (!idx) return;
      const id = newId();
      await writePage(id, scene);
      await switchTo(id, { ...idx, pages: [...idx.pages, { id, name, projectId, ...(returnTo ? { returnTo } : {}) }] });
      // Pomocná stránka pro velký blok rovnou ukáže panel Nástroje.
      if (returnTo) api?.toggleSidebar({ name: MAKER_SIDEBAR, force: true });
    },
    [api, switchTo, projectId],
  );

  /** Sešity tohoto projektu. */
  const projectPagesOf = (idx: PagesIndex) => idx.pages.filter((p) => p.projectId === projectId);

  const handleAdd = () => {
    const count = indexRef.current ? projectPagesOf(indexRef.current).length : 0;
    void addPage(`Stránka ${count + 1}`, emptyScene());
  };

  const handleRename = (id: string, name: string) => {
    const idx = indexRef.current;
    if (!idx) return;
    updateIndex({ ...idx, pages: idx.pages.map((p) => (p.id === id ? { ...p, name } : p)) });
  };

  const handleDelete = async (id: string) => {
    const idx = indexRef.current;
    if (!idx) return;
    const own = projectPagesOf(idx);
    if (own.length <= 1) return;
    const page = idx.pages.find((p) => p.id === id);
    if (!window.confirm(`Opravdu smazat stránku „${page?.name}“?`)) return;
    const pages = idx.pages.filter((p) => p.id !== id);
    if (id === idx.activeId) {
      const ownRest = own.filter((p) => p.id !== id);
      const pos = own.findIndex((p) => p.id === id);
      const nextActive = ownRest[Math.min(pos, ownRest.length - 1)].id;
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
      appState: { ...pickAppState(api.getAppState()), viewBackgroundColor: bgRef.current },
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
    // Barva pozadí zvolená v menu → převezme ji vrstva s tečkami, plátno zůstane průhledné.
    if (appState.viewBackgroundColor !== "transparent") {
      bgRef.current = appState.viewBackgroundColor;
      api?.updateScene({ appState: { viewBackgroundColor: "transparent" } });
    }
    updateDots(appState);
    if (appState.penDetected) penState = { penMode: appState.penMode, penDetected: true };
    themeState = appState.theme;
    setActiveTool(appState.activeTool.type);
    // Sekce „Ikona a text“: vybraný je právě jeden tvar (spolu s jeho textem a ikonou).
    const selected = elements.filter((el) => !el.isDeleted && appState.selectedElementIds[el.id]);
    // Barvy v panelu: podle prvního vybraného prvku, jinak výchozí pro nové tvary.
    setStrokeColor(selected[0]?.strokeColor ?? appState.editingTextElement?.strokeColor ?? appState.currentItemStrokeColor);
    setBgColor(selected.find((el) => el.type !== "text")?.backgroundColor ?? appState.currentItemBackgroundColor);
    const shapes = selected.filter((el) => TEXT_CONTAINERS.has(el.type));
    const shape = shapes.length === 1 ? shapes[0] : null;
    const boundText = shape
      ? elements.find((el) => !el.isDeleted && el.type === "text" && el.containerId === shape.id)
      : undefined;
    const onlyShape =
      shape &&
      !appState.editingTextElement &&
      selected.every(
        (el) => el.id === shape.id || el.id === boundText?.id || el.customData?.skicaIconFor === shape.id,
      );
    const nextTarget: ExtrasTarget | null = onlyShape
      ? { id: shape.id, hasText: !!boundText }
      : null;
    // Vybraný agent (celá skupina s customData.skicaAgent): jméno a barva do sekce „Agent“.
    const groupId = selected[0]?.groupIds[0];
    const agentEls = groupId ? elements.filter((el) => !el.isDeleted && el.groupIds.includes(groupId)) : [];
    const agentBox = agentEls.find((el) => el.customData?.skicaAgent === "box");
    const agentName = agentEls.find((el) => el.customData?.skicaAgent === "name");
    const nextAgent: AgentTarget | null =
      groupId &&
      agentBox &&
      agentName?.type === "text" &&
      !appState.editingTextElement &&
      selected.every((el) => el.customData?.skicaAgent && el.groupIds.includes(groupId))
        ? { groupId, name: agentName.text, color: agentBox.strokeColor }
        : null;
    setAgentTarget((cur) =>
      cur?.groupId === nextAgent?.groupId && cur?.name === nextAgent?.name && cur?.color === nextAgent?.color
        ? cur
        : nextAgent,
    );
    setExtrasTarget((cur) =>
      cur?.id === nextTarget?.id && cur?.hasText === nextTarget?.hasText
        ? cur
        : nextTarget,
    );

    // Písmo a velikost: první vybraný text (i text ve vybraném tvaru), jinak výchozí pro nový text.
    // (Právě psaný text má přednost.)
    const selText =
      elements.find((el) => !el.isDeleted && el.id === appState.editingTextElement?.id) ??
      elements.find(
        (el) =>
          !el.isDeleted &&
          el.type === "text" &&
          (appState.selectedElementIds[el.id] || (el.containerId && appState.selectedElementIds[el.containerId])),
      );
    const nextText: TextTarget =
      selText?.type === "text"
        ? { fontFamily: selText.fontFamily, fontSize: selText.fontSize }
        : { fontFamily: appState.currentItemFontFamily, fontSize: appState.currentItemFontSize };
    setTextTarget((cur) =>
      cur?.fontFamily === nextText.fontFamily && cur?.fontSize === nextText.fontSize ? cur : nextText,
    );

    setHasSelection(
      !appState.editingTextElement && elements.some((el) => !el.isDeleted && appState.selectedElementIds[el.id]),
    );

    // Právě dokončený tvar (obdélník, kosočtverec, elipsa).
    const prev = prevNewElementRef.current;
    prevNewElementRef.current = appState.newElement;
    if (prev && TEXT_CONTAINERS.has(prev.type) && !appState.newElement && !appState.editingTextElement) {
      const shape = elements.find((el) => el.id === prev.id && !el.isDeleted);
      if (shape && appState.selectedElementIds[shape.id]) {
        // Nový obdélník / kosočtverec dostane nastavené zaoblení.
        if (ROUNDED_TYPES.has(shape.type) && radiusOf(shape) !== radiusRef.current && api) {
          api.updateScene({
            elements: api
              .getSceneElementsIncludingDeleted()
              .map((el) =>
                el.id === shape.id ? newElementWith(el, { roundness: roundnessFor(radiusRef.current) }) : el,
              ),
            captureUpdate: CaptureUpdateAction.EVENTUALLY,
          });
        }
        // Rovnou otevřít psaní textu uvnitř: Excalidraw při Enteru na vybraném tvaru začne psát text v něm.
        // Volá se hned (ne až později), aby tablet/telefon ukázal klávesnici.
        if (!shape.boundElements?.some((b) => b.type === "text")) {
          document
            .querySelector(".excalidraw canvas.interactive")
            ?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
        }
      }
    }

    // Panel zaoblení: vybrané obdélníky / kosočtverce / obrázky, nebo zvolený nástroj obdélník / kosočtverec.
    const selectedRects = elements.filter(
      (el) => ROUNDED_TYPES.has(el.type) && !el.isDeleted && !!appState.selectedElementIds[el.id],
    );
    const nextUi: RadiusUi = {
      visible:
        !appState.editingTextElement &&
        (selectedRects.length > 0 || ROUNDED_TYPES.has(appState.activeTool.type)),
      ids: selectedRects.map((el) => el.id).join(","),
      value: selectedRects.length > 0 ? radiusOf(selectedRects[0]) : radiusRef.current,
      dark: appState.theme === THEME.DARK,
    };
    setRadiusUi((cur) =>
      cur.visible === nextUi.visible &&
      cur.ids === nextUi.ids &&
      cur.value === nextUi.value &&
      cur.dark === nextUi.dark
        ? cur
        : nextUi,
    );

    const pageId = activeIdRef.current;
    if (pageId) saver.schedule(pageId, {
        elements,
        appState: { ...pickAppState(appState), viewBackgroundColor: bgRef.current },
        files,
      });
  };

  /** Posuvník zaoblení: změní vybrané obdélníky a zároveň výchozí hodnotu pro nové. */
  const handleRadius = (radius: number) => {
    radiusRef.current = radius;
    void saveRadius(radius);
    setRadiusUi((cur) => ({ ...cur, value: radius }));
    if (!api) return;
    const ids = new Set(radiusUi.ids ? radiusUi.ids.split(",") : []);
    api.updateScene({
      elements: api
        .getSceneElementsIncludingDeleted()
        .map((el) => (ids.has(el.id) ? newElementWith(el, { roundness: roundnessFor(radius) }) : el)),
      appState: { currentItemRoundness: radius > 0 ? "round" : "sharp" },
      captureUpdate: CaptureUpdateAction.EVENTUALLY,
    });
  };

  /**
   * Barva z panelu: pro nové tvary i pro vybrané prvky.
   * Obrys mění i text uvnitř vybraných tvarů a právě psaný text; pozadí jen vybrané tvary (ne text).
   */
  const handleColor = (kind: ColorKind, color: string) => {
    (kind === "stroke" ? setStrokeColor : setBgColor)(color);
    if (!api) return;
    const st = api.getAppState();
    const selected = st.selectedElementIds;
    const editingId = st.editingTextElement?.id;
    const hits = (el: ExcalidrawElement) =>
      kind === "stroke"
        ? !!selected[el.id] ||
          el.id === editingId ||
          (el.type === "text" && !!el.containerId && !!selected[el.containerId])
        : !!selected[el.id] && el.type !== "text";
    api.updateScene({
      elements: api
        .getSceneElementsIncludingDeleted()
        .map((el) =>
          hits(el) ? newElementWith(el, kind === "stroke" ? { strokeColor: color } : { backgroundColor: color }) : el,
        ),
      appState: {
        currentItemStrokeColor: kind === "stroke" ? color : st.currentItemStrokeColor,
        currentItemBackgroundColor: kind === "background" ? color : st.currentItemBackgroundColor,
      },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
  };

  const activePage = index?.pages.find((p) => p.id === index.activeId);
  const activeName = activePage?.name ?? "";
  const openMaker = () => api?.toggleSidebar({ name: MAKER_SIDEBAR });
  const openPages = () => api?.toggleSidebar({ name: PAGES_SIDEBAR });
  const openBlocks = () => api?.toggleSidebar({ name: BLOCKS_SIDEBAR });
  const togglePen = () => setPenPanelOpen((o) => !o);
  const goBack = async () => {
    await saver.flush();
    onBack();
  };

  const updateBlocks = (next: Block[]) => {
    setBlocks(next);
    void saveBlocks(next);
  };

  /** Uloží vybrané prvky (i text v nich a obrázky) jako nový blok. */
  const handleSaveBlock = () => {
    if (!api) return;
    const selected = api.getAppState().selectedElementIds;
    const elements = api
      .getSceneElements()
      .filter((el) => selected[el.id] || (el.type === "text" && el.containerId && selected[el.containerId]));
    if (elements.length === 0) return;
    const name = window.prompt("Název bloku:", "");
    if (!name?.trim()) return;
    updateBlocks([...blocks, { id: newId(), name: name.trim(), elements, files: api.getFiles() }]);
    api.setToast({ message: `Blok „${name.trim()}“ uložen`, duration: 2000 });
  };

  /** Vloží kopii prvků doprostřed obrazovky a vybere ji (bloky, rámy, tlačítka, velké bloky). */
  const insertElements = (
    elements: readonly ExcalidrawElement[],
    files: BinaryFiles = {},
    at?: { x: number; y: number },
  ) => {
    if (!api || elements.length === 0) return;
    const st = api.getAppState();
    const [minX, minY, maxX, maxY] = getCommonBounds(elements);
    // Bez místa = střed obrazovky; s místem (přetažení z panelu) = kde se blok pustil.
    const cx = -st.scrollX + (at ? at.x - st.offsetLeft : st.width / 2) / st.zoom.value;
    const cy = -st.scrollY + (at ? at.y - st.offsetTop : st.height / 2) / st.zoom.value;
    const copies = cloneBlockElements(elements, cx - (minX + maxX) / 2, cy - (minY + maxY) / 2);
    api.addFiles(Object.values(files));
    api.updateScene({
      elements: [...api.getSceneElementsIncludingDeleted(), ...copies],
      appState: {
        selectedElementIds: Object.fromEntries(copies.map((el) => [el.id, true as const])),
        selectedGroupIds: {},
      },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
  };

  /** Blok za sebou: vloží ho vpravo od posledního bloku řetězu a spojí šipkou. První blok jde doprostřed. */
  const chainElements = (elements: readonly ExcalidrawElement[], files: BinaryFiles = {}) => {
    if (!api || elements.length === 0) return;
    api.addFiles(Object.values(files));
    const all = api.getSceneElementsIncludingDeleted();
    const mainOf = (els: readonly ExcalidrawElement[]) =>
      els
        .filter((e) => e.type !== "text" && e.type !== "arrow" && e.type !== "image")
        .reduce<ExcalidrawElement | null>((m, e) => (!m || e.width * e.height > m.width * m.height ? e : m), null);
    const last = all.find((e) => e.id === chainLastRef.current && !e.isDeleted);
    const srcMain = mainOf(elements);
    if (!last || !srcMain) {
      const before = new Set(all.map((e) => e.id));
      insertElements(elements, files);
      const added = api.getSceneElementsIncludingDeleted().filter((e) => !before.has(e.id));
      chainIdsRef.current = new Set(added.map((e) => e.id));
      chainLastRef.current = mainOf(added)?.id ?? null;
      return;
    }
    const dx = last.x + last.width + 80 - srcMain.x;
    const dy = last.y + last.height / 2 - (srcMain.y + srcMain.height / 2);
    const copies = cloneBlockElements(elements, dx, dy);
    const newMain = mainOf(copies);
    if (!newMain) return;
    const [arrowEl] = convertToExcalidrawElements([
      {
        type: "arrow",
        x: last.x + last.width,
        y: last.y + last.height / 2,
        width: 80,
        height: 0,
        points: [
          [0, 0],
          [80, 0],
        ],
        strokeColor: "#1e1e1e",
        roughness: 0,
        strokeWidth: 1,
      },
    ]);
    // Šipka se naváže jen na tvary, na které Excalidraw umí vázat (kosodélník je čára, tam jen leží u hrany).
    const bindable = (el: ExcalidrawElement) => ["rectangle", "diamond", "ellipse"].includes(el.type);
    const arrow = {
      ...arrowEl,
      startBinding: bindable(last) ? { elementId: last.id, focus: 0, gap: 1 } : null,
      endBinding: bindable(newMain) ? { elementId: newMain.id, focus: 0, gap: 1 } : null,
    } as unknown as ExcalidrawElement;
    const bind = (el: ExcalidrawElement): ExcalidrawElement =>
      (el.id === last.id && bindable(last)) || (el.id === newMain.id && bindable(newMain))
        ? ({ ...el, boundElements: [...(el.boundElements ?? []), { id: arrow.id, type: "arrow" }] } as ExcalidrawElement)
        : el;
    const added = [...copies.map(bind), arrow];
    api.updateScene({
      elements: [...all.map(bind), ...added],
      appState: {
        selectedElementIds: Object.fromEntries(copies.map((el) => [el.id, true as const])),
        selectedGroupIds: {},
      },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    added.forEach((e) => chainIdsRef.current.add(e.id));
    chainLastRef.current = newMain.id;
    api.scrollToContent(added, { animate: true });
  };

  /** Celý řetěz uloží jako jeden velký blok. */
  const handleSaveChain = () => {
    if (!api) return;
    const els = api.getSceneElements().filter((e) => chainIdsRef.current.has(e.id));
    if (els.length === 0) {
      api.setToast({ message: "Nejdřív poskládej řetěz", duration: 2000 });
      return;
    }
    const name = window.prompt("Název systému:", "");
    if (!name?.trim()) return;
    const groupId = newId();
    const grouped = els.map((el) => ({ ...el, groupIds: [...el.groupIds, groupId] }));
    updateBigBlocks([...bigBlocks, { id: newId(), name: name.trim(), elements: grouped, files: api.getFiles() }]);
    api.setToast({ message: `Systém „${name.trim()}“ uložen`, duration: 2000 });
  };

  /** Vloží kopii bloku doprostřed obrazovky a vybere ji. */
  const handleInsertBlock = (id: string, at?: { x: number; y: number }) => {
    const block = blocks.find((b) => b.id === id);
    if (block) insertElements(block.elements, block.files, at);
  };

  const updateBigBlocks = (next: Block[]) => {
    setBigBlocks(next);
    void saveBigBlocks(next);
  };

  /** „Přidat velký blok“: nová prázdná stránka pro skládání, pamatuje si, odkud se přišlo. */
  const handleStartBigBlock = () => {
    const from = activeIdRef.current;
    if (!from) return;
    void addPage("Nový velký blok", emptyScene(), from);
  };

  /** „Přidat blok“: celá stránka se uloží jako velký blok, návrat na původní stránku, pomocná stránka se smaže. */
  const handleFinishBigBlock = async () => {
    const idx = indexRef.current;
    const builderId = activeIdRef.current;
    const builder = idx?.pages.find((p) => p.id === builderId);
    if (!api || !idx || !builderId || !builder?.returnTo) return;
    const elements = api.getSceneElements();
    if (elements.length === 0) {
      api.setToast({ message: "Nejdřív něco poskládej", duration: 2000 });
      return;
    }
    const name = window.prompt("Název velkého bloku:", "");
    if (!name?.trim()) return;
    // Celý blok jako jedna skupina, aby se po vložení posouval vcelku.
    const groupId = newId();
    const grouped = elements.map((el) => ({ ...el, groupIds: [...el.groupIds, groupId] }));
    updateBigBlocks([...bigBlocks, { id: newId(), name: name.trim(), elements: grouped, files: api.getFiles() }]);

    const pages = idx.pages.filter((p) => p.id !== builderId);
    const back = pages.some((p) => p.id === builder.returnTo) ? builder.returnTo : projectPagesOf({ ...idx, pages })[0]?.id;
    if (!back) return;
    await saver.flush();
    // Pomocnou stránku už neukládat.
    activeIdRef.current = null;
    await switchTo(back, { pages, activeId: back });
    await deletePage(builderId);
    api.setToast({ message: `Velký blok „${name.trim()}“ přidán`, duration: 2000 });
    api.toggleSidebar({ name: MAKER_SIDEBAR, force: true });
  };

  const handleDeleteBigBlock = (id: string) => {
    const b = bigBlocks.find((x) => x.id === id);
    if (!window.confirm(`Opravdu smazat velký blok „${b?.name}“?`)) return;
    updateBigBlocks(bigBlocks.filter((x) => x.id !== id));
  };

  const handleDeleteBlock = (id: string) => {
    const b = blocks.find((x) => x.id === id);
    if (!window.confirm(`Opravdu smazat blok „${b?.name}“?`)) return;
    updateBlocks(blocks.filter((x) => x.id !== id));
  };

  return (
    <div className="skica-app">
      <div ref={dotsRef} className="skica-dots" aria-hidden="true" />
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
              <button type="button" className="skica-pages-button" title="Zpět do projektu" onClick={() => void goBack()}>
                <BackIcon />
                <span className="skica-pages-button__name">Zpět</span>
              </button>
              <button type="button" className="skica-pages-button" title="Stránky a šablony" onClick={openPages}>
                <PagesIcon />
                <span className="skica-pages-button__name">{activeName}</span>
              </button>
              <button type="button" className="skica-pages-button" title={MAKER_TITLE} onClick={openMaker}>
                <MakerIcon />
                <span className="skica-pages-button__name">{MAKER_TITLE}</span>
              </button>
              <button type="button" className="skica-pages-button" title="Bloky" onClick={openBlocks}>
                <BlocksIcon />
                <span className="skica-pages-button__name">Bloky</span>
              </button>
              <button type="button" className="skica-pages-button skica-pen-open" title="Rychlý panel pera" onClick={togglePen}>
                <PenIcon />
                <span className="skica-pages-button__name">Pero</span>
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
          <MainMenu.Item icon={<BackIcon />} onSelect={() => void goBack()}>
            Zpět do projektu
          </MainMenu.Item>
          <MainMenu.Item icon={<PagesIcon />} onSelect={openPages}>
            Stránky a šablony
          </MainMenu.Item>
          <MainMenu.Item icon={<MakerIcon />} onSelect={openMaker}>
            {MAKER_TITLE}
          </MainMenu.Item>
          <MainMenu.Item icon={<BlocksIcon />} onSelect={openBlocks}>
            Bloky
          </MainMenu.Item>
          <MainMenu.Item icon={<PenIcon />} onSelect={togglePen}>
            Rychlý panel pera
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
            pages={projectPagesOf(index)}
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
        <MakerSidebar
          isBuilder={!!activePage?.returnTo}
          onInsert={insertElements}
          onChain={chainElements}
          onSaveChain={handleSaveChain}
          bigBlocks={bigBlocks}
          onStartBigBlock={handleStartBigBlock}
          onFinishBigBlock={() => void handleFinishBigBlock()}
          onRenameBigBlock={(id, name) => updateBigBlocks(bigBlocks.map((b) => (b.id === id ? { ...b, name } : b)))}
          onDeleteBigBlock={handleDeleteBigBlock}
        />
        <BlocksSidebar
          blocks={blocks}
          canSave={hasSelection}
          onSave={handleSaveBlock}
          onInsert={handleInsertBlock}
          onInsertBuiltin={insertElements}
          onRename={(id, name) => updateBlocks(blocks.map((b) => (b.id === id ? { ...b, name } : b)))}
          onDelete={handleDeleteBlock}
        />
      </Excalidraw>
      <ShapeExtras api={api} target={extrasTarget} />
      <AgentControls api={api} target={agentTarget} />
      <TextControls api={api} target={textTarget} />
      <ToolsGroup
        activeTool={activeTool}
        pinned={pinned}
        dark={radiusUi.dark}
        onSelect={(type) => api?.setActiveTool({ type })}
        onPinnedChange={handlePinned}
      />
      <FingerPan api={api} />
      <PencilQuickPanel
        api={api}
        open={penPanelOpen}
        onClose={() => setPenPanelOpen(false)}
        activeTool={activeTool}
        strokeColor={strokeColor}
        onColor={(c) => handleColor("stroke", c)}
        dark={radiusUi.dark}
      />
      <ColorBar kind="stroke" value={strokeColor} onChange={(c) => handleColor("stroke", c)} />
      <ColorBar kind="background" value={bgColor} onChange={(c) => handleColor("background", c)} />
      {hasSelection && (
        <button
          type="button"
          className={`skica-save-block${radiusUi.dark ? " is-dark" : ""}`}
          onClick={handleSaveBlock}
        >
          <BlocksIcon />
          Uložit jako blok
        </button>
      )}
      <RadiusControl value={radiusUi.value} visible={radiusUi.visible} onChange={handleRadius} />
    </div>
  );
}
