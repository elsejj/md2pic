export interface TemplateContext {
  page: number;
  total: number;
  title: string;
  date: string;
}

/**
 * Extracts the first ATX H1 heading (`# Title`) outside fenced code blocks,
 * stripping common inline markdown formatting. Falls back to "Untitled".
 */
export function extractDocumentTitle(markdown: string): string {
  const lines = markdown.split(/\r?\n/);
  let inFence = false;
  let fenceChar = "";

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    const fenceMatch = trimmed.match(/^(`{3,}|~{3,})/);
    if (fenceMatch && fenceMatch[1]) {
      const marker = fenceMatch[1][0] ?? "";
      if (!inFence) {
        inFence = true;
        fenceChar = marker;
      } else if (marker === fenceChar) {
        inFence = false;
        fenceChar = "";
      }
      continue;
    }

    if (inFence) continue;

    const h1Match = trimmed.match(/^#\s+(.+?)\s*#*$/);
    if (h1Match && h1Match[1]) {
      const cleaned = h1Match[1]
        .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
        .replace(/[`*_~]/g, "")
        .trim();
      if (cleaned.length > 0) {
        return cleaned;
      }
    }
  }

  return "Untitled";
}

export function formatCurrentDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function resolveTemplate(template: string, ctx: TemplateContext): string {
  if (!template) return "";
  return template
    .replaceAll("{page}", String(ctx.page))
    .replaceAll("{total}", String(ctx.total))
    .replaceAll("{title}", ctx.title)
    .replaceAll("{date}", ctx.date);
}
