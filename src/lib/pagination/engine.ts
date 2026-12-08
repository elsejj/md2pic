import { getFontCssFamily } from "@/constants/presets";
import { getThemeMeta } from "@/constants/themes";
import {
  resolveLocalImagesInContainer,
  type LocalFileSource,
} from "@/lib/localFiles";
import { renderMermaidDiagrams } from "@/lib/markdown/mermaid";
import { formatCurrentDate, resolveTemplate } from "@/lib/markdown/metadata";
import { splitOversizedElement } from "@/lib/pagination/splitters";
import type { AppConfig, PaginatedPage } from "@/types/config";

export interface PaginationResult {
  pages: PaginatedPage[];
  corsIssues: string[];
  localImageIssues: string[];
}

const HEADING_TAGS = new Set(["H1", "H2", "H3", "H4", "H5", "H6"]);

function isHeadingElement(el: Element): boolean {
  return HEADING_TAGS.has(el.tagName);
}

function hasNonHeadingChild(container: HTMLElement): boolean {
  for (const child of Array.from(container.children)) {
    if (!isHeadingElement(child)) return true;
  }
  return false;
}

function applyStageStyles(
  stage: HTMLElement,
  config: AppConfig,
): void {
  const themeMeta = getThemeMeta(config.themeId);
  const accent = config.typography.accentColor || themeMeta.defaultAccent;
  const codeClass =
    themeMeta.codeTheme === "dark" ? "md2pic-code-dark" : "md2pic-code-light";

  stage.className = `md2pic-page md2pic-theme-${config.themeId} ${codeClass}`;
  stage.style.width = `${config.width}px`;
  stage.style.height = "auto";
  stage.style.padding = `${config.margins.top}px ${config.margins.right}px ${config.margins.bottom}px ${config.margins.left}px`;
  stage.style.setProperty("--md-font-family", getFontCssFamily(config.typography.fontFamily));
  stage.style.setProperty("--md-font-size", `${config.typography.fontSize}px`);
  stage.style.setProperty("--md-line-height", String(config.typography.lineHeight));
  stage.style.setProperty("--md-accent", accent);
}

/**
 * Waits for web fonts (`document.fonts.ready`) and all images inside `container`
 * (with timeout). If an external image fails under `crossOrigin="anonymous"`,
 * retries once without `crossOrigin` for preview visibility and records its URL
 * in `corsIssues` so export warnings can inform the user.
 */
async function waitForAssetsReady(
  container: HTMLElement,
  timeoutMs = 4000,
): Promise<string[]> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ]);
    } catch {
      // Ignore font readiness errors
    }
  }

  const images = Array.from(container.querySelectorAll<HTMLImageElement>("img"));
  if (images.length === 0) return [];

  const corsIssues: string[] = [];

  await Promise.all(
    images.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete && img.naturalWidth > 0) {
            resolve();
            return;
          }

          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve();
          };

          const timer = setTimeout(finish, timeoutMs);

          img.addEventListener("load", finish, { once: true });
          img.addEventListener(
            "error",
            () => {
              const hadCors = img.hasAttribute("crossorigin");
              const src = img.getAttribute("src") ?? "";
              if (hadCors && /^https?:\/\//i.test(src)) {
                corsIssues.push(src);
                img.removeAttribute("crossorigin");
                img.src = src;
                img.addEventListener("load", finish, { once: true });
                img.addEventListener("error", finish, { once: true });
                return;
              }
              finish();
            },
            { once: true },
          );
        }),
    ),
  );

  return Array.from(new Set(corsIssues));
}

function buildHeaderFooterElement(
  kind: "header" | "footer",
  config: AppConfig,
  title: string,
): HTMLElement | null {
  const slots = kind === "header" ? config.header : config.footer;
  if (!slots.enabled) return null;

  const hasText =
    slots.left.trim().length > 0 ||
    slots.center.trim().length > 0 ||
    slots.right.trim().length > 0;
  if (!hasText && !slots.showDivider) return null;

  const el = document.createElement("div");
  el.className = `md2pic-${kind}${slots.showDivider ? " has-divider" : ""}`;

  const ctx = {
    page: 1,
    total: 99,
    title,
    date: formatCurrentDate(),
  };

  const left = document.createElement("div");
  left.className = "md2pic-slot-left";
  left.textContent = resolveTemplate(slots.left, ctx) || "\u00a0";

  const center = document.createElement("div");
  center.className = "md2pic-slot-center";
  center.textContent = resolveTemplate(slots.center, ctx);

  const right = document.createElement("div");
  right.className = "md2pic-slot-right";
  right.textContent = resolveTemplate(slots.right, ctx) || "\u00a0";

  el.append(left, center, right);
  return el;
}

function measureChromeHeights(
  stage: HTMLElement,
  config: AppConfig,
  isFirstPage: boolean,
  title: string,
): { headerHeight: number; footerHeight: number } {
  if (isFirstPage && config.hideHeaderFooterOnFirstPage) {
    return { headerHeight: 0, footerHeight: 0 };
  }

  stage.innerHTML = "";
  const headerEl = buildHeaderFooterElement("header", config, title);
  const footerEl = buildHeaderFooterElement("footer", config, title);

  if (headerEl) stage.appendChild(headerEl);
  if (footerEl) stage.appendChild(footerEl);

  let headerHeight = 0;
  let footerHeight = 0;

  if (headerEl) {
    const cs = getComputedStyle(headerEl);
    headerHeight =
      headerEl.getBoundingClientRect().height +
      parseFloat(cs.marginBottom || "0");
  }
  if (footerEl) {
    const cs = getComputedStyle(footerEl);
    // Use padding + content height + minimal breathing gap above footer
    footerHeight =
      footerEl.getBoundingClientRect().height +
      Math.max(10, parseFloat(cs.marginTop || "0") || 10);
  }

  stage.innerHTML = "";
  return { headerHeight, footerHeight };
}

function getAvailableHeight(
  config: AppConfig,
  headerHeight: number,
  footerHeight: number,
): number {
  return Math.max(
    80,
    Math.floor(
      config.height -
        config.margins.top -
        config.margins.bottom -
        headerHeight -
        footerHeight -
        2,
    ),
  );
}

/**
 * Renders HTML inside an offscreen measurement stage, waits for Mermaid & images,
 * and splits top-level blocks into height-matched pages that never overflow.
 */
export async function paginateDocument(options: {
  html: string;
  config: AppConfig;
  title: string;
  stage: HTMLElement;
  localSource?: LocalFileSource | null;
}): Promise<PaginationResult> {
  const { html, config, title, stage, localSource } = options;

  applyStageStyles(stage, config);

  const contentWidth = Math.max(
    120,
    config.width - config.margins.left - config.margins.right,
  );

  // 1. Mount rendered HTML into staging container to render Mermaid & wait assets
  stage.innerHTML = "";
  const sourceWrap = document.createElement("div");
  sourceWrap.className = "md2pic-content";
  sourceWrap.style.width = `${contentWidth}px`;
  sourceWrap.innerHTML = html;
  stage.appendChild(sourceWrap);

  const themeMeta = getThemeMeta(config.themeId);
  const effectiveAccent = config.typography.accentColor || themeMeta.defaultAccent;
  await renderMermaidDiagrams(sourceWrap, config.themeId, effectiveAccent);
  const localImageIssues = await resolveLocalImagesInContainer(
    sourceWrap,
    localSource ?? null,
  );
  const corsIssues = await waitForAssetsReady(sourceWrap);

  // Collect rendered top-level elements before clearing stage for chrome measurement
  const initialNodes = Array.from(sourceWrap.children).filter(
    (node): node is HTMLElement => node instanceof HTMLElement,
  );

  // 2. Long-image mode: single page, natural content height
  if (config.paginationMode === "long") {
    const measuredHeight = Math.ceil(sourceWrap.scrollHeight);
    const fullHtml = sourceWrap.innerHTML;
    stage.innerHTML = "";
    return {
      pages: [
        {
          index: 0,
          html: fullHtml,
          contentHeight: measuredHeight,
          availableHeight: measuredHeight,
        },
      ],
      corsIssues,
      localImageIssues,
    };
  }

  // 3. Paginated mode: measure chrome for page 0 and subsequent pages
  const firstChrome = measureChromeHeights(stage, config, true, title);
  const restChrome = measureChromeHeights(stage, config, false, title);

  const availHFirst = getAvailableHeight(
    config,
    firstChrome.headerHeight,
    firstChrome.footerHeight,
  );
  const availHRest = getAvailableHeight(
    config,
    restChrome.headerHeight,
    restChrome.footerHeight,
  );

  stage.innerHTML = "";
  const scratch = document.createElement("div");
  scratch.className = "md2pic-content";
  scratch.style.width = `${contentWidth}px`;
  stage.appendChild(scratch);

  const pages: PaginatedPage[] = [];
  const queue: HTMLElement[] = initialNodes;

  const getCurrentAvailH = () => (pages.length === 0 ? availHFirst : availHRest);

  const flushScratch = (overflowWarning = false) => {
    const availH = getCurrentAvailH();
    const contentHeight = Math.ceil(scratch.scrollHeight);
    pages.push({
      index: pages.length,
      html: scratch.innerHTML,
      contentHeight,
      availableHeight: availH,
      hasOverflowWarning: overflowWarning || contentHeight > availH + 1,
    });
    scratch.innerHTML = "";
  };

  while (queue.length > 0) {
    const node = queue.shift()!;

    // Explicit manual pagebreak
    if (node.dataset.pagebreak === "true") {
      if (scratch.children.length > 0) {
        flushScratch();
      }
      continue;
    }

    const availH = getCurrentAvailH();
    scratch.appendChild(node);
    const fits = scratch.scrollHeight <= availH + 0.5;

    if (fits) {
      // Orphan heading guard: keep a heading attached to its following body block
      if (isHeadingElement(node) && hasNonHeadingChild(scratch)) {
        const followingHeadings: HTMLElement[] = [];
        let firstBody: HTMLElement | null = null;

        for (const candidate of queue) {
          if (candidate.dataset.pagebreak === "true") break;
          if (isHeadingElement(candidate)) {
            followingHeadings.push(candidate);
          } else {
            firstBody = candidate;
            break;
          }
        }

        if (firstBody) {
          const testClones = [...followingHeadings, firstBody].map(
            (el) => el.cloneNode(true) as HTMLElement,
          );
          for (const clone of testClones) {
            scratch.appendChild(clone);
          }
          const pairedFits = scratch.scrollHeight <= availH + 0.5;
          for (const clone of testClones) {
            scratch.removeChild(clone);
          }

          if (!pairedFits) {
            scratch.removeChild(node);
            flushScratch();
            queue.unshift(node);
            continue;
          }
        }
      }
      continue;
    }

    // Did not fit
    scratch.removeChild(node);

    if (scratch.children.length > 0 && hasNonHeadingChild(scratch)) {
      // Current page already has body content -> close current page and retry on next page
      flushScratch();
      queue.unshift(node);
      continue;
    }

    if (scratch.children.length > 0 && !hasNonHeadingChild(scratch)) {
      // Current page holds only heading(s): split oversized body inside remaining space
      const remainingH = Math.floor(availH - scratch.scrollHeight - 8);
      if (remainingH >= 120) {
        const probe = document.createElement("div");
        probe.className = "md2pic-content";
        probe.style.width = `${contentWidth}px`;
        stage.appendChild(probe);

        try {
          const { chunks, scaledOverflow } = splitOversizedElement(
            node,
            probe,
            remainingH,
            contentWidth,
          );

          if (chunks.length > 0) {
            const firstChunk = chunks[0]!;
            scratch.appendChild(firstChunk);
            const combinedFits = scratch.scrollHeight <= availH + 0.5;
            if (combinedFits) {
              chunks.shift();
              flushScratch(scaledOverflow);
              if (chunks.length > 0) {
                queue.unshift(...chunks);
              }
              continue;
            }
            scratch.removeChild(firstChunk);
          }
        } finally {
          probe.remove();
        }
      }

      // Fallback: flush heading(s) and retry node on a clean page
      flushScratch();
      queue.unshift(node);
      continue;
    }

    // Empty page yet single block exceeds availH -> split or adaptively scale
    const { chunks, scaledOverflow } = splitOversizedElement(
      node,
      scratch,
      availH,
      contentWidth,
    );

    if (chunks.length > 0) {
      const firstChunk = chunks.shift()!;
      scratch.appendChild(firstChunk);
      flushScratch(scaledOverflow);
      if (chunks.length > 0) {
        queue.unshift(...chunks);
      }
    }
  }

  if (scratch.children.length > 0) {
    flushScratch();
  }

  if (pages.length === 0) {
    pages.push({
      index: 0,
      html: "",
      contentHeight: 0,
      availableHeight: availHFirst,
    });
  }

  stage.innerHTML = "";
  return { pages, corsIssues, localImageIssues };
}
