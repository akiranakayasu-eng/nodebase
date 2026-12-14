import { describe, it, expect } from "vitest";
import { zipSync, strToU8 } from "fflate";
import { addGdtf, createLightingPlugin } from "../src/index";
import { Registry } from "../../core/src";

const xml = `<?xml version="1.0"?><GDTF DataVersion="1.1"><FixtureType Name="Spot 1" Manufacturer="ACME Co" ShortName="S"><DMXModes>
<DMXMode Name="Basic" Geometry="B"><DMXChannels>
<DMXChannel Offset="1" Geometry="B"><LogicalChannel Attribute="Dimmer"><ChannelFunction Name="Dimmer" Attribute="Dimmer" DMXFrom="0/1" Default="0/1"/></LogicalChannel></DMXChannel>
</DMXChannels></DMXMode>
<DMXMode Name="Extended" Geometry="B"><DMXChannels>
<DMXChannel Offset="1" Geometry="B"><LogicalChannel Attribute="Dimmer"><ChannelFunction Name="Dimmer" Attribute="Dimmer" DMXFrom="0/1" Default="0/1"/></LogicalChannel></DMXChannel>
<DMXChannel Offset="2,3" Geometry="B"><LogicalChannel Attribute="Pan"><ChannelFunction Name="Pan" Attribute="Pan" DMXFrom="0/1" Default="32768/2"/></LogicalChannel></DMXChannel>
</DMXChannels></DMXMode></DMXModes></FixtureType></GDTF>`;
const file = () => zipSync({ "description.xml": strToU8(xml) });

describe("addGdtf", () => {
  it("registers one node type per DMX mode with ports from its attributes", () => {
    const host = new Registry();
    const names = addGdtf(host, file());
    expect(names).toEqual(["lighting.fixture.acme-co.spot-1.basic", "lighting.fixture.acme-co.spot-1.extended"]);
    const ext = host.nodeTypes.get(names[1]!)!;
    expect(ext.inputs({}).map((p) => p.name)).toEqual(["Dimmer", "Pan"]);
  });
  it("is safe to load the same file twice", () => {
    const host = new Registry();
    addGdtf(host, file());
    expect(addGdtf(host, file())).toHaveLength(2);
  });
  it("throws on a file that is not a GDTF", () => {
    expect(() => addGdtf(new Registry(), Uint8Array.of(1, 2, 3))).toThrow();
  });
  it("is offered as a panel by the plugin", () => {
    const host = new Registry(); host.use(createLightingPlugin());
    expect(host.panels.has("lighting.fixtures")).toBe(true);
  });
});
