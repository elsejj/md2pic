import { zipSync } from "fflate";

export interface ZipEntryInput {
  name: string;
  data: Uint8Array;
}

/**
 * Bundles rendered image buffers into a downloadable ZIP archive using store
 * mode (level 0) since PNG/JPEG/WebP files are already compressed.
 */
export function createZipBlob(entries: ZipEntryInput[]): Blob {
  const fileMap: Record<string, Uint8Array> = {};
  for (const entry of entries) {
    fileMap[entry.name] = entry.data;
  }
  const zipped = zipSync(fileMap, { level: 0 });
  return new Blob([zipped.slice()], { type: "application/zip" });
}
