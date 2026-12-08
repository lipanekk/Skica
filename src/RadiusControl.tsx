type Props = {
  value: number;
  dark: boolean;
  onChange: (value: number) => void;
};

export const RADIUS_MAX = 64;

/** Plovoucí panel s posuvníkem zaoblení rohů. */
export function RadiusControl({ value, dark, onChange }: Props) {
  return (
    <div className={`skica-radius${dark ? " is-dark" : ""}`}>
      <span className="skica-radius__label">Zaoblení</span>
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
  );
}
