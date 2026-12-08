import { convertToExcalidrawElements, FONT_FAMILY, ROUNDNESS } from "@excalidraw/excalidraw";
import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { Block } from "./storage";

const flat = { roughness: 0, strokeWidth: 1, fillStyle: "solid" } as const;
const rounded = (value: number) => ({ type: ROUNDNESS.ADAPTIVE_RADIUS, value });

/** Všechny prvky do jedné skupiny (přidá se jako nejvnější skupina). */
const grouped = (elements: ExcalidrawElement[], groupId: string): ExcalidrawElement[] =>
  elements.map((el) => ({ ...el, groupIds: [...el.groupIds, groupId] }));

// ---------- Appmaker: rámy zařízení ----------

/** Rozměry v CSS px (na výšku = užší strana je šířka). */
export type Device = { id: string; name: string; w: number; h: number };

export const DEVICES: Device[] = [
  { id: "iphone-se", name: "iPhone SE", w: 375, h: 667 },
  { id: "iphone-15", name: "iPhone 15", w: 393, h: 852 },
  { id: "iphone-15-pro-max", name: "iPhone 15 Pro Max", w: 430, h: 932 },
  { id: "android", name: "Android (Pixel 8)", w: 412, h: 915 },
  { id: "ipad", name: "iPad", w: 820, h: 1180 },
  { id: "ipad-pro", name: "iPad Pro 12,9″", w: 1024, h: 1366 },
  { id: "notebook", name: "Notebook", w: 900, h: 1440 },
  { id: "desktop", name: "Počítač (Full HD)", w: 1080, h: 1920 },
];

export type Orientation = "portrait" | "landscape";

export function deviceSize(device: Device, orientation: Orientation) {
  const short = Math.min(device.w, device.h);
  const long = Math.max(device.w, device.h);
  return orientation === "portrait" ? { width: short, height: long } : { width: long, height: short };
}

/** Rám (frame) s přesnými rozměry zařízení. */
export function deviceFrame(device: Device, orientation: Orientation): ExcalidrawElement[] {
  const { width, height } = deviceSize(device, orientation);
  const label = orientation === "portrait" ? "na výšku" : "na šířku";
  return convertToExcalidrawElements([
    {
      type: "frame",
      children: [],
      x: 0,
      y: 0,
      width,
      height,
      name: `${device.name} – ${label} (${width} × ${height})`,
    },
  ]);
}

// ---------- Appmaker: tlačítka ----------

export type ButtonKind = {
  id: string;
  name: string;
  width: number;
  height: number;
  radius: number;
  fill: string;
  stroke: string;
  text: string;
  label: string;
  ellipse?: boolean;
};

export const BUTTON_KINDS: ButtonKind[] = [
  { id: "primary", name: "Hlavní", width: 160, height: 48, radius: 12, fill: "#7b4ce9", stroke: "#7b4ce9", text: "#ffffff", label: "Tlačítko" },
  { id: "secondary", name: "Vedlejší", width: 160, height: 48, radius: 12, fill: "#ffffff", stroke: "#7b4ce9", text: "#7b4ce9", label: "Tlačítko" },
  { id: "pill", name: "Pilulka", width: 160, height: 48, radius: 24, fill: "#7b4ce9", stroke: "#7b4ce9", text: "#ffffff", label: "Tlačítko" },
  { id: "text", name: "Textové", width: 120, height: 40, radius: 8, fill: "transparent", stroke: "transparent", text: "#7b4ce9", label: "Tlačítko" },
  { id: "danger", name: "Smazat", width: 160, height: 48, radius: 12, fill: "#e03131", stroke: "#e03131", text: "#ffffff", label: "Smazat" },
  { id: "icon", name: "Ikona", width: 48, height: 48, radius: 0, fill: "#7b4ce9", stroke: "#7b4ce9", text: "#ffffff", label: "+", ellipse: true },
];

/** Tlačítko (tvar s textem uvnitř), volitelně se stínem pod ním. Vše je seskupené. */
export function buttonElements(kind: ButtonKind, shadow: boolean): ExcalidrawElement[] {
  const type = kind.ellipse ? "ellipse" : "rectangle";
  const roundness = kind.ellipse ? null : rounded(kind.radius);
  const skeleton: ExcalidrawElementSkeleton[] = [];
  if (shadow) {
    skeleton.push({
      type,
      x: 0,
      y: 4,
      width: kind.width,
      height: kind.height,
      strokeColor: "transparent",
      backgroundColor: "#00000029",
      roundness,
      ...flat,
    });
  }
  skeleton.push({
    type,
    x: 0,
    y: 0,
    width: kind.width,
    height: kind.height,
    strokeColor: kind.stroke,
    backgroundColor: kind.fill,
    roundness,
    ...flat,
    label: {
      text: kind.label,
      fontSize: kind.ellipse ? 24 : 16,
      fontFamily: FONT_FAMILY.Nunito,
      strokeColor: kind.text,
    },
  });
  return grouped(convertToExcalidrawElements(skeleton), `skica-button-${kind.id}`);
}

// ---------- Systemmaker: hotové velké bloky ----------

const box = (id: string, x: number, y: number, width: number, text: string, stroke: string, fill: string) =>
  ({
    type: "rectangle",
    id,
    x,
    y,
    width,
    height: 64,
    strokeColor: stroke,
    backgroundColor: fill,
    roundness: rounded(16),
    ...flat,
    label: { text, fontSize: 18, fontFamily: FONT_FAMILY.Nunito, strokeColor: "#1e1e1e" },
  }) satisfies ExcalidrawElementSkeleton;

const arrow = (from: string, to: string, x: number, y: number, dx: number, dy: number) =>
  ({
    type: "arrow",
    x,
    y,
    width: dx,
    height: dy,
    points: [
      [0, 0],
      [dx, dy],
    ],
    start: { id: from },
    end: { id: to },
    strokeColor: "#1e1e1e",
    ...flat,
  }) satisfies ExcalidrawElementSkeleton;

/** Hotové velké bloky: flowchart zleva doprava. */
export function builtinBigBlocks(): Block[] {
  const claudeCode = convertToExcalidrawElements(
    [
      box("in", 0, 60, 140, "Vstup", "#868e96", "#f1f3f5"),
      box("cc", 220, 60, 240, "Claude Code (terminál)", "#c15f3c", "#fbeee8"),
      box("blender", 540, 0, 180, "Blender", "#e8590c", "#fff4e6"),
      box("roblox", 540, 120, 180, "Roblox Studio", "#1c7ed6", "#e7f5ff"),
      arrow("in", "cc", 140, 92, 80, 0),
      arrow("cc", "blender", 460, 92, 80, -60),
      arrow("cc", "roblox", 460, 92, 80, 60),
    ],
  );
  return [
    {
      id: "skica-big-claude-code",
      name: "Claude Code → Blender + Roblox Studio",
      elements: grouped(claudeCode, "skica-big-claude-code"),
      files: {},
    },
  ];
}
