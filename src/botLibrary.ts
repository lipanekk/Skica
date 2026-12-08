import { convertToExcalidrawElements, FONT_FAMILY } from "@excalidraw/excalidraw";
import type { LibraryItem } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";

type BotStyle = {
  id: string;
  name: string;
  stroke: string;
  background: string;
  accent: string;
};

const BOTS: BotStyle[] = [
  { id: "claude", name: "Claude", stroke: "#c15f3c", background: "#fbeee8", accent: "#d97757" },
  { id: "grok", name: "Grok", stroke: "#1e1e1e", background: "#f1f3f5", accent: "#1e1e1e" },
  { id: "bot", name: "Bot", stroke: "#4263eb", background: "#edf2ff", accent: "#5c7cfa" },
];

const flat = { roughness: 0, strokeWidth: 1, fillStyle: "solid" } as const;

/** Kartička bota: obdélník, ikona robota a název. Vše je seskupené. */
function botCard(bot: BotStyle): LibraryItem {
  const skeleton: ExcalidrawElementSkeleton[] = [
    // karta
    {
      type: "rectangle",
      x: 0,
      y: 0,
      width: 200,
      height: 64,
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
      y: 20,
      text: bot.name,
      fontSize: 20,
      fontFamily: FONT_FAMILY.Nunito,
      strokeColor: "#1e1e1e",
      roughness: 0,
    },
  ];

  const groupId = `skica-bot-group-${bot.id}`;
  const elements = convertToExcalidrawElements(skeleton).map((el) => ({
    ...el,
    groupIds: [groupId],
  }));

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
