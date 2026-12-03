const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    const byte = bytes[i] ?? 0;
    const entry = CRC32_TABLE[(crc ^ byte) & 0xff] ?? 0;
    crc = entry ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildPhysChunk(dpi: number): Uint8Array {
  const ppm = Math.max(1, Math.round(dpi / 0.0254));
  // 4 (length) + 4 ("pHYs") + 9 (data) + 4 (crc) = 21 bytes
  const chunk = new Uint8Array(21);
  const view = new DataView(chunk.buffer);

  view.setUint32(0, 9, false); // chunk data length
  // "pHYs"
  chunk[4] = 0x70;
  chunk[5] = 0x48;
  chunk[6] = 0x59;
  chunk[7] = 0x73;
  // X pixels per unit, Y pixels per unit, unit specifier = 1 (meter)
  view.setUint32(8, ppm, false);
  view.setUint32(12, ppm, false);
  chunk[16] = 1;

  const crc = crc32(chunk.subarray(4, 17));
  view.setUint32(17, crc, false);

  return chunk;
}

/**
 * Injects (or replaces) the `pHYs` metadata chunk in a PNG byte stream so
 * viewers and print tools read the exact intended DPI.
 */
export function injectPngDpi(pngBytes: Uint8Array, dpi: number): Uint8Array {
  if (pngBytes.length < 33) {
    return pngBytes;
  }

  for (let i = 0; i < PNG_SIGNATURE.length; i++) {
    if (pngBytes[i] !== PNG_SIGNATURE[i]) {
      return pngBytes;
    }
  }

  const physChunk = buildPhysChunk(dpi);
  const view = new DataView(
    pngBytes.buffer,
    pngBytes.byteOffset,
    pngBytes.byteLength,
  );

  const chunks: Uint8Array[] = [pngBytes.subarray(0, 8)];
  let offset = 8;
  let physInserted = false;

  while (offset + 12 <= pngBytes.length) {
    const length = view.getUint32(offset, false);
    const totalChunkLen = 12 + length;
    if (offset + totalChunkLen > pngBytes.length) {
      return pngBytes;
    }

    const type = String.fromCharCode(
      pngBytes[offset + 4] ?? 0,
      pngBytes[offset + 5] ?? 0,
      pngBytes[offset + 6] ?? 0,
      pngBytes[offset + 7] ?? 0,
    );

    if (type !== "pHYs") {
      chunks.push(pngBytes.subarray(offset, offset + totalChunkLen));
    }

    if (type === "IHDR" && !physInserted) {
      chunks.push(physChunk);
      physInserted = true;
    }

    offset += totalChunkLen;
  }

  if (!physInserted) {
    return pngBytes;
  }

  const totalSize = chunks.reduce((acc, c) => acc + c.length, 0);
  const output = new Uint8Array(totalSize);
  let cursor = 0;
  for (const part of chunks) {
    output.set(part, cursor);
    cursor += part.length;
  }

  return output;
}
