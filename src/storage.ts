import { del, get, set as rawSet } from "idb-keyval";
import { touch } from "./sync";
import { restoreAppState, restoreElements } from "@excalidraw/excalidraw";
import type {
  AppState,
  BinaryFileData,
  BinaryFiles,
  LibraryItems,
} from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";

/** Zápis do IndexedDB + záznam změny pro synchronizaci. */
const set = async (key: string, value: unknown) => {
  await rawSet(key, value);
  touch(key);
};
/** Smazání z IndexedDB + záznam pro synchronizaci. */
const remove = async (key: string) => {
  await del(key);
  touch(key, true);
};

// Klíče v IndexedDB
const PAGES_KEY = "skica-pages";
const pageKey = (id: string) => `skica-page:${id}`;
const TEMPLATES_KEY = "skica-templates";
const LIBRARY_KEY = "skica-library";
const PROJECTS_KEY = "skica-projects";
// Staré klíče z první verze (jedna kresba) – převedou se na první stránku.
const LEGACY_SCENE_KEY = "skica-scene";
const LEGACY_FILES_KEY = "skica-files";

/** Ukládá se jen tahle část appState. */
export type SavedAppState = Pick<AppState, "viewBackgroundColor" | "scrollX" | "scrollY" | "zoom">;

/** `returnTo` = stránka pro skládání velkého bloku; po „Přidat blok“ se vrátí na tuto stránku.
 *  `projectId` = projekt, do kterého stránka (sešit) patří. */
export type PageMeta = { id: string; name: string; projectId: string; returnTo?: string };
export type PagesIndex = { pages: PageMeta[]; activeId: string };

export type SceneData = {
  elements: readonly ExcalidrawElement[];
  appState: SavedAppState;
  files: BinaryFiles;
};

export type Project = { id: string; name: string };

export type Template = SceneData & { id: string; name: string };

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null;

export const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

export function emptyScene(): SceneData {
  return { elements: [], appState: pickAppState(restoreAppState(null, null)), files: {} };
}

export function pickAppState(appState: SavedAppState): SavedAppState {
  return {
    viewBackgroundColor: appState.viewBackgroundColor,
    scrollX: appState.scrollX,
    scrollY: appState.scrollY,
    zoom: appState.zoom,
  };
}

/** Jen obrázky, které nějaký nesmazaný prvek používá. */
function usedFiles(elements: readonly ExcalidrawElement[], files: BinaryFiles): BinaryFiles {
  const result: BinaryFiles = {};
  for (const el of elements) {
    if (!el.isDeleted && el.type === "image" && el.fileId && files[el.fileId]) {
      result[el.fileId] = files[el.fileId];
    }
  }
  return result;
}

/** Z libovolných (i poškozených) dat udělá platnou scénu. */
function sanitizeScene(raw: unknown, rawFiles?: unknown): SceneData {
  if (!isObject(raw)) return emptyScene();

  const elements = Array.isArray(raw.elements)
    ? restoreElements(raw.elements as ExcalidrawElement[], null, { repairBindings: true })
    : [];

  const saved = isObject(raw.appState) ? raw.appState : {};
  const appState = pickAppState(
    restoreAppState(
      {
        viewBackgroundColor: saved.viewBackgroundColor,
        scrollX: saved.scrollX,
        scrollY: saved.scrollY,
        zoom: saved.zoom,
      } as Partial<AppState>,
      null,
    ),
  );

  const files: BinaryFiles = {};
  const source = rawFiles ?? raw.files;
  if (isObject(source)) {
    for (const f of Object.values(source)) {
      if (isObject(f) && typeof f.id === "string" && typeof f.dataURL === "string") {
        files[f.id] = f as BinaryFileData;
      }
    }
  }

  return { elements, appState, files };
}

function sanitizeIndex(raw: unknown): PagesIndex | null {
  if (!isObject(raw) || !Array.isArray(raw.pages)) return null;
  const pages = raw.pages
    .filter((p) => isObject(p) && typeof p.id === "string" && typeof p.name === "string")
    .map((p): PageMeta => {
      // Staré pole `type` (druh stránky) se ignoruje.
      // Stará data bez `projectId` dostanou projekt v loadWorkspace.
      const projectId = typeof p.projectId === "string" ? p.projectId : "";
      const meta: PageMeta = { id: p.id as string, name: p.name as string, projectId };
      if (typeof p.returnTo === "string") meta.returnTo = p.returnTo;
      return meta;
    });
  // Prázdný seznam je v pořádku (všechny sešity smazané); nové stránky už se nezakládají.
  const activeId =
    typeof raw.activeId === "string" && pages.some((p) => p.id === raw.activeId)
      ? raw.activeId
      : (pages[0]?.id ?? "");
  return { pages, activeId };
}

/** Načte seznam stránek. Když žádný není, založí první stránku (případně ze staré kresby). */
export async function loadIndex(): Promise<PagesIndex> {
  try {
    const index = sanitizeIndex(await get(PAGES_KEY));
    if (index) return index;
  } catch (err) {
    console.error("Skica: seznam stránek nejde načíst.", err);
  }

  const first: PageMeta = { id: newId(), name: "Stránka 1", projectId: "" };
  let scene = emptyScene();
  try {
    const [legacy, legacyFiles] = await Promise.all([get(LEGACY_SCENE_KEY), get(LEGACY_FILES_KEY)]);
    scene = sanitizeScene(legacy, legacyFiles);
  } catch {
    // stará data nejdou načíst – začne se prázdnou stránkou
  }
  const index: PagesIndex = { pages: [first], activeId: first.id };
  await Promise.all([saveIndex(index), writePage(first.id, scene)]).catch(() => {});
  return index;
}

function sanitizeProjects(raw: unknown): Project[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((p) => isObject(p) && typeof p.id === "string" && typeof p.name === "string")
    .map((p) => ({ id: p.id as string, name: p.name as string }));
}

/**
 * Načte projekty a seznam stránek (sešitů).
 * Stránky bez platného projektu (stará data) se přiřadí do prvního projektu, nebo do nového „Projekt 1“.
 */
export async function loadWorkspace(): Promise<{ projects: Project[]; index: PagesIndex }> {
  const index = await loadIndex();
  let projects: Project[] = [];
  try {
    projects = sanitizeProjects(await get(PROJECTS_KEY));
  } catch (err) {
    console.error("Skica: seznam projektů nejde načíst.", err);
  }

  const known = new Set(projects.map((p) => p.id));
  if (index.pages.some((p) => !known.has(p.projectId))) {
    if (projects.length === 0) projects = [{ id: newId(), name: "Projekt 1" }];
    const target = projects[0].id;
    const pages = index.pages.map((p) => (known.has(p.projectId) ? p : { ...p, projectId: target }));
    const fixed: PagesIndex = { ...index, pages };
    await Promise.all([saveProjects(projects), saveIndex(fixed)]);
    return { projects, index: fixed };
  }
  return { projects, index };
}

export async function saveProjects(projects: Project[]) {
  try {
    await set(PROJECTS_KEY, projects);
  } catch (err) {
    console.error("Skica: uložení projektů selhalo.", err);
  }
}

export async function saveIndex(index: PagesIndex) {
  try {
    await set(PAGES_KEY, index);
  } catch (err) {
    console.error("Skica: uložení seznamu stránek selhalo.", err);
  }
}

export async function loadPage(id: string): Promise<SceneData> {
  try {
    return sanitizeScene(await get(pageKey(id)));
  } catch (err) {
    console.error("Skica: stránku nejde načíst, začínám s prázdnou.", err);
    return emptyScene();
  }
}

/** Uloží scénu stránky (jen potřebné obrázky a jen vybranou část appState). */
export async function writePage(id: string, scene: SceneData) {
  const data: SceneData = {
    elements: scene.elements,
    appState: pickAppState(scene.appState),
    files: usedFiles(scene.elements, scene.files),
  };
  try {
    await set(pageKey(id), data);
  } catch (err) {
    console.error("Skica: uložení stránky selhalo.", err);
  }
}

export async function deletePage(id: string) {
  try {
    await remove(pageKey(id));
  } catch (err) {
    console.error("Skica: smazání stránky selhalo.", err);
  }
}

export async function loadTemplates(): Promise<Template[]> {
  try {
    const raw = await get(TEMPLATES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((t) => isObject(t) && typeof t.id === "string" && typeof t.name === "string")
      .map((t) => ({ ...sanitizeScene(t), id: t.id as string, name: t.name as string }));
  } catch (err) {
    console.error("Skica: šablony nejdou načíst.", err);
    return [];
  }
}

export async function saveTemplates(templates: Template[]) {
  try {
    await set(
      TEMPLATES_KEY,
      templates.map((t) => ({
        id: t.id,
        name: t.name,
        elements: t.elements,
        appState: pickAppState(t.appState),
        files: usedFiles(t.elements, t.files),
      })),
    );
  } catch (err) {
    console.error("Skica: uložení šablon selhalo.", err);
  }
}

/** Vrátí uloženou knihovnu, nebo null, když ještě žádná uložená není. */
export async function loadLibrary(): Promise<LibraryItems | null> {
  try {
    const raw = await get(LIBRARY_KEY);
    return Array.isArray(raw) ? (raw as LibraryItems) : null;
  } catch (err) {
    console.error("Skica: knihovnu nejde načíst.", err);
    return null;
  }
}

export async function saveLibrary(items: LibraryItems) {
  try {
    await set(LIBRARY_KEY, items);
  } catch (err) {
    console.error("Skica: uložení knihovny selhalo.", err);
  }
}

/** Ukládání se zpožděním. `flush` uloží čekající změny hned (např. před přepnutím stránky). */
export function createSaver(delay: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: { pageId: string; scene: SceneData } | null = null;

  const flush = async () => {
    clearTimeout(timer);
    if (!pending) return;
    const { pageId, scene } = pending;
    pending = null;
    await writePage(pageId, scene);
  };

  const schedule = (pageId: string, scene: SceneData) => {
    // Změna jiné stránky než té čekající → tu čekající ulož hned.
    if (pending && pending.pageId !== pageId) void flush();
    pending = { pageId, scene };
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), delay);
  };

  return { schedule, flush };
}

const RADIUS_KEY = "skica-radius";
export const DEFAULT_RADIUS = 16;

/** Výchozí zaoblení rohů nových obdélníků (v px, 0 = ostré). */
export async function loadRadius(): Promise<number> {
  try {
    const raw = await get(RADIUS_KEY);
    return typeof raw === "number" && raw >= 0 && raw <= 200 ? raw : DEFAULT_RADIUS;
  } catch {
    return DEFAULT_RADIUS;
  }
}

export async function saveRadius(radius: number) {
  try {
    await set(RADIUS_KEY, radius);
  } catch (err) {
    console.error("Skica: uložení zaoblení selhalo.", err);
  }
}

const PINNED_KEY = "skica-pinned-tools";

/** Nástroje připnuté do hlavní lišty (z nabídky Tvary). */
export async function loadPinned(): Promise<string[]> {
  try {
    const raw = await get(PINNED_KEY);
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export async function savePinned(tools: string[]) {
  try {
    await set(PINNED_KEY, tools);
  } catch (err) {
    console.error("Skica: uložení připnutých nástrojů selhalo.", err);
  }
}

const CUSTOM_COLOR_KEY = "skica-custom-color";
export const DEFAULT_CUSTOM_COLOR = "#eb5e41";

/** Poslední vlastní barva z výběru barvy. */
export async function loadCustomColor(): Promise<string> {
  try {
    const raw = await get(CUSTOM_COLOR_KEY);
    return typeof raw === "string" && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(raw) ? raw : DEFAULT_CUSTOM_COLOR;
  } catch {
    return DEFAULT_CUSTOM_COLOR;
  }
}

export async function saveCustomColor(color: string) {
  try {
    await set(CUSTOM_COLOR_KEY, color);
  } catch (err) {
    console.error("Skica: uložení vlastní barvy selhalo.", err);
  }
}

const BLOCKS_KEY = "skica-blocks";
const BIG_BLOCKS_KEY = "skica-big-blocks";

/** Uložený blok: prvky (i obrázky), které jde znovu vložit. */
export type Block = { id: string; name: string; elements: readonly ExcalidrawElement[]; files: BinaryFiles };

async function readBlocks(key: string): Promise<Block[]> {
  try {
    const raw = await get(key);
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((b) => isObject(b) && typeof b.id === "string" && typeof b.name === "string")
      .map((b) => {
        const { elements, files } = sanitizeScene(b);
        return { id: b.id as string, name: b.name as string, elements, files };
      });
  } catch (err) {
    console.error("Skica: bloky nejdou načíst.", err);
    return [];
  }
}

async function writeBlocks(key: string, blocks: Block[]) {
  try {
    await set(
      key,
      blocks.map((b) => ({ id: b.id, name: b.name, elements: b.elements, files: usedFiles(b.elements, b.files) })),
    );
  } catch (err) {
    console.error("Skica: uložení bloků selhalo.", err);
  }
}

export const loadBlocks = () => readBlocks(BLOCKS_KEY);
export const saveBlocks = (blocks: Block[]) => writeBlocks(BLOCKS_KEY, blocks);

/** Velké bloky (systemmaker), které si uživatel poskládal sám. */
export const loadBigBlocks = () => readBlocks(BIG_BLOCKS_KEY);
export const saveBigBlocks = (blocks: Block[]) => writeBlocks(BIG_BLOCKS_KEY, blocks);
