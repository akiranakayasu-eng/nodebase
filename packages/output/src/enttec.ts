// ENTTEC DMX USB Pro（シリアル）の送信。シリアルポートは差し込み式（serialport を直接 import しない）。
// ENTTEC DMX USB Pro output over a serial port. The port is injected, so this file has no hard dependency on serialport.
export const ENTTEC_LABEL_OUTPUT_ONLY_DMX = 6;
export const ENTTEC_VENDOR_ID = "0403"; // FTDI

/** Frame for "Output Only Send DMX Packet Request" (label 6): 0x7E, 6, len LSB, len MSB, start code 0 + slots, 0xE7. 1..512 slots. */
export function buildEnttecFrame(slots: ArrayLike<number>): Uint8Array {
  const n = slots.length;
  if (n < 1 || n > 512) throw new RangeError(`slots length must be 1..512, got ${n}`);
  const len = n + 1;
  const buf = new Uint8Array(4 + len + 1); // 4 header + (start code + slots) + end byte
  buf[0] = 0x7e; buf[1] = ENTTEC_LABEL_OUTPUT_ONLY_DMX; buf[2] = len & 0xff; buf[3] = (len >> 8) & 0xff;
  buf[4] = 0; // start code
  for (let i = 0; i < n; i++) buf[5 + i] = (slots[i] ?? 0) & 0xff;
  buf[4 + len] = 0xe7;
  return buf;
}

/** The part of a serial port the sender needs. A real `serialport` port satisfies it through `openSerialPort`; tests inject a fake. */
export interface SerialLike {
  write(data: Uint8Array, cb?: (err?: Error | null) => void): void;
  close(cb?: (err?: Error | null) => void): void;
  on(event: "error" | "close", fn: (e?: Error) => void): void;
}
export type OpenSerial = (path: string) => Promise<SerialLike>;
export interface SerialPortInfo { path: string; manufacturer?: string; serialNumber?: string; vendorId?: string; productId?: string }

type SerialportModule = { SerialPort: { list(): Promise<SerialPortInfo[]>; new (o: { path: string; baudRate: number; autoOpen: boolean }): SerialLike & { open(cb: (e?: Error | null) => void): void } } };
async function loadSerialport(): Promise<SerialportModule> {
  const name = "serialport"; // 変数で渡す: 型・バンドラーに解決させない（アプリ側が入れる） / a variable so neither tsc nor a bundler resolves it
  try { return (await import(/* @vite-ignore */ name)) as unknown as SerialportModule; }
  catch { throw new Error("serialport is not installed (npm i serialport in the app that opens the port)"); }
}

/** Serial ports that look like an ENTTEC (FTDI vendor 0403). Pass `all: true` to list every port. */
export async function listEnttecPorts(opts: { all?: boolean; list?: () => Promise<SerialPortInfo[]> } = {}): Promise<SerialPortInfo[]> {
  const list = opts.list ?? (async () => (await loadSerialport()).SerialPort.list());
  const ports = await list();
  return opts.all ? ports : ports.filter((p) => (p.vendorId ?? "").toLowerCase() === ENTTEC_VENDOR_ID);
}

/** Open a real serial port through the `serialport` package (250000 baud is ignored by the FTDI USB Pro, which fixes DMX timing itself). */
export const openSerialPort: OpenSerial = async (path) => {
  const { SerialPort } = await loadSerialport();
  const port = new SerialPort({ path, baudRate: 250000, autoOpen: false });
  await new Promise<void>((res, rej) => port.open((e) => (e ? rej(e) : res())));
  return port;
};

export type EnttecState = "closed" | "opening" | "open" | "reconnecting";
export interface EnttecSender {
  readonly state: EnttecState;
  open(): Promise<void>;
  /** Send one DMX frame (1..512 slots). Returns false when the port is not open (the frame is dropped, never queued). */
  sendFrame(slots: ArrayLike<number>): boolean;
  /** Send an all-zero 512-slot frame (outputs go dark). Same as sendFrame, for the shutdown path. */
  blackout(): boolean;
  close(): Promise<void>;
}
export interface EnttecOptions {
  path: string;
  /** default openSerialPort; tests inject a fake */
  openPort?: OpenSerial;
  /** reconnect after an error or unplug: delays in ms, last one repeats. Default [250, 500, 1000, 2000, 5000]. Use [] to disable. */
  reconnectMs?: number[];
  onError?: (e: unknown) => void;
  onState?: (s: EnttecState) => void;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (t: unknown) => void;
}

export function createEnttecSender(o: EnttecOptions): EnttecSender {
  const openPort = o.openPort ?? openSerialPort;
  const delays = o.reconnectMs ?? [250, 500, 1000, 2000, 5000];
  const setT = o.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearT = o.clearTimer ?? ((t) => clearTimeout(t as ReturnType<typeof setTimeout>));
  let port: SerialLike | undefined; let state: EnttecState = "closed"; let wantOpen = false; let attempt = 0; let timer: unknown;
  const set = (s: EnttecState) => { if (state !== s) { state = s; o.onState?.(s); } };
  const lost = (e?: unknown) => {
    if (e) o.onError?.(e);
    port = undefined;
    if (!wantOpen) { set("closed"); return; }
    if (delays.length === 0) { set("closed"); return; }
    set("reconnecting");
    const ms = delays[Math.min(attempt, delays.length - 1)]; attempt++;
    clearT(timer); timer = setT(() => { void connect(); }, ms);
  };
  const connect = async () => {
    if (!wantOpen) return;
    try {
      const p = await openPort(o.path);
      if (!wantOpen) { p.close(); return; }
      p.on("error", (e) => { if (port === p) lost(e); });
      p.on("close", () => { if (port === p) lost(); });
      port = p; attempt = 0; set("open");
    } catch (e) { lost(e); }
  };
  return {
    get state() { return state; },
    async open() { wantOpen = true; if (state === "open" || state === "opening") return; set("opening"); await connect(); if (!port && delays.length === 0) throw new Error(`could not open ${o.path}`); },
    sendFrame(slots) {
      if (!port || state !== "open") return false;
      const frame = buildEnttecFrame(slots);
      port.write(frame, (e) => { if (e) lost(e); });
      return true;
    },
    blackout() { return this.sendFrame(new Uint8Array(512)); },
    async close() { wantOpen = false; clearT(timer); const p = port; port = undefined; set("closed"); if (p) await new Promise<void>((r) => p.close(() => r())); },
  };
}
