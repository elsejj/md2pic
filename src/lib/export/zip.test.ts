import { describe, expect, test } from "bun:test";
import { unzipSync } from "fflate";
import { createZipBlob } from "./zip";

describe("ZIP archive builder", () => {
  test("creates a valid ZIP archive readable by fflate unzipSync", async () => {
    const payload1 = new Uint8Array([1, 2, 3, 4, 5]);
    const payload2 = new TextEncoder().encode("hello md2pic");

    const blob = createZipBlob([
      { name: "page-01.png", data: payload1 },
      { name: "page-02.png", data: payload2 },
    ]);

    expect(blob.type).toBe("application/zip");
    const zippedBytes = new Uint8Array(await blob.arrayBuffer());
    const unpacked = unzipSync(zippedBytes);

    expect(Object.keys(unpacked)).toEqual(["page-01.png", "page-02.png"]);
    expect(unpacked["page-01.png"]).toEqual(payload1);
    expect(unpacked["page-02.png"]).toEqual(payload2);
  });
});
