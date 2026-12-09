import { convertToExcalidrawElements, FONT_FAMILY } from "@excalidraw/excalidraw";
import type { BinaryFiles } from "@excalidraw/excalidraw/types";
import type { DataURL } from "@excalidraw/excalidraw/types";
import type { FileId } from "@excalidraw/excalidraw/element/types";
import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import type { Block } from "./storage";
import claudeSvg from "./logos/claude.svg?raw";
import grokSvg from "./logos/grok.svg?raw";
import geminiSvg from "./logos/gemini.svg?raw";
import githubSvg from "./logos/github.svg?raw";
import obsidianSvg from "./logos/obsidian.svg?raw";
import notebooklmSvg from "./logos/notebooklm.svg?raw";
import blenderPng from "./logos/blender.png?inline";
import robloxPng from "./logos/roblox.png?inline";

/** store = úložiště dat (kosodélník), tool = nástroj / AI (obdélník). */
export type ServiceKind = "store" | "tool";

export type Service = {
  id: string;
  name: string;
  kind: ServiceKind;
  stroke: string;
  background: string;
  logo: string;
};

export const SERVICES: Service[] = [
  { id: "claude", name: "Claude", kind: "tool", stroke: "#c15f3c", background: "#fbeee8", logo: claudeSvg },
  { id: "grok", name: "Grok", kind: "tool", stroke: "#1e1e1e", background: "#f1f3f5", logo: grokSvg },
  { id: "gemini", name: "Gemini", kind: "tool", stroke: "#1a73e8", background: "#e8f0fe", logo: geminiSvg },
  { id: "blender", name: "Blender", kind: "tool", stroke: "#ea7600", background: "#fdf0e1", logo: blenderPng },
  { id: "roblox", name: "Roblox Studio", kind: "tool", stroke: "#1e1e1e", background: "#f1f3f5", logo: robloxPng },
  { id: "github", name: "GitHub", kind: "store", stroke: "#1e1e1e", background: "#f1f3f5", logo: githubSvg },
  { id: "obsidian", name: "Obsidian", kind: "store", stroke: "#6d28d9", background: "#f3e8ff", logo: obsidianSvg },
  { id: "notebooklm", name: "NotebookLM", kind: "store", stroke: "#1a73e8", background: "#e8f0fe", logo: notebooklmSvg },
];

const flat = { roughness: 0, strokeWidth: 1, fillStyle: "solid" } as const;

const fileOf = (id: string, logo: string): BinaryFiles[string] =>
  logo.startsWith("data:image/png")
    ? { id: id as FileId, mimeType: "image/png", dataURL: logo as DataURL, created: 1 }
    : {
        id: id as FileId,
        mimeType: "image/svg+xml",
        dataURL: `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(logo)))}` as DataURL,
        created: 1,
      };

/** Karta služby: obdélník (nástroj) nebo kosodélník (úložiště) se skutečným logem, názvem a volitelným textem. */
export function serviceBlock(service: Service, note = ""): Block {
  const noteLines = note.trim() ? note.trim().split("\n") : [];
  const height = noteLines.length > 0 ? Math.max(64, 44 + noteLines.length * 18 + 8) : 64;
  const longest = noteLines.length > 0 ? Math.max(...noteLines.map((l) => l.length)) : 0;
  const skew = service.kind === "store" ? 20 : 0;
  const logoX = 14 + skew;
  const textX = logoX + 50;
  const width = Math.max(200, Math.ceil(textX + Math.max(longest * 7.5, service.name.length * 11) + 16 + skew));
  const fileId = `skica-logo-${service.id}`;

  const shape: ExcalidrawElementSkeleton =
    service.kind === "store"
      ? {
          type: "line",
          x: 0,
          y: 0,
          width,
          height,
          points: [
            [skew, 0],
            [width, 0],
            [width - skew, height],
            [0, height],
            [skew, 0],
          ],
          strokeColor: service.stroke,
          backgroundColor: service.background,
          ...flat,
        }
      : {
          type: "rectangle",
          x: 0,
          y: 0,
          width,
          height,
          strokeColor: service.stroke,
          backgroundColor: service.background,
          roundness: { type: 3 },
          ...flat,
        };

  const skeleton: ExcalidrawElementSkeleton[] = [
    shape,
    { type: "image", fileId: fileId as FileId, x: logoX, y: (height - 40) / 2, width: 40, height: 40 },
    {
      type: "text",
      x: textX,
      y: noteLines.length > 0 ? 10 : 20,
      text: service.name,
      fontSize: 20,
      fontFamily: FONT_FAMILY.Nunito,
      strokeColor: "#1e1e1e",
      roughness: 0,
    },
  ];
  if (noteLines.length > 0) {
    skeleton.push({
      type: "text",
      x: textX,
      y: 40,
      text: note.trim(),
      fontSize: 14,
      fontFamily: FONT_FAMILY.Nunito,
      strokeColor: "#495057",
      roughness: 0,
    });
  }
  const groupId = `skica-service-${service.id}`;
  const elements = convertToExcalidrawElements(skeleton).map((el) => ({ ...el, groupIds: [groupId] }));
  return { id: service.id, name: service.name, elements, files: { [fileId]: fileOf(fileId, service.logo) } };
}

/** Šipka „propojení přes MCP server“: obyčejná šipka (jde napojit na tvary, mění se jí šipky/styl) se štítkem MCP. */
export function mcpBlock(): Block {
  const skeleton: ExcalidrawElementSkeleton[] = [
    {
      type: "arrow",
      x: 0,
      y: 0,
      width: 160,
      height: 0,
      points: [
        [0, 0],
        [160, 0],
      ],
      strokeColor: "#1e1e1e",
      roughness: 0,
      strokeWidth: 2,
      label: { text: "MCP", fontSize: 20, fontFamily: FONT_FAMILY.Nunito, strokeColor: "#1e1e1e" },
    },
  ];
  return { id: "mcp", name: "MCP spojení", elements: convertToExcalidrawElements(skeleton), files: {} };
}
