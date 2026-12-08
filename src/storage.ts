import { get, set } from "idb-keyval";
import { restoreAppState, restoreElements } from "@excalidraw/excalidraw";
import type {
  AppState,
  BinaryFileData,
  BinaryFiles,
  ExcalidrawInitialDataState,
} from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";

const SCENE_KEY = "skica-scene";
const FILES_KEY = "skica-files";

/** Ukládá se jen tahle část appState. */
type SavedAppState = Pick<AppState, "viewBackgroundColor" | "scrollX" | "scrollY" | "zoom">;

type SavedScene = {
  elements: readonly ExcalidrawElement[];
  appState: SavedAppState;
};

/** Dokud se nenačtou uložená data, nic se neukládá (aby prázdné plátno nepřepsalo kresbu). */
let loaded = false;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null;

/** Načte uloženou kresbu. Při jakékoliv chybě vrátí null = prázdné plátno. */
export async function loadScene(): Promise<ExcalidrawInitialDataState | null> {
  try {
    const [scene, files] = await Promise.all([get<unknown>(SCENE_KEY), get<unknown>(FILES_KEY)]);
    if (!isObject(scene)) return null;

    const elements = Array.isArray(scene.elements)
      ? restoreElements(scene.elements as ExcalidrawElement[], null, { repairBindings: true })
      : [];

    const saved = isObject(scene.appState) ? scene.appState : {};
    const restored = restoreAppState(
      {
        viewBackgroundColor: saved.viewBackgroundColor,
        scrollX: saved.scrollX,
        scrollY: saved.scrollY,
        zoom: saved.zoom,
      } as Partial<AppState>,
      null,
    );
    const appState: SavedAppState = {
      viewBackgroundColor: restored.viewBackgroundColor,
      scrollX: restored.scrollX,
      scrollY: restored.scrollY,
      zoom: restored.zoom,
    };

    const validFiles: BinaryFiles = {};
    if (isObject(files)) {
      for (const f of Object.values(files)) {
        if (isObject(f) && typeof f.id === "string" && typeof f.dataURL === "string") {
          validFiles[f.id] = f as BinaryFileData;
        }
      }
    }

    return { elements, appState, files: validFiles };
  } catch (err) {
    console.error("Skica: uložená data nejdou načíst, začínám s prázdným plátnem.", err);
    return null;
  } finally {
    loaded = true;
  }
}

async function saveScene(
  elements: readonly ExcalidrawElement[],
  appState: AppState,
  files: BinaryFiles,
) {
  const scene: SavedScene = {
    elements,
    appState: {
      viewBackgroundColor: appState.viewBackgroundColor,
      scrollX: appState.scrollX,
      scrollY: appState.scrollY,
      zoom: appState.zoom,
    },
  };

  // Ukládají se jen obrázky, které nějaký nesmazaný prvek používá.
  const usedFileIds = new Set(
    elements.flatMap((el) => (!el.isDeleted && el.type === "image" && el.fileId ? [el.fileId] : [])),
  );
  const usedFiles: BinaryFiles = {};
  for (const id of usedFileIds) {
    if (files[id]) usedFiles[id] = files[id];
  }

  try {
    await Promise.all([set(SCENE_KEY, scene), set(FILES_KEY, usedFiles)]);
  } catch (err) {
    console.error("Skica: uložení selhalo.", err);
  }
}

/** Vrátí onChange handler, který ukládá se zpožděním `delay` ms. */
export function createSaver(delay: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return (elements: readonly ExcalidrawElement[], appState: AppState, files: BinaryFiles) => {
    if (!loaded) return;
    clearTimeout(timer);
    timer = setTimeout(() => void saveScene(elements, appState, files), delay);
  };
}
