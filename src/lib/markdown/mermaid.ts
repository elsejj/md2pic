import mermaid from "mermaid";
import { getThemeMeta } from "@/constants/themes";
import type { ThemeId } from "@/types/config";

const SVG_CACHE = new Map<string, string>();
const MAX_CACHE_ENTRIES = 100;

let renderCounter = 0;
let activeThemeKey = "";

function setCache(key: string, svg: string): void {
  if (SVG_CACHE.size >= MAX_CACHE_ENTRIES && !SVG_CACHE.has(key)) {
    const oldest = SVG_CACHE.keys().next().value;
    if (oldest !== undefined) SVG_CACHE.delete(oldest);
  }
  SVG_CACHE.set(key, svg);
}

function ensureMermaidConfigured(themeId: ThemeId, accentColor?: string): string {
  const themeMeta = getThemeMeta(themeId);
  const effectiveAccent = accentColor || themeMeta.defaultAccent;
  const themeKey = `${themeId}:${effectiveAccent}`;

  if (activeThemeKey !== themeKey) {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "loose",
      theme: themeMeta.mermaidTheme,
      flowchart: {
        htmlLabels: false,
        useMaxWidth: true,
      },
      sequence: {
        useMaxWidth: true,
      },
      themeVariables: {
        ...themeMeta.mermaidVariables,
        primaryBorderColor: effectiveAccent,
      },
    });
    activeThemeKey = themeKey;
  }

  return themeKey;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function cleanupMermaidErrorNodes(): void {
  if (typeof document === "undefined") return;
  document.querySelectorAll('[id^="dmd2pic-mermaid-"]').forEach((node) => {
    node.remove();
  });
}

/**
 * Finds all `.md2pic-mermaid` placeholders inside `container` and replaces
 * them with rendered inline SVGs (or a styled syntax error box on failure).
 */
export async function renderMermaidDiagrams(
  container: HTMLElement,
  themeId: ThemeId,
  accentColor?: string,
): Promise<void> {
  const placeholders = Array.from(
    container.querySelectorAll<HTMLElement>(".md2pic-mermaid[data-mermaid-code]"),
  );
  if (placeholders.length === 0) return;

  const themeKey = ensureMermaidConfigured(themeId, accentColor);

  for (const el of placeholders) {
    const code = el.getAttribute("data-mermaid-code") ?? "";
    if (!code.trim()) continue;

    const cacheKey = `${themeKey}::${code}`;
    const cached = SVG_CACHE.get(cacheKey);
    if (cached) {
      el.innerHTML = cached;
      continue;
    }

    const diagramId = `md2pic-mermaid-${++renderCounter}`;
    try {
      const { svg } = await mermaid.render(diagramId, code);
      setCache(cacheKey, svg);
      el.innerHTML = svg;
    } catch (err) {
      cleanupMermaidErrorNodes();
      const message = err instanceof Error ? err.message : String(err);
      el.innerHTML = `<div class="md2pic-mermaid-error">Mermaid 语法解析失败:\n${escapeHtml(message)}</div>`;
    }
  }
}
