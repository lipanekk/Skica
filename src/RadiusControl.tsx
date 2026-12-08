import { createPortal } from "react-dom";
import { usePanelSlot } from "./usePanelSlot";

type Props = {
  value: number;
  visible: boolean;
  onChange: (value: number) => void;
};

export const RADIUS_MAX = 64;

const findEdges = () => document.querySelector('.excalidraw .panelColumn input[name="edges"]')?.closest("fieldset") ?? null;

/** Posuvník zaoblení rohů v panelu vlastností (místo sekce „Hrany“, když jde o obdélník). */
export function RadiusControl({ value, visible, onChange }: Props) {
  const host = usePanelSlot("skica-radius-slot", findEdges);
  if (!visible) return null;
  return createPortal(
    <fieldset className="skica-radius">
      <legend>Zaoblení</legend>
      <div className="skica-radius__row">
        <input
          type="range"
          min={0}
          max={RADIUS_MAX}
          step={2}
          value={Math.min(value, RADIUS_MAX)}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label="Zaoblení rohů"
        />
        <span className="skica-radius__value">{value} px</span>
      </div>
    </fieldset>,
    host,
  );
}
