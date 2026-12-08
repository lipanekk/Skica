import { useEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { PALETTE } from "./palette";
import { ColorPicker } from "./ColorPicker";
import { DEFAULT_CUSTOM_COLOR, loadCustomColor, saveCustomColor } from "./storage";
import { usePanelSlot } from "./usePanelSlot";

export type ColorKind = "stroke" | "background";

type Props = {
  kind: ColorKind;
  value: string;
  onChange: (color: string) => void;
};

// Výběr barev Excalidraw v panelu: u pozadí je mezi rychlými barvami „průhledná“, u obrysu ne.
const TRANSPARENT_PICK = '[data-testid="color-top-pick-transparent"]';
const pickers = () => [...document.querySelectorAll(".excalidraw .panelColumn .color-picker-container")];
const findStroke = () => pickers().find((el) => !el.querySelector(TRANSPARENT_PICK)) ?? null;
const findBackground = () => pickers().find((el) => el.querySelector(TRANSPARENT_PICK)) ?? null;

/** Barvy v panelu vlastností (obrys / pozadí): paleta + duhové kolečko s výběrem libovolné barvy. */
export function ColorBar({ kind, value, onChange }: Props) {
  const host = usePanelSlot(`skica-colors-slot skica-colors-slot--${kind}`, kind === "stroke" ? findStroke : findBackground);
  const [custom, setCustom] = useState(DEFAULT_CUSTOM_COLOR);
  const [open, setOpen] = useState(false);
  const current = value.toLowerCase();
  const swatches = kind === "background" ? [{ color: "transparent", name: "Průhledné" }, ...PALETTE] : PALETTE;
  const inPalette = swatches.some((p) => p.color === current);

  useEffect(() => {
    void loadCustomColor().then(setCustom);
  }, []);

  const pickCustom = (color: string) => {
    setCustom(color);
    void saveCustomColor(color);
    onChange(color);
  };

  return createPortal(
    <div className="skica-colors">
      <div className="skica-colors__row" role="radiogroup" aria-label={kind === "stroke" ? "Barva obrysu" : "Barva pozadí"}>
        {swatches.map(({ color, name }) => {
          const active = current === color;
          return (
            <button
              key={color}
              type="button"
              role="radio"
              aria-checked={active}
              title={name}
              aria-label={name}
              className={`skica-colors__swatch${active ? " is-active" : ""}${color === "transparent" ? " is-transparent" : ""}`}
              style={{ "--swatch": color } as CSSProperties}
              onClick={() => onChange(color)}
            />
          );
        })}
        <button
          type="button"
          role="radio"
          aria-checked={!inPalette}
          aria-expanded={open}
          title="Vlastní barva"
          aria-label="Vlastní barva"
          className={`skica-colors__swatch skica-colors__custom${!inPalette ? " is-active" : ""}`}
          style={{ "--swatch": inPalette ? custom : value } as CSSProperties}
          onClick={() => {
            if (!open && inPalette) onChange(custom);
            setOpen((o) => !o);
          }}
        />
      </div>
      {open && <ColorPicker value={inPalette ? custom : value} onChange={pickCustom} />}
    </div>,
    host,
  );
}
