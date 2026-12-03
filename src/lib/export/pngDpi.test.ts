import { describe, expect, test } from "bun:test";
import { crc32, injectPngDpi } from "./pngDpi";

function makeMinimalPng(extraChunk?: Uint8Array): Uint8Array {
  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  // Minimal 13-byte IHDR chunk
  const ihdr = new Uint8Array(25);
  const iv = new DataView(ihdr.buffer);
  iv.setUint32(0, 13, false);
  ihdr.set([0x49, 0x48, 0x44, 0x52], 4); // IHDR
  iv.setUint32(8, 1, false); // width=1
  iv.setUint32(12, 1, false); // height=1
  ihdr[16] = 8; // bit depth
  ihdr[17] = 6; // RGBA
  iv.setUint32(21, crc32(ihdr.subarray(4, 21)), false);

  // IEND chunk (0 bytes)
  const iend = new Uint8Array(12);
  iend.set([0x49, 0x45, 0x4e, 0x44], 4);
  new DataView(iend.buffer).setUint32(8, crc32(iend.subarray(4, 8)), false);

  const parts = extraChunk ? [sig, ihdr, extraChunk, iend] : [sig, ihdr, iend];
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

describe("PNG pHYs DPI injector", () => {
  test("inserts pHYs chunk with accurate pixels-per-meter and valid CRC32", () => {
    const png = makeMinimalPng();
    const result = injectPngDpi(png, 300);

    // Signature (8) + IHDR (25) + pHYs (21) + IEND (12) = 66
    expect(result.length).toBe(66);

    const view = new DataView(result.buffer);
    const chunkLen = view.getUint32(33, false);
    const chunkType = String.fromCharCode(...result.subarray(37, 41));
    const xPpm = view.getUint32(41, false);
    const yPpm = view.getUint32(45, false);
    const unit = result[49];
    const storedCrc = view.getUint32(50, false);

    expect(chunkLen).toBe(9);
    expect(chunkType).toBe("pHYs");
    expect(xPpm).toBe(Math.round(300 / 0.0254));
    expect(yPpm).toBe(Math.round(300 / 0.0254));
    expect(unit).toBe(1);
    expect(storedCrc).toBe(crc32(result.subarray(37, 50)));
  });

  test("replaces existing pHYs chunk instead of duplicating", () => {
    const first = injectPngDpi(makeMinimalPng(), 96);
    const second = injectPngDpi(first, 192);

    expect(second.length).toBe(66);
    const view = new DataView(second.buffer);
    expect(view.getUint32(41, false)).toBe(Math.round(192 / 0.0254));
  });
});
