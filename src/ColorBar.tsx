import type { CSSProperties } from "react";
import { PALETTE } from "./palette";

type Props = {
  value: string;
  dark: boolean;
  onChange: (color: string) => void;
};

/** Plovoucí panel s barvami pro kreslení (dole uprostřed). */
export function ColorBar({ value, dark, onChange }: Props) {
  return (
    <div className={`skica-colors${dark ? " is-dark" : ""}`} role="radiogroup" aria-label="Barva">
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
    </div>
  );
}
