import { useEffect, useRef, useState } from "react";
import { addToPalette, hsvToRgb, parseHex, parsePalette, removeFromPalette, rgbToHsv, toHex, type Hsv } from "./color";
import { reactPanel } from "./reactPanel";
import { ActionButton, TextField } from "./Controls";
import { tr } from "./i18n";

/** A plugin's extra colour control (e.g. colour temperature, a gel list). It gets the current colour and a setter; it draws one row. The base knows nothing about what it does. */
export interface ColorExtension { id: string; ja: string; en: string; render(value: string, set: (hex: string) => void): React.ReactNode }
export interface ColorPickerProps {
  /** "#rrggbb". */
  value: string; onChange(hex: string): void;
  /** Custom palette: given, it is controlled by the host (saved with the app's own data); omitted, it is kept in localStorage under `paletteKey`. */
  palette?: string[]; onPalette?(next: string[]): void; paletteKey?: string; paletteMax?: number;
  extensions?: ColorExtension[]; testId?: string;
  /** The colour actually on output right now ("#rrggbb"), e.g. while a cue is playing and the picker's own value is still black. Shown as a second half of the preview square (left = set value, right = output); same size either way. */
  output?: string;
}
const SIZE = 320, WHEEL = "10rem";
const loadLocal = (key: string, max: number): string[] => { try { return parsePalette(JSON.parse(window.localStorage.getItem(`nodebase.palette.${key}`) ?? "[]"), max); } catch { return []; } };

/**
 * ColorPicker: a hue / saturation wheel with a brightness slider, R G B sliders with numbers, a hex field, a custom palette (click to apply, + to save the colour, − to remove the selected one)
 * and rows from plugins. Everything has a fixed size, so dragging, typing or saving never moves another part (rule STAB1). App-neutral.
 */
export function ColorPicker({ value, onChange, palette, onPalette, paletteKey = "default", paletteMax = 12, extensions = [], testId = "color", output }: ColorPickerProps) {
  const rgb = parseHex(value) ?? [0, 0, 0]; const [hsv, setHsv] = useState<Hsv>(() => rgbToHsv(rgb));
  // The hue and saturation are kept while the colour is grey or black (they cannot be read back from the RGB); they restart when the value changes from outside.
  useEffect(() => { const mine = toHex(hsvToRgb(hsv)); if (mine !== toHex(rgb)) setHsv(rgbToHsv(rgb)); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [value]);
  const set = (h: Hsv) => { setHsv(h); onChange(toHex(hsvToRgb(h))); };
  const setRgb = (c: number, v: number) => { const n = [...rgb] as [number, number, number]; n[c] = Math.max(0, Math.min(255, Math.round(v))); const next = toHex(n); const h = rgbToHsv(n); setHsv(h[1] === 0 || h[2] === 0 ? [hsv[0], h[1], h[2]] : h); onChange(next); };
  const [local, setLocal] = useState<string[]>(() => loadLocal(paletteKey, paletteMax)); const pal = palette ?? local; const [selSw, setSelSw] = useState<string | null>(null);
  const savePal = (n: string[]) => { if (onPalette) onPalette(n); if (!palette) { setLocal(n); try { window.localStorage.setItem(`nodebase.palette.${paletteKey}`, JSON.stringify(n)); } catch { /* ignore */ } } };
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const c = cv.current; if (!c) return; const g = c.getContext("2d"); if (!g) return; const img = g.createImageData(SIZE, SIZE), R = SIZE / 2;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) { const dx = x + 0.5 - R, dy = y + 0.5 - R, d = Math.hypot(dx, dy); const o = (y * SIZE + x) * 4; if (d > R) { img.data[o + 3] = 0; continue; } const h = (Math.atan2(dy, dx) * 180) / Math.PI; const [r, gg, b] = hsvToRgb([h, d / R, 1]); img.data[o] = r; img.data[o + 1] = gg; img.data[o + 2] = b; img.data[o + 3] = 255; }
    g.putImageData(img, 0, 0); }, []);
  const pick = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); const dx = (e.clientX - r.left) / r.width - 0.5, dy = (e.clientY - r.top) / r.height - 0.5; const d = Math.min(0.5, Math.hypot(dx, dy)); set([((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360, d / 0.5, hsv[2] || 1]); };
  const ang = (hsv[0] * Math.PI) / 180, mx = 50 + Math.cos(ang) * hsv[1] * 50, my = 50 + Math.sin(ang) * hsv[1] * 50;
  const cell = { boxSizing: "border-box", height: "var(--nb-ctl-h)", minWidth: 0 } as const;
  const chan = ["R", "G", "B"];
  return <div data-testid={testId} style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-2)" }}>
    <div style={{ display: "flex", gap: "var(--nb-space-3)", alignItems: "flex-start" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-1)", flex: "0 0 auto" }}>
        <div data-testid={`${testId}-wheel`} tabIndex={0} role="slider" aria-label={tr("色相と彩度", "Hue and saturation")} aria-valuetext={`H ${Math.round(hsv[0])} S ${Math.round(hsv[1] * 100)}`}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pick(e); }} onPointerMove={(e) => { if (e.buttons) pick(e); }}
          onKeyDown={(e) => { const st = e.shiftKey ? 10 : 1; if (e.key === "ArrowLeft") { e.preventDefault(); set([(hsv[0] + 360 - st) % 360, hsv[1], hsv[2]]); } else if (e.key === "ArrowRight") { e.preventDefault(); set([(hsv[0] + st) % 360, hsv[1], hsv[2]]); } else if (e.key === "ArrowUp") { e.preventDefault(); set([hsv[0], Math.min(1, hsv[1] + st / 100), hsv[2]]); } else if (e.key === "ArrowDown") { e.preventDefault(); set([hsv[0], Math.max(0, hsv[1] - st / 100), hsv[2]]); } }}
          style={{ position: "relative", width: WHEEL, height: WHEEL, borderRadius: "50%", touchAction: "none", cursor: "crosshair", flex: "0 0 auto" }}>
          <canvas ref={cv} width={SIZE} height={SIZE} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", borderRadius: "50%" }} />
          <div aria-hidden style={{ position: "absolute", inset: 0, borderRadius: "50%", background: `rgb(0 0 0 / ${1 - hsv[2]})`, pointerEvents: "none" }} />
          <div aria-hidden data-testid={`${testId}-marker`} style={{ position: "absolute", left: `${mx}%`, top: `${my}%`, width: "0.75rem", height: "0.75rem", marginLeft: "-0.375rem", marginTop: "-0.375rem", borderRadius: "50%", border: "var(--nb-border-w) solid var(--nb-fg)", boxShadow: "0 0 0 var(--nb-border-w) var(--nb-bg)", background: value, pointerEvents: "none" }} />
        </div>
        <input type="range" min={0} max={100} value={Math.round(hsv[2] * 100)} aria-label={tr("明るさ", "Brightness")} data-testid={`${testId}-v`} onChange={(e) => set([hsv[0], hsv[1], Number(e.target.value) / 100])} style={{ width: WHEEL, margin: 0, height: "var(--nb-ctl-h)" }} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-1)", flex: 1, minWidth: 0 }}>
        {chan.map((n, i) => <div key={n} style={{ display: "grid", gridTemplateColumns: "1.2em minmax(4rem,1fr) 4.5em", gap: "var(--nb-space-2)", alignItems: "center", height: "var(--nb-ctl-h)" }}>
          <span style={{ color: "var(--nb-muted)" }}>{n}</span>
          <input type="range" min={0} max={255} value={rgb[i]} aria-label={n} data-testid={`${testId}-${n.toLowerCase()}`} onChange={(e) => setRgb(i, Number(e.target.value))} style={{ width: "100%", margin: 0, minWidth: 0 }} />
          <TextField mono value={String(rgb[i])} onCommit={(v) => { const x = Number(v); if (v.trim() !== "" && Number.isFinite(x)) setRgb(i, x); }} testId={`${testId}-${n.toLowerCase()}-n`} ariaLabel={n} />
        </div>)}
        <div style={{ display: "grid", gridTemplateColumns: "1.2em minmax(4rem,1fr) 4.5em", gap: "var(--nb-space-2)", alignItems: "center", height: "var(--nb-ctl-h)" }}>
          <span style={{ color: "var(--nb-muted)" }}>#</span>
          <TextField mono value={value} invalid={parseHex(value) === null} onCommit={(v) => { const p = parseHex(v); if (p) { setHsv(rgbToHsv(p)); onChange(toHex(p)); } }} testId={`${testId}-hex`} ariaLabel="hex" />
          <span data-testid={`${testId}-preview`} title={output ? `${value} / ${tr("出力", "Output")} ${output}` : value} style={{ ...cell, display: "flex", overflow: "hidden", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius)", background: value }}>
            {output && <span data-testid={`${testId}-output`} data-color={output} style={{ flex: "0 0 50%", background: output, borderLeft: "var(--nb-border-w) solid var(--nb-line)", marginLeft: "auto" }} />}
          </span>
        </div>
      </div>
    </div>
    <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-1)", height: "var(--nb-ctl-h)" }}>
      <span style={{ color: "var(--nb-muted)", flex: "0 0 auto", marginRight: "var(--nb-space-1)" }}>{tr("パレット", "Palette")}</span>
      <div data-testid={`${testId}-palette`} style={{ display: "grid", gridTemplateColumns: `repeat(${paletteMax}, 1.25rem)`, gap: "var(--nb-space-1)", flex: "0 0 auto" }}>
        {Array.from({ length: paletteMax }, (_, i) => { const c = pal[i]; return c
          ? <button key={i} type="button" data-testid={`${testId}-sw-${i}`} data-color={c} aria-label={c} title={c} onClick={() => { setSelSw(c); const p = parseHex(c)!; setHsv(rgbToHsv(p)); onChange(toHex(p)); }} style={{ width: "1.25rem", height: "1.25rem", padding: 0, borderRadius: "var(--nb-radius-sm)", background: c, border: `var(--nb-border-w) solid ${selSw === c ? "var(--nb-fg)" : "var(--nb-line)"}`, cursor: "pointer" }} />
          : <span key={i} aria-hidden style={{ width: "1.25rem", height: "1.25rem", borderRadius: "var(--nb-radius-sm)", border: "var(--nb-border-w) dashed var(--nb-line)", boxSizing: "border-box" }} />; })}
      </div>
      <ActionButton testId={`${testId}-add`} title={tr("今の色をパレットに保存", "Save the current colour to the palette")} onClick={() => savePal(addToPalette(pal, value, paletteMax))}>+</ActionButton>
      <ActionButton testId={`${testId}-remove`} title={tr("選んだパレットの色を消す", "Remove the selected palette colour")} disabled={!selSw || !pal.includes(selSw)} onClick={() => { if (selSw) { savePal(removeFromPalette(pal, selSw)); setSelSw(null); } }}>−</ActionButton>
    </div>
    {extensions.map((x) => <div key={x.id} data-testid={`${testId}-ext-${x.id}`} style={{ display: "grid", gridTemplateColumns: "6rem 1fr", gap: "var(--nb-space-2)", alignItems: "center", minHeight: "var(--nb-ctl-h)" }}><span style={{ color: "var(--nb-muted)" }}>{tr(x.ja, x.en)}</span><div style={{ minWidth: 0 }}>{x.render(value, (h) => { const p = parseHex(h); if (p) { setHsv(rgbToHsv(p)); onChange(toHex(p)); } })}</div></div>)}
  </div>;
}

export interface ColorPanelOptions extends Omit<ColorPickerProps, "value" | "onChange"> {
  /** The colour the panel edits now and how to change it (the app owns the colour). */
  get(): string; set(hex: string): void; id?: string; title?: string;
}
/** The shared colour panel: a ColorPicker as a panel the app registers (one instance). It follows changes the app makes to the colour. */
export function colorPanel(o: ColorPanelOptions) {
  return reactPanel({ id: o.id ?? "color", title: o.title ?? "Color", icon: "◐", minSize: { w: 300, h: 260 } }, () => <PanelBody o={o} />);
}
function PanelBody({ o }: { o: ColorPanelOptions }) {
  const [v, setV] = useState(o.get()); useEffect(() => { const t = setInterval(() => { const n = o.get(); setV((p) => (p === n ? p : n)); }, 150); return () => clearInterval(t); }, [o]);
  const { get: _g, set: _s, id: _i, title: _t, ...rest } = o; void _g; void _s; void _i; void _t;
  return <ColorPicker {...rest} value={v} onChange={(h) => { setV(h); o.set(h); }} />;
}
