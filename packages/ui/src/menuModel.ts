// The host's (Electron main) check of the OS-menu model that the renderer sends: shape, sizes, and every field a menu needs, `submenu` included (a command's submenu name makes a nested menu).
// Pure and free of React so a main process can import it by path (apps/shell/src/main.ts); apps with their own main reuse it instead of copying the list of fields.
export interface MenuModelEntry { id: string; menu: string; group: number; submenu?: string; label: string; accelerator?: string; enabled: boolean; checked: boolean }
export function sanitizeMenuModel(m: unknown): MenuModelEntry[] | null {
  if (!Array.isArray(m) || m.length > 400) return null;
  return m.filter((c) => c && typeof c.id === "string" && typeof c.menu === "string" && typeof c.label === "string").map((c) => ({
    id: c.id.slice(0, 80), menu: c.menu.slice(0, 40), group: Number(c.group) || 0, label: c.label.slice(0, 120),
    ...(typeof c.submenu === "string" && c.submenu ? { submenu: c.submenu.slice(0, 80) } : {}),
    ...(typeof c.accelerator === "string" ? { accelerator: c.accelerator.slice(0, 40) } : {}),
    enabled: c.enabled !== false, checked: !!c.checked }));
}
