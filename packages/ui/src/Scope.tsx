import { usePanelPrefs, orderCss, declarePanelBar } from "./panelPrefs";
declarePanelBar("scope", { record: ["timeline-mode"], auto: ["timeline-auto"], trigger: ["timeline-trigger"], window: ["timeline-window"], pause: ["timeline-pause"], transform: ["chart-transform"], robust: ["chart-robust"], mode: ["chart-mode"], expand: ["scope-expand"], export: ["export-csv", "export-png"] });
import { tr, useLang } from "./i18n";
import { ActionButton, ToggleButton, ChoiceButton, Fixed } from "./Controls";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { detectPeriod, autoWindow, triggerStart, smooth, derivative } from "../../analysis/src";
import type { DebugInfo } from "./DebugPanel";
import { TimelineChart, type ChartSeries, type ChartMode } from "./TimelineChart";
import { seriesPalette, channelPalette, layoutPx } from "./theme";

/** Samples kept per signal: 60 s at 44 ticks per second. */
export const SCOPE_LEN = 2640;
/** One colour per parameter row (same colour for its name bar, value and keys), so rows can be told apart at a glance. */
const PALETTE = seriesPalette;
/** Bottom panel: time ruler and a scope of the selected node's first output (mean of the bundle) over the last ~7 s. */
/** One parameter of the selected node: its current value and, when automated, its keys `[time(s), value]`. */
export interface ScopeRow { id: string; label: string; values: number[][]; params: ScopeParam[]; extra?: ScopeExtra[]; onSetParam?(name: string, value: unknown): void; onMoveKey?(name: string, index: number, time: number): void }
export const SCOPE_MAX_ROWS = 8;
/** Channels kept per node (shown 8 at a time: 1–8, 9–16). */
export const SCOPE_MAX_CH = 16;
const PAGE = 8;
/** A parameter the user chose to draw on the Timeline (its value over time). */
export interface ScopeExtra { key: string; label: string; values: number[]; unit?: string }
const COLOR_KEY = "nodebase-scope-colors";
const loadColors = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(COLOR_KEY) ?? "{}") as Record<string, string>; } catch { return {}; } };
export interface ScopeParam { name: string; value: unknown; keys?: [number, number][] }

function ScopeOne({ values, label, info, fill, wide, params = [], extra = [], onSetParam, onMoveKey }: { values: number[][]; label: string; info: DebugInfo; fill?: boolean; wide?: Float32Array[]; extra?: ScopeExtra[]; params?: ScopeParam[]; onSetParam?(name: string, value: unknown): void; onMoveKey?(name: string, index: number, time: number): void }) {
  const sh = usePanelPrefs("scope"); const showRec = sh("record"), showTrig = sh("trigger"), showExp = sh("export");
  useLang();
  const [hidden, setHidden] = useState<Set<string>>(new Set()); // parameters whose row is switched off (per name; it is a view setting, not part of the graph)
  const W = 900, H = 90;
  const chs = values[0]?.length ?? 0;
  const [page, setPage] = useState(0); // channels 1–8 (0), 9–16 (1)
  const pages = Math.max(1, Math.ceil(Math.min(chs, SCOPE_MAX_CH) / PAGE)); const pg = Math.min(page, pages - 1);
  const [off, setOff] = useState<Set<string>>(new Set()); // legend entries switched off (a view setting, not part of the graph)
  const [colors, setColors] = useState<Record<string, string>>(loadColors);
  const [hov, setHov] = useState<string | null>(null);
  const setColor = (k: string, c: string) => setColors((m) => { const n = { ...m, [k]: c }; try { localStorage.setItem(COLOR_KEY, JSON.stringify(n)); } catch { /* private mode */ } return n; });
  const series: ChartSeries[] = [];
  for (let c = pg * PAGE; c < Math.min(chs, (pg + 1) * PAGE); c++) series.push({ key: `ch${c + 1}`, label: `ch${c + 1}`, color: colors[`ch${c + 1}`] ?? channelPalette[c % channelPalette.length], vals: values.map((r) => r[c] ?? NaN) });
  extra.forEach((x, xi) => { const pad = Math.max(0, values.length - x.values.length); series.push({ key: x.key, label: x.label, color: colors[x.key] ?? seriesPalette[xi % seriesPalette.length], vals: [...Array<number>(pad).fill(NaN), ...x.values], norm: true, unit: x.unit }); });
  const LEG_DEF = 212, LEG_MIN = 120, LEG_MAX = 360;
  const [legW, setLegWRaw] = useState<number>(() => { try { const v = Number(localStorage.getItem("nodebase-scope-legend-w")); return v >= LEG_MIN && v <= LEG_MAX ? v : LEG_DEF; } catch { return LEG_DEF; } });
  const setLegW = (w: number) => { const v = Math.max(LEG_MIN, Math.min(LEG_MAX, Math.round(w))); setLegWRaw(v); try { localStorage.setItem("nodebase-scope-legend-w", String(v)); } catch { /* private mode */ } };
  const lgBtn: React.CSSProperties = { background: "none", border: "none", font: "inherit", cursor: "pointer", padding: 0, alignSelf: "stretch", display: "inline-flex", alignItems: "center" };
  const [showVals, setShowValsRaw] = useState<boolean>(() => { try { return localStorage.getItem("nodebase-scope-values") !== "off"; } catch { return true; } });
  const setShowVals = (v: boolean) => { setShowValsRaw(v); try { localStorage.setItem("nodebase-scope-values", v ? "on" : "off"); } catch { /* private mode */ } };
  const [dashes, setDashes] = useState<Record<string, number>>(() => { try { return JSON.parse(localStorage.getItem("nodebase-scope-dash") ?? "{}") as Record<string, number>; } catch { return {}; } });
  const setDash = (k: string) => setDashes((m) => { const n = { ...m, [k]: ((m[k] ?? 0) + 1) % 3 }; try { localStorage.setItem("nodebase-scope-dash", JSON.stringify(n)); } catch { /* private mode */ } return n; });
  const [order, setOrder] = useState<string[]>([]); // legend order (drag a row to move it); lines not listed keep their natural order after the listed ones
  const ordered = [...series].sort((p, q) => { const a = order.indexOf(p.key), b = order.indexOf(q.key); return (a < 0 ? 1e6 : a) - (b < 0 ? 1e6 : b); });
  const moveTo = (from: string, to: string) => { if (from === to) return; const keys = ordered.map((x) => x.key).filter((k) => k !== from); keys.splice(Math.max(0, keys.indexOf(to)), 0, from); setOrder(keys); };
  const shown = ordered.filter((x) => !off.has(x.key)).map((x) => ({ ...x, dash: [undefined, "6 3", "1.5 3"][dashes[x.key] ?? 0] }));
  const click = (k: string, e: React.MouseEvent) => setOff((o) => { const all = series.map((x) => x.key);
    if (e.altKey) { const onlyThis = all.every((x) => (x === k ? !o.has(x) : o.has(x))); return new Set(onlyThis ? [] : all.filter((x) => x !== k)); } // Alt+click: only this one (again: show all)
    const n = new Set(o); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const [mode, setModeRaw] = useState<ChartMode>(() => { try { const m = localStorage.getItem("nodebase-scope-mode"); return m === "stacked" || m === "fold" || m === "heat" || m === "spectrum" ? m : "overlay"; } catch { return "overlay"; } });
  const setMode = (m: ChartMode) => { setModeRaw(m); try { localStorage.setItem("nodebase-scope-mode", m); } catch { /* private mode */ } };
  const [rec, setRecRaw] = useState<boolean>(() => { try { return localStorage.getItem("nodebase-scope-rec") === "record"; } catch { return false; } }); // Live = scrolling window of the last N seconds (default); Record = everything kept (up to 60 s)
  const setRec = (v: boolean) => { setRecRaw(v); try { localStorage.setItem("nodebase-scope-rec", v ? "record" : "live"); } catch { /* private mode */ } };
  const WINS = [2, 5, 10, 20, 30, 60];
  const [win, setWinRaw] = useState<number>(() => { try { const v = Number(localStorage.getItem("nodebase-scope-win")); return WINS.includes(v) ? v : 10; } catch { return 10; } });
  const setWin = (v: number) => { setAuto(false); setWinRaw(v); try { localStorage.setItem("nodebase-scope-win", String(v)); } catch { /* private mode */ } };
  const [paused, setPaused] = useState(false);
  const frozen = useRef<{ shown: typeof shown; n: number } | null>(null);
  const [auto, setAutoRaw] = useState<boolean>(() => { try { return localStorage.getItem("nodebase-scope-auto") !== "off"; } catch { return true; } }); // Auto = window width follows the detected period (manual choice overrides)
  const setAuto = (v: boolean) => { setAutoRaw(v); try { localStorage.setItem("nodebase-scope-auto", v ? "on" : "off"); } catch { /* private mode */ } };
  const sec = info.ticks / 44;
  const perKey = paused ? "paused" : Math.floor(sec); // re-detect about once a second; frozen while paused
  const perRef = useRef<ReturnType<typeof detectPeriod>>(null); const perAt = useRef<string | number>("");
  if (perAt.current !== perKey && !(paused && perAt.current !== "")) { perAt.current = perKey; const s0 = shown[0]; perRef.current = s0 ? detectPeriod(s0.vals, 44) : null; }
  const per = perRef.current;
  const effWin = !rec && auto && per ? autoWindow(per.seconds) : win;
  const winN = effWin * 44;
  const [trig, setTrigRaw] = useState<boolean>(() => { try { return localStorage.getItem("nodebase-scope-trigger") === "on"; } catch { return false; } }); // Trigger: the live window starts at a rising crossing of the mean, so a periodic motion stands still
  const setTrig = (v: boolean) => { setTrigRaw(v); try { localStorage.setItem("nodebase-scope-trigger", v ? "on" : "off"); } catch { /* private mode */ } };
  const trigA = !rec && trig && shown[0] ? triggerStart(shown[0].vals, winN) : -1;
  const liveShown = rec ? shown : shown.map((x) => { const v = trigA >= 0 ? x.vals.slice(trigA, trigA + winN) : x.vals.slice(-winN); return { ...x, vals: v.length < winN ? [...Array<number>(winN - v.length).fill(NaN), ...v] : v }; });
  const liveN = rec ? values.length : winN;
  if (!paused) frozen.current = null; else if (!frozen.current) frozen.current = { shown: liveShown, n: liveN };
  const [xf, setXfRaw] = useState<"raw" | "smooth" | "deriv">(() => { try { const v = localStorage.getItem("nodebase-scope-xf"); return v === "smooth" || v === "deriv" ? v : "raw"; } catch { return "raw"; } }); // what is drawn: the signal, a smoothed copy, or its derivative
  const setXf = (v: "raw" | "smooth" | "deriv") => { setXfRaw(v); try { localStorage.setItem("nodebase-scope-xf", v); } catch { /* private mode */ } };
  const baseSeries = paused && frozen.current ? frozen.current.shown : liveShown;
  const chartSeries = xf === "raw" ? baseSeries : baseSeries.map((x) => ({ ...x, vals: xf === "smooth" ? smooth(x.vals, 5) : derivative(x.vals, 44), unit: xf === "deriv" && x.unit ? `${x.unit}/s` : xf === "deriv" ? undefined : x.unit }));
  const chartN = paused && frozen.current ? frozen.current.n : liveN;
  const [robust, setRobustRaw] = useState<boolean>(() => { try { return localStorage.getItem("nodebase-scope-robust") === "on"; } catch { return false; } }); // vertical range ignores outliers (1st–99th percentile)
  const setRobust = (v: boolean) => { setRobustRaw(v); try { localStorage.setItem("nodebase-scope-robust", v ? "on" : "off"); } catch { /* private mode */ } };
  const rootEl = useRef<HTMLDivElement>(null);
  const save = (blob: Blob, name: string) => { const u = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000); };
  const exportCsv = () => { const L = Math.max(0, ...chartSeries.map((x) => x.vals.length)); const head = ["t_s", ...chartSeries.map((x) => x.label)].join(","); const rows: string[] = [head]; for (let i = 0; i < L; i++) rows.push([((i - (L - 1)) / 44).toFixed(4), ...chartSeries.map((x) => { const v = x.vals[i]; return Number.isFinite(v) ? String(v) : ""; })].join(",")); save(new Blob([rows.join("\n") + "\n"], { type: "text/csv" }), `timeline-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.csv`); };
  const exportPng = () => { const svg = rootEl.current?.querySelector("[data-testid=chart] svg"); if (!svg) return; const cs = getComputedStyle(rootEl.current!); const w = svg.clientWidth, h = svg.clientHeight; const src = new XMLSerializer().serializeToString(svg).replace(/var\((--[\w-]+)(?:,[^)]*)?\)/g, (_m, n: string) => cs.getPropertyValue(n).trim() || "currentColor"); const img = new Image(); img.onload = () => { const c = document.createElement("canvas"); c.width = w * 2; c.height = h * 2; const g = c.getContext("2d")!; g.scale(2, 2); g.drawImage(img, 0, 0, w, h); c.toBlob((b) => { if (b) save(b, `timeline-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.png`); }); }; img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(src.includes("xmlns=") ? src : src.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"')); };
  const hasWide = !!wide && wide.length > 0;
  const wasWide = useRef(false); useEffect(() => { if (hasWide && !wasWide.current) setModeRaw("heat"); if (!hasWide && wasWide.current && mode === "heat") setModeRaw("overlay"); wasWide.current = hasWide; }, [hasWide]); // a wide signal opens as a heat map
  const [big, setBig] = useState(false); // the Timeline covers most of the window (Esc closes)
  // Low panel: when the Timeline is short, the toolbar becomes one row (pages, Auto, Freeze, view + a ⋯ menu for the rest), the heading / time / Fit / legend-header rows go,
  // and the time and period sit on the chart's corner. Decided by the panel's own height; the toolbar keeps one fixed row, so pressing a button never moves anything.
  const COMPACT_H = 250;
  const [compact, setCompact] = useState(false); const [narrow, setNarrow] = useState(false); const [more, setMore] = useState(false);
  useEffect(() => { const el = rootEl.current; if (!el || !fill || typeof ResizeObserver === "undefined") return; const ro = new ResizeObserver(() => { setCompact(el.clientHeight < COMPACT_H); setNarrow(el.clientWidth < 380); }); ro.observe(el); return () => ro.disconnect(); }, [fill]);
  const lowMode = compact && !big;
  useEffect(() => { if (!lowMode) setMore(false); }, [lowMode]);
  useEffect(() => { if (!more) return; const f = (e: KeyboardEvent) => { if (e.key === "Escape") setMore(false); }; const d = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest?.("[data-testid=timeline-more-pop],[data-testid=timeline-more]")) setMore(false); }; window.addEventListener("keydown", f); window.addEventListener("pointerdown", d, true); return () => { window.removeEventListener("keydown", f); window.removeEventListener("pointerdown", d, true); }; }, [more]);
  useEffect(() => { if (!big) return; const f = (e: KeyboardEvent) => { if (e.key === "Escape") setBig(false); }; window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f); }, [big]);
  const c_record = <>{showRec && <ToggleButton testId="timeline-mode" on={rec} onToggle={() => setRec(!rec)} title={tr("記録：最大 60 秒をためる（止めて読む用）。切ると、直近の窓が流れるライブ", "Record: keep up to 60 s (to stop and read). Off = Live, a scrolling window of the latest seconds")}>{tr("記録", "Record")}</ToggleButton>}</>;
  const c_auto = <>{sh("auto") && <ToggleButton testId="timeline-auto" disabled={rec} on={auto} onToggle={() => setAuto(!auto)} title={tr("自動＝周期を検出して窓の幅を合わせる（窓を選ぶと手動に切り替わる）", "Auto = detect the period and fit the window width (choosing a window switches to manual)")}>{tr("自動", "Auto")}</ToggleButton>}</>;
  const c_trigger = <>{showTrig && <ToggleButton testId="timeline-trigger" disabled={rec} on={trig} onToggle={() => setTrig(!trig)} title={tr("トリガー固定：窓を立ち上がり（平均を上向きに横切る点）から始め、周期的な動きを止めて見せる（0 s = 窓の右端）", "Trigger: start the window at a rising crossing of the mean so periodic motion stands still (0 s = right edge of the window)")}>{tr("トリガー", "Trigger")}</ToggleButton>}</>;
  const c_window = <>{sh("window") && <ChoiceButton testId="timeline-window" disabled={rec} value={effWin} options={(WINS.includes(effWin) ? WINS : [...WINS, effWin].sort((a, b) => a - b)).map((w) => ({ value: w, label: `${w} s` }))} onChange={(w) => setWin(w)} title={tr("窓の幅（直近 何秒）", "Window width (latest seconds)")} />}</>;
  const c_pause = <>{sh("pause") && <ToggleButton testId="timeline-pause" on={paused} onToggle={() => setPaused(!paused)} title={tr("グラフの表示だけを止めて読む（実行は止まらない。もう一度で再開）", "Freeze the chart to read it (the simulation keeps running; again to resume)")}><Fixed all={[tr("▶ 再開", "▶ Resume"), tr("❄ 固定", "❄ Freeze")]}>{paused ? tr("▶ 再開", "▶ Resume") : tr("❄ 固定", "❄ Freeze")}</Fixed></ToggleButton>}</>;
  const c_transform = <>{sh("transform") && <ChoiceButton testId="chart-transform" value={xf} options={[{ value: "raw", label: tr("生", "Raw") }, { value: "smooth", label: tr("平滑", "Smooth") }, { value: "deriv", label: "d/dt" }]} onChange={(v) => setXf(v)} title={tr("表示する値：そのまま／平滑（5 点移動平均）／微分（1 秒あたりの変化）", "What is drawn: raw / smoothed (5-sample moving average) / derivative (change per second)")} />}</>;
  const c_robust = <>{sh("robust") && <ToggleButton testId="chart-robust" on={robust} onToggle={() => setRobust(!robust)} title={tr("縦軸を外れ値に引っ張られない範囲（1〜99 %）にする", "Vertical range ignores outliers (1st–99th percentile)")}>{tr("外れ値除外", "Robust")}</ToggleButton>}</>;
  const c_csv = <>{showExp && <ActionButton testId="export-csv" onClick={exportCsv} title={tr("表示中の線を CSV で保存", "Save the shown lines as CSV")}>CSV</ActionButton>}</>;
  const c_png = <>{showExp && <ActionButton testId="export-png" onClick={exportPng} title={tr("グラフを画像（PNG）で保存", "Save the chart as an image (PNG)")}>PNG</ActionButton>}</>;
  const c_mode = <>{sh("mode") && <ChoiceButton testId="chart-mode" value={mode === "heat" && !hasWide ? "overlay" : mode} options={[{ value: "overlay" as ChartMode, label: tr("重ね", "Overlay") }, { value: "stacked" as ChartMode, label: tr("積み上げ", "Stacked") }, { value: "fold" as ChartMode, label: tr("周期重ね", "Cycles") }, ...(hasWide ? [{ value: "heat" as ChartMode, label: tr("ヒートマップ", "Heat map") }] : []), { value: "spectrum" as ChartMode, label: tr("スペクトル", "Spectrum") }]} onChange={(m) => setMode(m)} title={tr("表示の種類：重ね／積み上げ（線ごとの縦軸）／周期重ね／（多 ch ならヒートマップ）／スペクトル", "View: overlay / stacked (one axis per line) / cycles / (heat map for many channels) / spectrum")} />}</>;
  const c_expand = <>{sh("expand") && <ToggleButton testId="scope-expand" on={big} onToggle={() => setBig(!big)} title={tr("大きく表示（Esc で戻す）", "Enlarge (Esc to close)")}><Fixed all={["✕", "⤢"]}>{big ? "✕" : "⤢"}</Fixed></ToggleButton>}</>;
  const barKeys = ["record", "auto", "trigger", "window", "pause", "transform", "robust", "csv", "png", "mode", "expand"] as const;
  const cs: Record<(typeof barKeys)[number], JSX.Element> = { record: c_record, auto: c_auto, trigger: c_trigger, window: c_window, pause: c_pause, transform: c_transform, robust: c_robust, csv: c_csv, png: c_png, mode: c_mode, expand: c_expand };
  const LOW_BAR: string[] = narrow ? ["auto", "pause"] : ["auto", "pause", "mode"]; // a very narrow panel keeps only Auto and Freeze on the row; the rest (pages, view type) is inside ⋯
  const pagesEl = pages > 1 ? <div style={{ display: "flex", gap: 4, flex: "0 0 auto" }}>{Array.from({ length: pages }, (_, i) => <ToggleButton key={i} testId={`legend-page-${i}`} on={pg === i} onToggle={() => setPage(i)}>{i * PAGE + 1}–{Math.min(chs, (i + 1) * PAGE)}</ToggleButton>)}</div> : null;
  return (
    <div ref={rootEl} data-testid="scope" style={{ padding: lowMode ? "var(--nb-space-1) var(--nb-space-2)" : "var(--nb-space-2) var(--nb-space-3)", color: "var(--nb-fg)", ...(big ? { position: "fixed", inset: "var(--nb-space-5)", zIndex: 60, background: "var(--nb-panel)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius-lg)", boxShadow: "var(--nb-shadow)", boxSizing: "border-box", display: "flex", flexDirection: "column", overflow: "auto" } : fill ? { height: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column", overflow: "auto" } : {}) }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", columnGap: "var(--nb-space-3)", rowGap: "var(--nb-space-1)", fontSize: "var(--nb-font-body)" }}>
        {!lowMode && <span style={{ display: "flex", alignItems: "center" }}><b>{tr("タイムライン", "Timeline")}</b>
</span>}
        {!lowMode && <span data-testid="timeline-info" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", minHeight: "var(--nb-ctl-h)", gap: "var(--nb-space-1) var(--nb-space-2)", flex: "1 1 46ch", minWidth: 0 }}>
        {pages > 1 ? <div style={{ display: "flex", gap: 4, }}>{Array.from({ length: pages }, (_, i) => <ToggleButton key={i} testId={`legend-page-${i}`} on={pg === i} onToggle={() => setPage(i)}>{i * PAGE + 1}–{Math.min(chs, (i + 1) * PAGE)}</ToggleButton>)}</div> : null}
        <span style={{ display: "inline-block", minWidth: "18ch", whiteSpace: "nowrap", flex: "0 0 auto" }}>{per && <span data-testid="timeline-period" title={tr("検出した周期（自己相関）", "Detected period (autocorrelation)")} style={{ color: "var(--nb-muted)", fontVariantNumeric: "tabular-nums", display: "inline-block", minWidth: "18ch", whiteSpace: "nowrap" }}>T {per.seconds.toFixed(2)} s · {per.hz.toFixed(2)} Hz</span>}</span>
        <span data-testid="scope-time" style={{ display: "flex", gap: "var(--nb-space-1)", whiteSpace: "nowrap", flex: "1 1 auto", minWidth: 0, justifyContent: "flex-end" }}><span data-testid="scope-time-num" style={{ display: "inline-block", flex: "0 0 auto", minWidth: "11ch", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{sec.toFixed(2)} s</span><span title={label || undefined} style={{ overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>／ {label || "ノードを選ぶと波形が出ます / select a node"}</span></span>
      </span>}
<span data-nb-bar="scope" style={lowMode ? { flex: "1 1 auto", minWidth: 0, display: "flex", gap: "var(--nb-space-2)", alignItems: "center", flexWrap: "nowrap", position: "relative" } : { flex: "0 1 auto", display: "flex", gap: "var(--nb-space-2)", alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
          <style>{orderCss("scope")}</style>
          {lowMode && !narrow && pagesEl}
          {barKeys.filter((k) => !lowMode || LOW_BAR.includes(k)).map((k) => <Fragment key={k}>{cs[k]}</Fragment>)}
          {lowMode && <span style={{ flex: "1 1 auto" }} />}
          {lowMode && <ActionButton testId="timeline-more" onClick={() => setMore(!more)} title={tr("そのほかの操作（記録・トリガー・窓・変換・保存・拡大・凡例の数値）", "More: record, trigger, window, transform, save, enlarge, legend values")}>⋯</ActionButton>}
          {lowMode && more && <div data-testid="timeline-more-pop" style={{ position: "absolute", top: "100%", right: 0, zIndex: 40, display: "flex", flexWrap: "wrap", gap: "var(--nb-space-2)", alignItems: "center", padding: "var(--nb-space-2)", width: "max-content", maxWidth: "min(100%, 32rem)", background: "var(--nb-panel)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius-sm)", boxShadow: "var(--nb-shadow)" }}>
            {narrow && pagesEl}
            {barKeys.filter((k) => !LOW_BAR.includes(k)).map((k) => <Fragment key={k}>{cs[k]}</Fragment>)}
            <ToggleButton testId="legend-values" on={showVals} onToggle={() => setShowVals(!showVals)} title={tr("数値のリアルタイム表示 ON／OFF", "Live values on/off")}>123</ToggleButton>
            <ActionButton testId="legend-all" onClick={() => setOff(new Set())} title={tr("すべて表示", "Show all")}>{tr("すべて表示", "Show all")}</ActionButton>
          </div>}
</span>
      </div>
      <div style={{ display: "flex", gap: "var(--nb-space-2)", marginTop: lowMode ? 2 : 4, ...(fill ? (lowMode ? { flex: "1 1 0", minHeight: 0 } : { flex: "1 0 auto", minHeight: big ? 0 : 100 }) : {}) }}>
        {series.length > 0 && <div data-testid="scope-legend" style={{ flex: "0 0 auto", width: legW, maxWidth: "45%", overflow: "auto", maxHeight: lowMode ? "100%" : fill || big ? undefined : 160, fontSize: "var(--nb-font-section)", display: "flex", flexDirection: "column", gap: 1 }}>
          {!lowMode && <div style={{ display: "flex", flexWrap: "wrap", gap: 4, alignItems: "center", color: "var(--nb-muted)", marginBottom: 2 }}>
            <ToggleButton testId="legend-values" on={showVals} onToggle={() => setShowVals(!showVals)} title={tr("数値のリアルタイム表示 ON／OFF", "Live values on/off")}>123</ToggleButton>
            <ActionButton testId="legend-all" onClick={() => setOff(new Set())} title={tr("すべて表示", "Show all")}>{tr("すべて表示", "Show all")}</ActionButton>
          </div>}
          {ordered.map((x) => { const isOff = off.has(x.key); const solo = !isOff && series.every((y) => y.key === x.key || off.has(y.key)) && series.length > 1;
            return <div key={x.key} data-testid="legend-item" data-key={x.key} data-off={isOff ? "1" : "0"} draggable onDragStart={(e) => { e.dataTransfer.setData("text/plain", x.key); }} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); moveTo(e.dataTransfer.getData("text/plain"), x.key); }} onMouseEnter={() => setHov(x.key)} onMouseLeave={() => setHov(null)}
              style={{ display: "flex", alignItems: "center", gap: 4, minHeight: "var(--nb-ctl-h)", fontWeight: hov === x.key ? 700 : 400, background: hov === x.key ? "var(--nb-line)" : "none", borderRadius: "var(--nb-radius-sm)", padding: "0 var(--nb-space-1)" }}>
              <button data-testid={`legend-eye-${x.key}`} aria-pressed={!isOff} onClick={(e) => click(x.key, e)} title={tr("表示／非表示（目玉）", "Show / hide (eye)")} style={{ ...lgBtn, color: isOff ? "var(--nb-muted)" : "var(--nb-fg)", flex: "0 0 auto" }}>
                <svg width={16} height={12} viewBox="0 0 16 12" aria-hidden><path d="M1 6 C4 1 12 1 15 6 C12 11 4 11 1 6 Z" fill="none" stroke="currentColor" strokeWidth={1.3} />{!isOff && <circle cx={8} cy={6} r={2.2} fill="currentColor" />}{isOff && <line x1={2} y1={11} x2={14} y2={1} stroke="currentColor" strokeWidth={1.3} />}</svg></button>
              <input type="color" data-testid={`legend-color-${x.key}`} value={/^#[0-9a-f]{6}$/i.test(x.color) ? x.color : channelPalette[0]} onChange={(e) => setColor(x.key, e.target.value)} title={tr("色を変える", "Change colour")} style={{ width: "var(--nb-ctl-h)", height: "var(--nb-ctl-h)", padding: "var(--nb-space-1)", boxSizing: "border-box", border: "none", background: "none", cursor: "pointer", flex: "0 0 auto", opacity: isOff ? 0.4 : 1 }} />
              <button data-testid={`legend-${x.key}`} aria-pressed={!isOff} onClick={(e) => click(x.key, e)} title={tr("クリックで表示／非表示、Alt+クリックでこの 1 本だけ。ドラッグで並べ替え", "Click to show/hide, Alt+click to show only this one. Drag to reorder")}
                style={{ ...lgBtn, color: "var(--nb-fg)", opacity: isOff ? 0.4 : 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textAlign: "left", flex: 1, minWidth: 0 }}>{x.label}</button>
              {showVals && <span data-testid={`legend-value-${x.key}`} style={{ fontVariantNumeric: "tabular-nums", color: x.color, opacity: isOff ? 0.4 : 1, minWidth: 44, textAlign: "right" }}>{isOff ? "" : <>{Number((x.vals[x.vals.length - 1] ?? NaN).toFixed(3))}{x.unit ? <span style={{ color: "var(--nb-muted)" }}> {x.unit}</span> : null}</>}</span>}
              <button data-testid={`legend-dash-${x.key}`} onClick={() => setDash(x.key)} title={tr("線種（実線・破線・点線）", "Line style (solid / dashed / dotted)")} style={{ ...lgBtn, color: "var(--nb-muted)" }}>{["━", "╍", "┅"][dashes[x.key] ?? 0]}</button>
              <button data-testid={`legend-solo-${x.key}`} aria-pressed={solo} onClick={() => click(x.key, { altKey: true } as React.MouseEvent)} title={tr("ソロ（この線だけ表示。もう一度で戻す）", "Solo (show only this line; again to restore)")} style={{ ...lgBtn, padding: "0 var(--nb-space-1)", fontWeight: 700, border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius-sm)", background: solo ? "var(--nb-accent)" : "none", color: solo ? "var(--nb-on-accent)" : "var(--nb-muted)" }}>S</button>
            </div>; })}
        </div>}
        {series.length > 0 && <div data-testid="legend-resizer" role="separator" aria-orientation="vertical" title={tr("ドラッグで凡例の幅を変える（ダブルクリックで既定）", "Drag to resize the legend (double-click for default)")}
          onDoubleClick={() => setLegW(LEG_DEF)}
          onPointerDown={(e) => { const x0 = e.clientX, w0 = legW; const el = e.currentTarget as HTMLElement; el.setPointerCapture(e.pointerId); const mv = (ev: PointerEvent) => setLegW(w0 + ev.clientX - x0); const up = () => { el.removeEventListener("pointermove", mv); el.removeEventListener("pointerup", up); }; el.addEventListener("pointermove", mv); el.addEventListener("pointerup", up); }}
          style={{ flex: "0 0 auto", width: "var(--nb-space-2)", margin: "0 calc(var(--nb-space-1) * -1)", cursor: "col-resize", touchAction: "none", alignSelf: "stretch", borderRight: "var(--nb-border-w) solid var(--nb-line)" }} />}
        <div style={{ position: "relative", flex: 1, minWidth: 0, minHeight: 0, display: "flex" }}>
        {lowMode && <span data-testid="scope-time" title={label || undefined} style={{ position: "absolute", top: 2, right: 6, zIndex: 5, pointerEvents: "none", display: "flex", justifyContent: "flex-end", gap: "var(--nb-space-2)", width: narrow ? "auto" : "min(100%, 46ch)", maxWidth: "100%", overflow: "hidden", whiteSpace: "nowrap", fontSize: "var(--nb-font-1)", color: "var(--nb-muted)", fontVariantNumeric: "tabular-nums" }}>
          {!narrow && <span style={{ flex: "1 1 0", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", textAlign: "right" }}>／ {label || "ノードを選ぶと波形が出ます / select a node"}</span>}
          <span data-testid="timeline-period" style={{ flex: "0 0 auto", minWidth: narrow ? 0 : "18ch", textAlign: "right" }}>{per && !narrow ? `T ${per.seconds.toFixed(2)} s · ${per.hz.toFixed(2)} Hz` : ""}</span><span data-testid="scope-time-num" style={{ flex: "0 0 auto", minWidth: narrow ? 0 : "7ch", textAlign: "right" }}>{sec.toFixed(2)} s</span></span>}
        <TimelineChart compact={lowMode} help={big} series={(mode === "fold" || mode === "spectrum") && !paused ? (xf === "raw" ? shown : shown.map((x) => ({ ...x, vals: xf === "smooth" ? smooth(x.vals, 5) : derivative(x.vals, 44) }))) : chartSeries} n={chartN} period={per ? per.seconds : undefined} robust={robust} wide={wide} span={rec ? SCOPE_LEN : winN} mode={hasWide ? mode : mode === "heat" ? "overlay" : mode} hov={hov} setHov={setHov} />
        </div>
      </div>
      {params.length > 0 && (!lowMode || params.some((q) => (q.keys?.length ?? 0) > 0)) && <div data-testid="scope-params" style={{ flexShrink: 0, marginTop: lowMode ? 2 : 6, maxHeight: lowMode ? 56 : fill ? 110 : 160, overflow: "auto", fontSize: "var(--nb-font-body)" }}>
        {!lowMode && <div style={{ color: "var(--nb-muted)", fontSize: "var(--nb-font-section)" }}>{tr("パラメータ（◆ = キー、色 = パラメータごと）", "Parameters (◆ = key, colour = per parameter)")}</div>}
        {params.map((p, pi) => {
          const off = hidden.has(p.name); const ks = p.keys ?? []; const t0 = ks.length ? Math.min(0, ks[0][0]) : 0, t1 = ks.length ? Math.max(sec, ks[ks.length - 1][0], 1) : 1;
          const isBool = typeof p.value === "boolean", isNum = typeof p.value === "number";
          // colour by kind: ON = accent, OFF = muted, numbers = blue, text = warm; keyed (automated) rows get a diamond marker
          const kindColor = isBool ? (p.value ? "var(--nb-accent)" : "var(--nb-muted)") : PALETTE[pi % PALETTE.length];
          return <div key={p.name} data-testid="scope-param" data-kind={isBool ? "bool" : isNum ? "number" : "text"} style={{ display: "grid", gridTemplateColumns: `minmax(${layoutPx.colName}px,18%) minmax(${layoutPx.colValue}px,14%) 1fr`, gap: 8, alignItems: "center", padding: "var(--nb-space-1) 0 var(--nb-space-1) var(--nb-space-2)", borderLeft: `var(--nb-space-1) solid ${kindColor}` }}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", display: "flex", gap: 6, alignItems: "center", opacity: off ? 0.5 : 1 }} title={p.name}>
              <input type="checkbox" data-testid={`show-${p.name}`} checked={!off} aria-label={`${p.name} の表示 / show`} title="このパラメータの表示 ON / OFF / show or hide" onChange={() => setHidden((h) => { const n = new Set(h); if (n.has(p.name)) n.delete(p.name); else n.add(p.name); return n; })} />{p.name}{ks.length ? " ◆" : ""}</span>
            {off ? <span style={{ gridColumn: "2 / 4", color: "var(--nb-muted)", fontSize: "var(--nb-font-section)" }}>非表示 / hidden</span> : isBool
              ? <button data-testid={`toggle-${p.name}`} aria-pressed={!!p.value} title="ON / OFF を切り替える / toggle" onClick={() => onSetParam?.(p.name, !p.value)} style={{ padding: "var(--nb-border-w) var(--nb-space-2)", borderRadius: 10, fontWeight: 700, fontSize: "var(--nb-font-section)", cursor: "pointer", border: `var(--nb-border-w) solid ${kindColor}`, background: p.value ? "var(--nb-accent)" : "transparent", color: p.value ? "var(--nb-on-accent)" : "var(--nb-muted)" }}>{p.value ? "ON" : "OFF"}</button>
              : <span style={{ fontVariantNumeric: "tabular-nums", color: kindColor }}>{isNum ? Number((p.value as number).toFixed(3)) : String(p.value)}</span>}
            {!off && <svg viewBox="0 0 100 10" preserveAspectRatio="none" style={{ width: "100%", height: 14, background: "var(--nb-bg)", borderRadius: 4 }}>
              {ks.length > 0 && <line x1={Math.min(100, ((sec - t0) / (t1 - t0)) * 100)} x2={Math.min(100, ((sec - t0) / (t1 - t0)) * 100)} y1={0} y2={10} stroke="var(--nb-fg)" strokeWidth={0.8} />}
              {ks.map(([t], i) => <rect key={i} data-testid="scope-key" style={{ cursor: "ew-resize" }} x={((t - t0) / (t1 - t0)) * 100 - 1.6} y={3} width={3.2} height={4} transform={`rotate(45 ${((t - t0) / (t1 - t0)) * 100} 5)`} fill={kindColor}
                onPointerDown={(e) => { const el = e.currentTarget as SVGRectElement; const svg = el.ownerSVGElement!; el.setPointerCapture(e.pointerId);
                  const move = (ev: PointerEvent) => { const r = svg.getBoundingClientRect(); const f = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)); onMoveKey?.(p.name, i, t0 + f * (t1 - t0)); };
                  const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); }; el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); }}><title>キーを左右にドラッグして時間を変える / drag to change the time</title></rect>)}
            </svg>}
          </div>;
        })}
      </div>}
      {chs > 0 && !lowMode && <div style={{ display: "flex", justifyContent: "space-between", fontSize: "var(--nb-font-section)", color: "var(--nb-muted)" }}><span>{(-(values.length - 1) / 44).toFixed(1)} s</span><span>{tr(`（${chs} ch、${pg * PAGE + 1}–${Math.min(chs, (pg + 1) * PAGE)} を表示）`, ` (${chs} ch, showing ${pg * PAGE + 1}–${Math.min(chs, (pg + 1) * PAGE)})`)}</span><span>now</span></div>}
    </div>
  );
}

type ScopeProps = Parameters<typeof ScopeOne>[0];
/** Timeline. One selected node: its waveform and parameters. Several selected nodes: one row per node (name, waveform, parameters), stacked; each row folds. */
export function Scope(p: ScopeProps & { rows?: ScopeRow[]; selectedCount?: number }) {
  useLang();
  const [folded, setFolded] = useState<Set<string>>(new Set());
  const rows = p.rows ?? [];
  if (rows.length < 2) return <ScopeOne {...p} />;
  return (
    <div data-testid="scope-multi" style={{ padding: "var(--nb-space-2) var(--nb-space-3)", color: "var(--nb-fg)", ...(p.fill ? { height: "100%", boxSizing: "border-box", overflow: "auto" } : {}) }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "var(--nb-font-body)", marginBottom: 4 }}>
        <b>{tr("タイムライン", "Timeline")} ({rows.length})</b>
        <span style={{ color: "var(--nb-muted)" }}>{(p.selectedCount ?? rows.length) > rows.length ? tr(`先頭 ${rows.length} 個を表示（${p.selectedCount} 個選択中）`, `showing the first ${rows.length} of ${p.selectedCount} selected`) : ""}</span>
      </div>
      {rows.map((r) => {
        const f = folded.has(r.id);
        return (
          <div key={r.id} data-testid="scope-row" style={{ borderTop: "var(--nb-border-w) solid var(--nb-line)", contentVisibility: "auto", containIntrinsicSize: f ? `auto ${layoutPx.rowFold}px` : `auto ${layoutPx.rowOpen}px` }}>
            <button aria-expanded={!f} title={f ? tr("開く", "Expand") : tr("たたむ", "Collapse")} onClick={() => setFolded((s) => { const n = new Set(s); if (n.has(r.id)) n.delete(r.id); else n.add(r.id); return n; })}
              style={{ display: "flex", gap: 6, alignItems: "center", width: "100%", background: "none", border: "none", color: "var(--nb-fg)", font: "inherit", fontWeight: 700, padding: "var(--nb-space-1) 0", cursor: "pointer", textAlign: "left" }}>
              <span aria-hidden>{f ? "▸" : "▾"}</span>{r.label}
            </button>
            {!f && <ScopeOne values={r.values} label={r.label} info={p.info} params={r.params} extra={r.extra} onSetParam={r.onSetParam} onMoveKey={r.onMoveKey} />}
          </div>
        );
      })}
    </div>
  );
}
