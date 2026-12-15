import { useEffect, useState } from "react";
import { tr, useLang } from "./i18n";
import { ToggleButton, ActionButton } from "./Controls";
import { panelSettingDefs, panelTitleOf, resetPanelPrefs, setPanelPref, usePanelPref } from "./panelPrefs";

export const PANEL_SETTINGS_EVENT = "nodebase:panel-settings";
export interface PanelSettingsRequest { kind: string; x: number; y: number }
/** Pop-up of one panel's settings (opened from the panel's ⋯ menu). Drawn over the UI (position: fixed), so nothing moves when it opens. Label left, control right. */
function Row({ panel, k, label }: { panel: string; k: string; label: string }) {
  const on = usePanelPref(panel, k);
  return <div style={{ display: "grid", gridTemplateColumns: "1fr auto", alignItems: "center", columnGap: "var(--nb-space-3)", minHeight: "var(--nb-ctl-h)" }}>
    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
    <ToggleButton testId={`panelpref-${panel}-${k}`} on={on} onToggle={() => setPanelPref(panel, k, !on)}>{on ? "ON" : "OFF"}</ToggleButton>
  </div>;
}
export function PanelSettings() {
  useLang();
  const [req, setReq] = useState<PanelSettingsRequest | null>(null);
  useEffect(() => { const f = (e: Event) => setReq((e as CustomEvent<PanelSettingsRequest>).detail); window.addEventListener(PANEL_SETTINGS_EVENT, f); return () => window.removeEventListener(PANEL_SETTINGS_EVENT, f); }, []);
  useEffect(() => { if (!req) return; const k = (e: KeyboardEvent) => { if (e.key === "Escape") setReq(null); }; const d = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest?.("[data-testid=panel-settings]")) setReq(null); }; window.addEventListener("keydown", k); window.addEventListener("pointerdown", d, true); return () => { window.removeEventListener("keydown", k); window.removeEventListener("pointerdown", d, true); }; }, [req]);
  if (!req) return null;
  const list = panelSettingDefs(req.kind); if (list.length === 0) return null;
  const t = panelTitleOf[req.kind]; const title = t ? tr(t[0], t[1]) : req.kind;
  const W = 260;
  return <div data-testid="panel-settings" role="dialog" aria-label={tr("パネルの設定", "Panel settings")} style={{ position: "fixed", zIndex: 50, left: Math.max(8, Math.min(req.x, window.innerWidth - W - 8)), top: Math.max(8, req.y), width: W, boxSizing: "border-box", padding: "var(--nb-space-3)", display: "flex", flexDirection: "column", gap: "var(--nb-space-1)", background: "var(--nb-panel)", color: "var(--nb-fg)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius)", boxShadow: "var(--nb-shadow)" }}>
    <div style={{ fontWeight: 700, color: "var(--nb-muted)", minHeight: "var(--nb-ctl-h)", display: "flex", alignItems: "center" }}>{title} · {tr("設定", "Settings")}</div>
    {list.map((d) => <Row key={d.key} panel={req.kind} k={d.key} label={tr(d.ja, d.en)} />)}
    <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "var(--nb-space-1)" }}><ActionButton testId="panelpref-reset" onClick={() => resetPanelPrefs(req.kind)}>{tr("既定に戻す", "Reset")}</ActionButton></div>
  </div>;
}
