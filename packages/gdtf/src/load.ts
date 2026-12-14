import { unzipSync, strFromU8 } from "fflate";
import { parseGdtfXml } from "./parse";
import type { GdtfFixtureType } from "./types";

/** Read a .gdtf file (a zip) and parse its description.xml. */
export function loadGdtf(bytes: Uint8Array): GdtfFixtureType {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, { filter: (f) => f.name === "description.xml" });
  } catch (e) {
    throw new Error(`invalid GDTF zip: ${(e as Error).message}`);
  }
  const xml = files["description.xml"];
  if (!xml) throw new Error("invalid GDTF zip: description.xml not found");
  return parseGdtfXml(strFromU8(xml));
}
