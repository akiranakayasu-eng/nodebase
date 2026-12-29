// The Header's "Learn" entry moved to the OS menu (Help > "Learn: 1 Overview" / "2 Hands-on" / "3 Deep dive", one item per scenario of the app's auto demo).
// It appears only when the app has installed a demo (installAppDemo); nothing here reaches equipment: the demo itself is always a dry run.
import { useEffect, useState } from "react";
import { tr, useLang } from "./i18n";
import { registerCommand } from "./commands";
import type { InstalledDemo } from "./AppDemo";

type W = Window & { __nbDemo?: InstalledDemo };
const DEPTHS: { d: 1 | 2 | 3; ja: string; en: string }[] = [{ d: 1, ja: "1 俯瞰", en: "1 Overview" }, { d: 2, ja: "2 触れる", en: "2 Hands-on" }, { d: 3, ja: "3 細かい調整", en: "3 Deep dive" }];
/** Register the Learn commands of the installed demo; they follow the language and a demo installed later. */
export function useLearnCommands(): void {
  const lang = useLang(); const [demo, setDemo] = useState<InstalledDemo | undefined>(typeof window === "undefined" ? undefined : (window as W).__nbDemo);
  useEffect(() => { const f = () => setDemo((window as W).__nbDemo); window.addEventListener("nb-demo-installed", f); return () => window.removeEventListener("nb-demo-installed", f); }, []);
  useEffect(() => {
    if (!demo) return; const off: (() => void)[] = []; const l = (lang === "ja" ? "ja" : "en") as "ja" | "en";
    for (const x of DEPTHS) demo.list.forEach((s) => off.push(registerCommand({ id: `learn.${x.d}.${s.id}`, menu: "Help", group: 0, submenu: tr(`学ぶ: ${x.ja}`, `Learn: ${x.en}`), ja: s.title.ja || s.id, en: s.title.en || s.id, run: () => demo.start(s.id, { depth: x.d, lang: l }) })));
    return () => off.forEach((f) => f());
  }, [demo, lang]);
}
