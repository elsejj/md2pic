import { snapdom } from "@zumer/snapdom";
import { getThemeMeta } from "@/constants/themes";
import { injectPngDpi } from "@/lib/export/pngDpi";
import type { AppConfig, ExportFormat } from "@/types/config";

function createUnscaledExportNode(pageEl: HTMLElement): {
  host: HTMLElement;
  target: HTMLElement;
  cleanup: () => void;
} {
  const host = document.createElement("div");
  host.style.position = "fixed";
  host.style.left = "-99999px";
  host.style.top = "0";
  host.style.pointerEvents = "none";
  host.style.zIndex = "-1";
  host.style.margin = "0";
  host.style.padding = "0";

  const target = pageEl.cloneNode(true) as HTMLElement;
  target.style.transform = "none";
  target.style.boxShadow = "none";
  host.appendChild(target);
  document.body.appendChild(host);

  return {
    host,
    target,
    cleanup: () => {
      host.remove();
    },
  };
}

export async function renderPageToBlob(
  pageEl: HTMLElement,
  config: AppConfig,
  overrideFormat?: ExportFormat,
): Promise<Blob> {
  const format = overrideFormat ?? config.exportFormat;
  const themeMeta = getThemeMeta(config.themeId);
  const scale = Math.max(0.5, config.dpi / 96);

  const { target, cleanup } = createUnscaledExportNode(pageEl);

  try {
    // Yield a frame so cloned DOM and SVGs settle before capture
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    const capture = await snapdom(target, {
      scale,
      dpr: 1,
      embedFonts: true,
      backgroundColor: themeMeta.pageBg,
      cache: "disabled",
    });

    const blob = await capture.toBlob({
      format,
      quality: format === "png" ? undefined : 0.94,
    });

    if (format === "png" && config.writePngDpi) {
      const buffer = await blob.arrayBuffer();
      const withDpi = injectPngDpi(new Uint8Array(buffer), config.dpi);
      return new Blob([withDpi.slice()], { type: "image/png" });
    }

    return blob;
  } finally {
    cleanup();
  }
}

export function getExtensionForFormat(format: ExportFormat): string {
  return format === "jpeg" ? "jpg" : format;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function copyPageToClipboard(
  pageEl: HTMLElement,
  config: AppConfig,
): Promise<void> {
  if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
    throw new Error("当前浏览器环境不支持剪贴板写入图片");
  }
  // Clipboard API reliably accepts image/png across browsers
  const pngBlob = await renderPageToBlob(pageEl, config, "png");
  await navigator.clipboard.write([
    new ClipboardItem({
      "image/png": pngBlob,
    }),
  ]);
}
