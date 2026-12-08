import { useEffect, useRef, useState, type CSSProperties } from "react";
import { PALETTE } from "./palette";
import { ColorPicker } from "./ColorPicker";
import { DEFAULT_CUSTOM_COLOR, loadCustomColor, saveCustomColor } from "./storage";

type Props = {
  value: string;
  dark: boolean;
  onChange: (color: string) => void;
};

/** Plovoucí panel s barvami pro kreslení (dole uprostřed) + výběr libovolné barvy. */
export function ColorBar({ value, dark, onChange }: Props) {
  const [custom, setCustom] = useState(DEFAULT_CUSTOM_COLOR);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const inPalette = PALETTE.some((p) => p.color === value.toLowerCase());

  useEffect(() => {
    void loadCustomColor().then(setCustom);
  }, []);

  // Zavřít výběr klikem mimo nebo Escapem.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pickCustom = (color: string) => {
    setCustom(color);
    void saveCustomColor(color);
    onChange(color);
  };

  return (
    <div ref={rootRef} className={`skica-colors${dark ? " is-dark" : ""}`} role="radiogroup" aria-label="Barva">
      {PALETTE.map(({ color, name }) => {
        const active = value.toLowerCase() === color;
        return (
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={active}
            title={name}
            aria-label={name}
            className={`skica-colors__swatch${active ? " is-active" : ""}`}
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
      {open && (
        <div className="skica-colors__popover">
          <ColorPicker value={inPalette ? custom : value} onChange={pickCustom} />
        </div>
      )}
    </div>
  );
}
