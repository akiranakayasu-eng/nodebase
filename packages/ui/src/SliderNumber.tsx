import { tr } from "./i18n";
import { NumberBox } from "./NumberBox";

export interface SliderNumberProps {
  value: number; onCommit(v: number): void;
  min: number; max: number; step?: number;
  /** Default value: gives the ↺ reset button and the double-click reset (see NumberBox). */
  defaultValue?: number;
  name?: string; testId?: string;
  /** Width of the number box in the row (rem). Default 7. */
  boxWidth?: number;
}
/**
 * A slider and a number box (with the ↺ reset) in one row. Both edit the same value; the slider fills the free width,
 * the number box and the reset button keep a fixed size, so changing the value never moves anything around it.
 */
export function SliderNumber({ value, onCommit, min, max, step = 0.01, defaultValue, name, testId = "slider-number", boxWidth = 7 }: SliderNumberProps) {
  const label = name ?? tr("値", "Value");
  return <div data-testid={testId} style={{ display: "grid", gridTemplateColumns: `minmax(0, 1fr) ${boxWidth}rem`, columnGap: "var(--nb-space-2)", alignItems: "center", width: "100%", minWidth: 0 }}>
    <input type="range" data-testid={`${testId}-slider`} min={min} max={max} step={step} value={Math.min(max, Math.max(min, value))} aria-label={label}
      onChange={(e) => onCommit(Number(e.target.value))} onDoubleClick={() => { if (defaultValue !== undefined) onCommit(defaultValue); }}
      style={{ width: "100%", minWidth: 0, margin: 0, height: "var(--nb-ctl-h)" }} />
    <NumberBox value={value} onCommit={onCommit} min={min} max={max} name={label} defaultValue={defaultValue} testId={`${testId}-box`} />
  </div>;
}
