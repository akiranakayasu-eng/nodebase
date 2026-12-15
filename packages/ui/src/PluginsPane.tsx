import { useContext, useEffect, useState } from "react";
import { dependentsOf, type Plugin, type PluginInfo } from "../../core/src";
import { ActionButton, ToggleButton } from "./Controls";
import { tr } from "./i18n";
import { HostInfoContext } from "./hostInfo";
import { pluginsOff, setPluginsOff } from "./pluginPrefs";

/** Preferences → Plugins: what is installed (name, version, what it adds, description), switch on / off (applies after a reload), what stops working, and how many nodes of this graph would be missing. */
export function PluginsPane() {
  const info = useContext(HostInfoContext); const [off, setOff] = useState<string[]>(pluginsOff()); const [loadedOff] = useState<string[]>(pluginsOff());
  useEffect(() => { const f = () => setOff(pluginsOff()); window.addEventListener("nodebase:plugins-changed", f); return () => window.removeEventListener("nodebase:plugins-changed", f); }, []);
  if (!info) return null;
  const { registry, graph } = info;
  const order = registry.pluginOrder.length ? registry.pluginOrder : [...registry.plugins.keys()];
  const list = order.map((id) => registry.plugins.get(id)).filter((x): x is PluginInfo => !!x);
  const asPlugins = list.map((p) => ({ id: p.id, version: p.version, requires: p.requires, required: p.required, register() {} }) as Plugin);
  const nameOf = (id: string) => registry.plugins.get(id)?.name ?? id;
  const used = (types: string[]) => graph.nodes.filter((n) => types.includes(n.type)).length;
  const changed = JSON.stringify([...off].sort()) !== JSON.stringify([...loadedOff].sort());
  const toggle = (p: PluginInfo) => { const isOff = off.includes(p.id); setPluginsOff(isOff ? off.filter((x) => x !== p.id) : [...off, p.id]); };
  return <div data-testid="plugins-pane" style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-2)", borderTop: "var(--nb-border-w) solid var(--nb-line)", paddingTop: "var(--nb-space-2)" }}>
    <b>{tr("プラグイン", "Plugins")}</b>
    {list.map((p) => {
      const isOff = off.includes(p.id) && !p.required; const dep = dependentsOf(asPlugins, p.id);
      const lost = [p, ...dep.map((d) => registry.plugins.get(d)).filter((x): x is PluginInfo => !!x)]; const missingNodes = used(lost.flatMap((x) => x.nodes));
      const state = p.reason === "requires" ? tr(`${(p.missing ?? []).map(nameOf).join("・")} が無効のため使えない`, `unavailable: ${(p.missing ?? []).map(nameOf).join(", ")} is off`) : "";
      return <div key={p.id} data-testid={`plugin-${p.id}`} data-enabled={p.enabled ? "1" : "0"} style={{ display: "grid", gridTemplateColumns: "1fr auto", columnGap: "var(--nb-space-3)", alignItems: "center", rowGap: 0 }}>
        <span style={{ display: "flex", alignItems: "baseline", gap: "var(--nb-space-2)", minWidth: 0 }}><span style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{p.name}</span><span style={{ color: "var(--nb-muted)", whiteSpace: "nowrap" }}>v{p.version}</span><span style={{ color: "var(--nb-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: "var(--nb-font-small)" }}>{tr(`ノード ${p.nodes.length}・パネル ${p.panels.length}`, `${p.nodes.length} nodes · ${p.panels.length} panels`)}</span></span>
        <ToggleButton testId={`plugin-toggle-${p.id}`} on={!isOff && p.reason !== "requires"} disabled={p.required} onToggle={() => toggle(p)} title={p.required ? tr("必須（オフにできない）", "Required (cannot be switched off)") : undefined}>{isOff || p.reason === "requires" ? "OFF" : "ON"}</ToggleButton>
        <span title={p.description} style={{ gridColumn: "1 / 3", color: "var(--nb-muted)", fontSize: "var(--nb-font-small)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minHeight: "1.2em" }}>{p.description || " "}{p.requires.length ? ` · ${tr("必要", "needs")}: ${p.requires.map(nameOf).join(", ")}` : ""}{state ? ` · ${state}` : ""}</span>
        {(dep.length > 0 || missingNodes > 0) && <span data-testid={`plugin-warn-${p.id}`} style={{ gridColumn: "1 / 3", color: "var(--nb-muted)", fontSize: "var(--nb-font-small)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", visibility: !isOff && p.enabled ? "visible" : "hidden" }}>{tr("オフにすると", "If switched off")}: {dep.length ? tr(`${dep.map(nameOf).join("・")} も使えなくなる`, `${dep.map(nameOf).join(", ")} stop working`) : ""}{dep.length && missingNodes ? " · " : ""}{missingNodes ? tr(`このグラフの ${missingNodes} 個のノードが無くなる`, `${missingNodes} node(s) of this graph would be missing`) : ""}</span>}
      </div>; })}
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--nb-space-3)", minHeight: "var(--nb-ctl-h)" }}>
      <span data-testid="plugins-reload-note" style={{ color: "var(--nb-muted)", visibility: changed ? "visible" : "hidden" }}>{tr("再読み込みで反映されます", "Applies after a reload")}</span>
      <ActionButton testId="plugins-reload" disabled={!changed} onClick={() => window.location.reload()}>{tr("再読み込み", "Reload")}</ActionButton>
    </div>
  </div>;
}
