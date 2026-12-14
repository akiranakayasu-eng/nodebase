import { XMLParser } from "fast-xml-parser";
import type { GdtfChannel, GdtfChannelFunction, GdtfFixtureType, GdtfMode } from "./types";

const ARRAY_TAGS = new Set(["DMXMode", "DMXChannel", "LogicalChannel", "ChannelFunction"]);

function arr<T>(v: T | T[] | undefined): T[] {
  return v === undefined ? [] : Array.isArray(v) ? v : [v];
}

/** "value/bytes" (e.g. "128/1") -> number in that resolution. */
function dmxValue(s: unknown): number {
  const str = String(s ?? "0/1");
  const v = Number(str.split("/")[0]);
  return Number.isFinite(v) ? v : 0;
}

function parseOffsets(s: unknown): number[] {
  const str = String(s ?? "").trim();
  if (str === "" || str === "None") return [];
  return str.split(",").map((x) => Number(x.trim())).filter((n) => Number.isFinite(n) && n > 0);
}

export function parseGdtfXml(xml: string): GdtfFixtureType {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    isArray: (name) => ARRAY_TAGS.has(name),
  });
  let doc: any;
  try {
    doc = parser.parse(xml);
  } catch (e) {
    throw new Error(`invalid GDTF XML: ${(e as Error).message}`);
  }
  const ft = doc?.GDTF?.FixtureType;
  if (!ft) throw new Error("invalid GDTF XML: no GDTF/FixtureType element");

  const modes: GdtfMode[] = arr<any>(ft.DMXModes?.DMXMode).map((m) => ({
    name: String(m["@_Name"] ?? ""),
    geometry: String(m["@_Geometry"] ?? ""),
    channels: arr<any>(m.DMXChannels?.DMXChannel).map((c): GdtfChannel => {
      const offsets = parseOffsets(c["@_Offset"]);
      const logical = arr<any>(c.LogicalChannel);
      const functions: GdtfChannelFunction[] = [];
      for (const l of logical) {
        for (const f of arr<any>(l.ChannelFunction)) {
          const fn: GdtfChannelFunction = {
            name: String(f["@_Name"] ?? ""),
            attribute: String(f["@_Attribute"] ?? l["@_Attribute"] ?? ""),
            dmxFrom: dmxValue(f["@_DMXFrom"]),
            dmxTo: 0,
            default: dmxValue(f["@_Default"]),
          };
          if (f["@_PhysicalFrom"] !== undefined) fn.physicalFrom = Number(f["@_PhysicalFrom"]);
          if (f["@_PhysicalTo"] !== undefined) fn.physicalTo = Number(f["@_PhysicalTo"]);
          functions.push(fn);
        }
      }
      const bits = (Math.min(Math.max(offsets.length, 1), 4) * 8) as 8 | 16 | 24 | 32;
      const max = 2 ** bits - 1;
      // DMXTo of a function = next function's DMXFrom - 1; the last one reaches the channel maximum.
      functions.forEach((fn, i) => {
        fn.dmxTo = i + 1 < functions.length ? Math.max(functions[i + 1]!.dmxFrom - 1, fn.dmxFrom) : max;
      });
      return {
        offsets,
        bits,
        geometry: String(c["@_Geometry"] ?? ""),
        attribute: String(logical[0]?.["@_Attribute"] ?? functions[0]?.attribute ?? ""),
        functions,
      };
    }),
  }));

  return {
    name: String(ft["@_Name"] ?? ""),
    manufacturer: String(ft["@_Manufacturer"] ?? ""),
    shortName: String(ft["@_ShortName"] ?? ""),
    modes,
  };
}
