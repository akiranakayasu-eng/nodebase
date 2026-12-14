import type { GdtfMode } from "../../gdtf/src/types";

const fn = (attribute: string, def = 0) => ({ name: attribute, attribute, dmxFrom: 0, dmxTo: 255, default: def });
const ch = (attribute: string, offsets: number[], def = 0): GdtfMode["channels"][number] => ({
  offsets, bits: (offsets.length * 8) as 8 | 16, geometry: "Body", attribute, functions: [fn(attribute, def)],
});

/** A small built-in fixture (dimmer + RGB), used by the demo graph and tests until real GDTF files are loaded. */
export const sampleRgbMode: GdtfMode = {
  name: "RGB 4ch", geometry: "Body",
  channels: [ch("Dimmer", [1]), ch("ColorAdd_R", [2]), ch("ColorAdd_G", [3]), ch("ColorAdd_B", [4])],
};
