import React, { useState } from "react";

/**
 * Drop a file onto the wrapped area to hand its path to the app (Electron: the preload's `nodebaseFile.pathOf`; in a plain browser there is no path and nothing happens).
 * `accept` filters by extension (lower case, with dot). The area gets a frame while a file is over it; nothing else changes (STAB1: the frame is an outline, no layout shift).
 */
export function FileDrop({ onPath, accept, children, testId }: { onPath(path: string): void; accept?: string[]; children: React.ReactNode; testId?: string }) {
  const [over, setOver] = useState(false);
  const ok = (f: File): boolean => !accept || accept.some((e) => f.name.toLowerCase().endsWith(e));
  return <div data-testid={testId} style={{ position: "relative", width: "100%", height: "100%", outline: over ? "var(--nb-border-w) dashed var(--nb-accent)" : "none", outlineOffset: "calc(var(--nb-border-w) * -2)" }}
    onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }}
    onDragLeave={() => setOver(false)}
    onDrop={(e) => { e.preventDefault(); setOver(false); const f = Array.from(e.dataTransfer.files).find(ok); const w = window as unknown as { nodebaseFile?: { pathOf?(f: File): string } }; const p = f && w.nodebaseFile?.pathOf?.(f); if (p) onPath(p); }}>
    {children}
  </div>;
}
