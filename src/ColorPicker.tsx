import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";

/** Barva v HSV + průhlednost (h 0–360, s/v/a 0–1). */
type Hsva = { h: number; s: number; v: number; a: number };

const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));

/** #rgb, #rrggbb nebo #rrggbbaa → HSVA; neplatný zápis → null. */
export function hexToHsva(hex: string): Hsva | null {
  let h = hex.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{3}$/.test(h)) h = h.replace(/./g, (c) => c + c);
  if (!/^([0-9a-f]{6}|[0-9a-f]{8})$/.test(h)) return null;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let hue = 0;
  if (d) {
    if (max === r) hue = ((g - b) / d) % 6;
    else if (max === g) hue = (b - r) / d + 2;
    else hue = (r - g) / d + 4;
    hue = (hue * 60 + 360) % 360;
  }
  return { h: hue, s: max ? d / max : 0, v: max, a };
}

function hsvToRgb({ h, s, v }: Hsva): [number, number, number] {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255);
  };
  return [f(5), f(3), f(1)];
}

const hex2 = (n: number) => n.toString(16).padStart(2, "0");

/** HSVA → #rrggbb (plně krycí) nebo #rrggbbaa. */
export function hsvaToHex(c: Hsva): string {
  const rgb = hsvToRgb(c).map(hex2).join("");
  return c.a >= 1 ? `#${rgb}` : `#${rgb}${hex2(Math.round(c.a * 255))}`;
}

type EyeDropperCtor = new () => { open: () => Promise<{ sRGBHex: string }> };
const EyeDropper = (window as unknown as { EyeDropper?: EyeDropperCtor }).EyeDropper;

/** Táhnutí po ploše / posuvníku: vrací polohu 0–1 v ose x a y. Hodnota se potvrdí po puštění. */
function useDrag(onMove: (x: number, y: number) => void, onEnd: () => void) {
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onMove(clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height));
  };
  return {
    onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      move(e);
    },
    onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e);
    },
    onPointerUp: onEnd,
    // Dotyk přerušený systémem (gesto) – potvrdit, co je nastavené.
    onPointerCancel: onEnd,
  };
}

type Props = {
  value: string;
  onChange: (hex: string) => void;
};

/** Výběr libovolné barvy: plocha sytost/jas, odstín, průhlednost, kapátko a hex pole. */
export function ColorPicker({ value, onChange }: Props) {
  const [hsva, setHsva] = useState<Hsva>(() => hexToHsva(value) ?? { h: 10, s: 0.72, v: 0.92, a: 1 });
  const [draft, setDraft] = useState(value);
  const hsvaRef = useRef(hsva);
  hsvaRef.current = hsva;

  const inputRef = useRef<HTMLInputElement>(null);
  const hex = hsvaToHex(hsva);
  // Při psaní do pole nepřepisovat rozepsaný text.
  useEffect(() => {
    if (document.activeElement !== inputRef.current) setDraft(hex);
  }, [hex]);

  const commit = () => onChange(hsvaToHex(hsvaRef.current));
  const update = (patch: Partial<Hsva>) => setHsva((c) => ({ ...c, ...patch }));

  const area = useDrag((x, y) => update({ s: x, v: 1 - y }), commit);
  const hue = useDrag((x) => update({ h: x * 360 }), commit);
  const alpha = useDrag((x) => update({ a: Math.round(x * 100) / 100 }), commit);

  const [r, g, b] = hsvToRgb(hsva);
  const pure = `hsl(${hsva.h} 100% 50%)`;

  const applyHex = (text: string) => {
    const next = hexToHsva(text.startsWith("#") ? text : `#${text}`);
    if (!next) return false;
    setHsva(next);
    onChange(hsvaToHex(next));
    return true;
  };

  const pickFromScreen = async () => {
    if (!EyeDropper) return;
    try {
      const { sRGBHex } = await new EyeDropper().open();
      applyHex(sRGBHex);
    } catch {
      // zrušeno (Escape)
    }
  };

  return (
    <div className="skica-picker">
      <div
        className="skica-picker__area"
        style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${pure})` }}
        aria-label="Sytost a jas"
        {...area}
      >
        <span
          className="skica-picker__thumb"
          style={{ left: `${hsva.s * 100}%`, top: `${(1 - hsva.v) * 100}%`, background: `rgb(${r} ${g} ${b})` }}
        />
      </div>

      <div className="skica-picker__row">
        {EyeDropper && (
          <button type="button" className="skica-picker__dropper" title="Kapátko" aria-label="Kapátko" onClick={pickFromScreen}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="m2 22 1-1h3l9-9M3 21v-3l9-9M15 6l3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3z" />
            </svg>
          </button>
        )}
        <div className="skica-picker__sliders">
          <div
            className="skica-picker__slider"
            style={{ background: "linear-gradient(to right, red, yellow, lime, cyan, blue, magenta, red)" }}
            aria-label="Odstín"
            {...hue}
          >
            <span className="skica-picker__knob" style={{ left: `${(hsva.h / 360) * 100}%`, background: pure }} />
          </div>
          <div className="skica-picker__slider skica-picker__grid" aria-label="Průhlednost" {...alpha}>
            <div
              className="skica-picker__fill"
              style={{ background: `linear-gradient(to right, rgb(${r} ${g} ${b} / 0), rgb(${r} ${g} ${b}))` }}
            />
            <span
              className="skica-picker__knob"
              style={{ left: `${hsva.a * 100}%`, background: `rgb(${r} ${g} ${b} / ${hsva.a})` }}
            />
          </div>
        </div>
      </div>

      <div className="skica-picker__control">
        <span className="skica-picker__preview skica-picker__grid">
          <span style={{ "--c": hex } as CSSProperties} />
        </span>
        <input
          ref={inputRef}
          className="skica-picker__input"
          value={draft}
          spellCheck={false}
          aria-label="Barva (hex)"
          onChange={(e) => {
            setDraft(e.target.value);
            applyHex(e.target.value);
          }}
          onBlur={() => setDraft(hex)}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        />
      </div>
    </div>
  );
}
