export interface GdtfChannelFunction {
  name: string;
  attribute: string;
  dmxFrom: number; // in the channel's own resolution
  dmxTo: number;
  default: number;
  physicalFrom?: number;
  physicalTo?: number;
}

export interface GdtfChannel {
  /** 1-based offsets from the fixture's start address: [coarse] or [coarse, fine, ...]; empty for virtual channels */
  offsets: number[];
  bits: 8 | 16 | 24 | 32;
  geometry: string;
  attribute: string; // attribute of the first logical channel
  functions: GdtfChannelFunction[];
}

export interface GdtfMode {
  name: string;
  geometry: string;
  channels: GdtfChannel[];
}

export interface GdtfFixtureType {
  name: string;
  manufacturer: string;
  shortName: string;
  modes: GdtfMode[];
}
