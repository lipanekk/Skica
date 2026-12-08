import { convertToExcalidrawElements, FONT_FAMILY } from "@excalidraw/excalidraw";
import type { LibraryItem } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";

export type BotStyle = {
  id: string;
  name: string;
  stroke: string;
  background: string;
  accent: string;
};

export const BOTS: BotStyle[] = [
  { id: "claude", name: "Claude", stroke: "#c15f3c", background: "#fbeee8", accent: "#d97757" },
  { id: "grok", name: "Grok", stroke: "#1e1e1e", background: "#f1f3f5", accent: "#1e1e1e" },
  { id: "bot", name: "Bot", stroke: "#4263eb", background: "#edf2ff", accent: "#5c7cfa" },
  { id: "gemini", name: "Gemini", stroke: "#1a73e8", background: "#e8f0fe", accent: "#4285f4" },
  { id: "notebooklm", name: "NotebookLM", stroke: "#3c4043", background: "#f1f3f4", accent: "#5f6368" },
  { id: "obsidian", name: "Obsidian", stroke: "#6d28d9", background: "#f3e8ff", accent: "#8b5cf6" },
];

const flat = { roughness: 0, strokeWidth: 1, fillStyle: "solid" } as const;

/** Prvky kartičky bota: obdélník, ikona robota, název a volitelně připsaný text pod ním. Vše je seskupené. */
export function botCardElements(bot: BotStyle, note = ""): ExcalidrawElement[] {
  const lines = note.trim() ? note.trim().split("\n").length : 0;
  const height = lines > 0 ? Math.max(64, 44 + lines * 18 + 8) : 64;
  // Delší připsaný text rozšíří kartičku (přibližně 7,5 px na znak při 14 px).
  const longest = lines > 0 ? Math.max(...note.trim().split("\n").map((l) => l.length)) : 0;
  const width = Math.max(200, Math.ceil(62 + longest * 7.5 + 16));
  const skeleton: ExcalidrawElementSkeleton[] = [
    // karta
    {
      type: "rectangle",
      x: 0,
      y: 0,
      width,
      height,
      strokeColor: bot.stroke,
      backgroundColor: bot.background,
      roundness: { type: 3 },
      ...flat,
    },
    // anténa
    { type: "line", x: 32, y: 14, points: [[0, 0], [0, 7]], strokeColor: bot.accent, ...flat },
    { type: "ellipse", x: 29, y: 10, width: 6, height: 6, strokeColor: bot.accent, backgroundColor: bot.accent, ...flat },
    // hlava
    {
      type: "rectangle",
      x: 16,
      y: 21,
      width: 32,
      height: 26,
      strokeColor: bot.accent,
      backgroundColor: bot.accent,
      roundness: { type: 3 },
      ...flat,
    },
    // oči
    { type: "ellipse", x: 23, y: 29, width: 6, height: 6, strokeColor: "#ffffff", backgroundColor: "#ffffff", ...flat },
    { type: "ellipse", x: 35, y: 29, width: 6, height: 6, strokeColor: "#ffffff", backgroundColor: "#ffffff", ...flat },
    // název
    {
      type: "text",
      x: 62,
      y: lines > 0 ? 10 : 20,
      text: bot.name,
      fontSize: 20,
      fontFamily: FONT_FAMILY.Nunito,
      strokeColor: "#1e1e1e",
      roughness: 0,
    },
  ];
  if (lines > 0) {
    skeleton.push({
      type: "text",
      x: 62,
      y: 40,
      text: note.trim(),
      fontSize: 14,
      fontFamily: FONT_FAMILY.Nunito,
      strokeColor: "#495057",
      roughness: 0,
    });
  }

  const groupId = `skica-bot-group-${bot.id}`;
  return convertToExcalidrawElements(skeleton).map((el) => ({
    ...el,
    groupIds: [groupId],
  }));
}

/** Kartička bota jako položka knihovny. */
function botCard(bot: BotStyle): LibraryItem {
  const elements = botCardElements(bot);
  return {
    id: `skica-bot-${bot.id}`,
    status: "unpublished",
    created: Date.now(),
    name: bot.name,
    elements,
  };
}

/** Výchozí položky knihovny (kartičky botů). */
export function defaultLibraryItems(): LibraryItem[] {
  return BOTS.map(botCard);
}
