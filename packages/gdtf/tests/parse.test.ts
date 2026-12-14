import { describe, it, expect } from "vitest";
import { zipSync, strToU8 } from "fflate";
import { parseGdtfXml, loadGdtf, attributeNames, channelFor } from "../src/index";

const wrap = (modes: string) =>
  `<?xml version="1.0"?><GDTF DataVersion="1.1"><FixtureType Name="Test" Manufacturer="ACME" ShortName="T"><DMXModes>${modes}</DMXModes></FixtureType></GDTF>`;
const ch = (attr: string, offset: string, extra = "") =>
  `<DMXChannel Offset="${offset}" Geometry="Body"><LogicalChannel Attribute="${attr}"><ChannelFunction Name="${attr}" Attribute="${attr}" DMXFrom="0/1" Default="0/1" PhysicalFrom="0" PhysicalTo="1"/>${extra}</LogicalChannel></DMXChannel>`;

const minimal = wrap(`<DMXMode Name="Mode 1" Geometry="Body"><DMXChannels>${ch("Dimmer", "1")}</DMXChannels></DMXMode>`);
const full = wrap(
  `<DMXMode Name="Standard" Geometry="Body"><DMXChannels>${ch("Pan", "1,2")}${ch("Tilt", "3,4")}${ch("Dimmer", "5")}${ch("ColorAdd_R", "6")}${ch("ColorAdd_G", "7")}${ch("ColorAdd_B", "8")}</DMXChannels></DMXMode>` +
    `<DMXMode Name="Basic" Geometry="Body"><DMXChannels>${ch("Dimmer", "1")}</DMXChannels></DMXMode>`,
);

describe("parseGdtfXml", () => {
  it("parses a minimal dimmer-only fixture", () => {
    const f = parseGdtfXml(minimal);
    expect(f.name).toBe("Test");
    expect(f.manufacturer).toBe("ACME");
    expect(f.modes).toHaveLength(1);
    const c = f.modes[0]!.channels[0]!;
    expect(c.offsets).toEqual([1]);
    expect(c.bits).toBe(8);
    expect(c.attribute).toBe("Dimmer");
    expect(c.functions[0]!.dmxTo).toBe(255);
  });
  it("handles 16-bit pan/tilt and RGB offsets", () => {
    const m = parseGdtfXml(full).modes[0]!;
    expect(channelFor(m, "Pan")).toMatchObject({ offsets: [1, 2], bits: 16 });
    expect(channelFor(m, "Tilt")).toMatchObject({ offsets: [3, 4], bits: 16 });
    expect(channelFor(m, "Dimmer")).toMatchObject({ offsets: [5], bits: 8 });
    expect(channelFor(m, "ColorAdd_B")).toMatchObject({ offsets: [8] });
    expect(attributeNames(m)).toEqual(["Pan", "Tilt", "Dimmer", "ColorAdd_R", "ColorAdd_G", "ColorAdd_B"]);
    expect(channelFor(m, "Zoom")).toBeUndefined();
  });
  it("offers several DMX modes", () => {
    const f = parseGdtfXml(full);
    expect(f.modes.map((m) => m.name)).toEqual(["Standard", "Basic"]);
  });
  it("throws on broken XML", () => {
    expect(() => parseGdtfXml("<GDTF><FixtureType")).toThrow();
    expect(() => parseGdtfXml("<foo/>")).toThrow();
  });
});

describe("loadGdtf", () => {
  it("reads description.xml from a zip", () => {
    const zip = zipSync({ "description.xml": strToU8(full) });
    expect(loadGdtf(zip).modes).toHaveLength(2);
  });
  it("rejects a zip without description.xml", () => {
    expect(() => loadGdtf(zipSync({ "other.txt": strToU8("x") }))).toThrow();
  });
});
