const ATOMIC_INLINE_TAGS = new Set(["IMG", "BR", "SVG", "INPUT", "HR"]);

function isAtomicInline(el: Element): boolean {
  if (ATOMIC_INLINE_TAGS.has(el.tagName)) return true;
  if (el.classList.contains("katex") || el.classList.contains("katex-display")) {
    return true;
  }
  return false;
}

function countUnits(node: Node): number {
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.textContent ?? "").length;
  }
  if (node.nodeType === Node.ELEMENT_NODE) {
    const el = node as Element;
    if (isAtomicInline(el)) return 1;
    let total = 0;
    el.childNodes.forEach((child) => {
      total += countUnits(child);
    });
    return total;
  }
  return 0;
}

function sliceNode(node: Node, start: number, end: number): Node | null {
  if (start >= end) return null;

  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent ?? "";
    const sliced = text.slice(Math.max(0, start), Math.min(text.length, end));
    return sliced.length > 0 ? document.createTextNode(sliced) : null;
  }

  if (node.nodeType === Node.ELEMENT_NODE) {
    const el = node as Element;
    if (isAtomicInline(el)) {
      return start <= 0 && end >= 1 ? el.cloneNode(true) : null;
    }

    const clone = el.cloneNode(false) as Element;
    let offset = 0;
    el.childNodes.forEach((child) => {
      const len = countUnits(child);
      const childStart = Math.max(0, start - offset);
      const childEnd = Math.min(len, end - offset);
      if (childStart < childEnd) {
        const slicedChild = sliceNode(child, childStart, childEnd);
        if (slicedChild) clone.appendChild(slicedChild);
      }
      offset += len;
    });

    return clone.childNodes.length > 0 ? clone : null;
  }

  return null;
}

/**
 * Checks whether an element is a standalone media block (`img`, `.md2pic-mermaid`,
 * or `<p>` wrapping only an `<img>`).
 */
export function isMediaBlock(el: HTMLElement): boolean {
  if (el.tagName === "IMG" || el.classList.contains("md2pic-mermaid")) {
    return true;
  }
  if (el.tagName === "P") {
    const meaningfulChildren = Array.from(el.childNodes).filter((n) => {
      if (n.nodeType === Node.TEXT_NODE) return (n.textContent ?? "").trim().length > 0;
      return true;
    });
    if (
      meaningfulChildren.length === 1 &&
      meaningfulChildren[0]?.nodeType === Node.ELEMENT_NODE &&
      (meaningfulChildren[0] as Element).tagName === "IMG"
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Proportionally scales an oversized image or Mermaid SVG so its height fits
 * strictly inside `availH` while staying within `availW`.
 */
export function scaleMediaToFit(
  el: HTMLElement,
  availH: number,
  availW: number,
): HTMLElement {
  const clone = el.cloneNode(true) as HTMLElement;
  const targetHeight = Math.max(40, Math.floor(availH - 4));

  const img =
    clone.tagName === "IMG"
      ? (clone as HTMLImageElement)
      : clone.querySelector<HTMLImageElement>("img");
  if (img) {
    if (clone.tagName === "P") {
      clone.style.margin = "0";
    }
    img.style.maxHeight = `${targetHeight}px`;
    img.style.maxWidth = `${availW}px`;
    img.style.width = "auto";
    img.style.height = "auto";
    img.style.margin = "0 auto";
    return clone;
  }

  const svg = clone.querySelector<SVGSVGElement>("svg");
  if (svg) {
    clone.style.margin = "0";
    svg.style.maxHeight = `${targetHeight}px`;
    svg.style.maxWidth = `${availW}px`;
    svg.style.width = "auto";
    svg.style.height = `${targetHeight}px`;
    return clone;
  }

  return clone;
}

function testFits(scratch: HTMLElement, node: HTMLElement, availH: number): boolean {
  scratch.appendChild(node);
  const fits = scratch.scrollHeight <= availH + 0.5;
  scratch.removeChild(node);
  return fits;
}

export function splitTable(
  table: HTMLTableElement,
  scratch: HTMLElement,
  availH: number,
): HTMLElement[] {
  const thead = table.querySelector("thead");
  const tbody = table.querySelector("tbody");
  const rows = tbody
    ? Array.from(tbody.querySelectorAll(":scope > tr"))
    : Array.from(table.querySelectorAll(":scope > tr"));

  if (rows.length <= 1) {
    return [table.cloneNode(true) as HTMLElement];
  }

  const chunks: HTMLElement[] = [];
  let rowIndex = 0;

  while (rowIndex < rows.length) {
    const chunkTable = table.cloneNode(false) as HTMLTableElement;
    if (thead) {
      chunkTable.appendChild(thead.cloneNode(true));
    }
    const chunkBody = document.createElement("tbody");
    chunkTable.appendChild(chunkBody);

    let addedInChunk = 0;
    while (rowIndex < rows.length) {
      const row = rows[rowIndex]!.cloneNode(true);
      chunkBody.appendChild(row);
      if (testFits(scratch, chunkTable, availH) || addedInChunk === 0) {
        addedInChunk++;
        rowIndex++;
      } else {
        chunkBody.removeChild(row);
        break;
      }
    }

    chunks.push(chunkTable);
  }

  return chunks;
}

export function splitCodeBlock(
  pre: HTMLPreElement,
  scratch: HTMLElement,
  availH: number,
): HTMLElement[] {
  const codeEl = pre.querySelector("code");
  if (!codeEl) return [pre.cloneNode(true) as HTMLElement];

  const lines = Array.from(codeEl.querySelectorAll<HTMLElement>(":scope > .code-line"));
  if (lines.length <= 1) {
    return [pre.cloneNode(true) as HTMLElement];
  }

  const chunks: HTMLElement[] = [];
  let lineIdx = 0;

  while (lineIdx < lines.length) {
    const chunkPre = pre.cloneNode(false) as HTMLPreElement;
    const chunkCode = codeEl.cloneNode(false) as HTMLElement;
    chunkPre.appendChild(chunkCode);

    let added = 0;
    while (lineIdx < lines.length) {
      const lineNode = lines[lineIdx]!.cloneNode(true);
      chunkCode.appendChild(lineNode);
      if (testFits(scratch, chunkPre, availH) || added === 0) {
        added++;
        lineIdx++;
      } else {
        chunkCode.removeChild(lineNode);
        break;
      }
    }

    chunks.push(chunkPre);
  }

  return chunks;
}

export function splitList(
  list: HTMLUListElement | HTMLOListElement,
  scratch: HTMLElement,
  availH: number,
): HTMLElement[] {
  const items = Array.from(list.children).filter(
    (c): c is HTMLLIElement => c.tagName === "LI",
  );
  if (items.length <= 1) {
    return [list.cloneNode(true) as HTMLElement];
  }

  const isOrdered = list.tagName === "OL";
  let nextStart = isOrdered ? Number(list.getAttribute("start") || 1) : 1;

  const chunks: HTMLElement[] = [];
  let idx = 0;

  while (idx < items.length) {
    const chunkList = list.cloneNode(false) as HTMLUListElement | HTMLOListElement;
    if (isOrdered) {
      chunkList.setAttribute("start", String(nextStart));
    }

    let added = 0;
    while (idx < items.length) {
      const li = items[idx]!.cloneNode(true);
      chunkList.appendChild(li);
      if (testFits(scratch, chunkList, availH) || added === 0) {
        added++;
        idx++;
      } else {
        chunkList.removeChild(li);
        break;
      }
    }

    nextStart += added;
    chunks.push(chunkList);
  }

  return chunks;
}

export function splitParagraph(
  p: HTMLParagraphElement,
  scratch: HTMLElement,
  availH: number,
): HTMLElement[] {
  const total = countUnits(p);
  if (total <= 1) {
    return [p.cloneNode(true) as HTMLElement];
  }

  const chunks: HTMLElement[] = [];
  let cursor = 0;

  while (cursor < total) {
    let low = cursor + 1;
    let high = total;
    let best = cursor + 1;

    // Check if the entire remainder already fits
    const fullRemaining = sliceNode(p, cursor, total) as HTMLElement | null;
    if (fullRemaining && testFits(scratch, fullRemaining, availH)) {
      chunks.push(fullRemaining);
      break;
    }

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const candidate = sliceNode(p, cursor, mid) as HTMLElement | null;
      if (candidate && testFits(scratch, candidate, availH)) {
        best = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    const chunk = sliceNode(p, cursor, best) as HTMLElement | null;
    if (chunk) {
      chunks.push(chunk);
    }
    cursor = best;
  }

  return chunks.length > 0 ? chunks : [p.cloneNode(true) as HTMLElement];
}

export function splitContainerBlock(
  container: HTMLElement,
  scratch: HTMLElement,
  availH: number,
): HTMLElement[] {
  const isCallout = container.classList.contains("md2pic-callout");
  const titleEl = isCallout
    ? container.querySelector<HTMLElement>(":scope > .md2pic-callout-title")
    : null;
  const bodyEl = isCallout
    ? container.querySelector<HTMLElement>(":scope > .md2pic-callout-body")
    : container;

  if (!bodyEl) return [container.cloneNode(true) as HTMLElement];

  const blocks = Array.from(bodyEl.children).filter(
    (c): c is HTMLElement => c instanceof HTMLElement,
  );
  if (blocks.length <= 1) {
    return [container.cloneNode(true) as HTMLElement];
  }

  const chunks: HTMLElement[] = [];
  let idx = 0;

  while (idx < blocks.length) {
    const outerClone = container.cloneNode(false) as HTMLElement;
    let targetBody: HTMLElement;

    if (isCallout) {
      if (chunks.length === 0 && titleEl) {
        outerClone.appendChild(titleEl.cloneNode(true));
      }
      targetBody = bodyEl.cloneNode(false) as HTMLElement;
      outerClone.appendChild(targetBody);
    } else {
      targetBody = outerClone;
    }

    let added = 0;
    while (idx < blocks.length) {
      const child = blocks[idx]!.cloneNode(true);
      targetBody.appendChild(child);
      if (testFits(scratch, outerClone, availH) || added === 0) {
        added++;
        idx++;
      } else {
        targetBody.removeChild(child);
        break;
      }
    }

    chunks.push(outerClone);
  }

  return chunks;
}

/**
 * Fallback for an indivisible block (such as a tall display formula) that still
 * exceeds `availH` after splitting attempts: scales it proportionally with CSS
 * transform inside a fixed-height wrapper so it strictly stays within `availH`.
 */
export function scaleAtomicFallback(
  el: HTMLElement,
  scratch: HTMLElement,
  availH: number,
  availW: number,
): { element: HTMLElement; scaled: boolean } {
  const probe = el.cloneNode(true) as HTMLElement;
  scratch.appendChild(probe);
  const naturalHeight = probe.scrollHeight;
  const naturalWidth = Math.max(1, probe.getBoundingClientRect().width || availW);
  scratch.removeChild(probe);

  if (naturalHeight <= availH + 0.5) {
    return { element: probe, scaled: false };
  }

  const ratio = Math.max(0.25, Math.min(1, (availH - 2) / naturalHeight));
  const targetHeight = Math.floor(naturalHeight * ratio);

  const wrapper = document.createElement("div");
  wrapper.className = "md2pic-scaled-wrapper";
  wrapper.style.height = `${targetHeight}px`;
  wrapper.style.width = `${availW}px`;

  const inner = document.createElement("div");
  inner.style.width = `${naturalWidth}px`;
  inner.style.transform = `scale(${ratio})`;
  inner.style.transformOrigin = "top left";
  inner.appendChild(probe);
  wrapper.appendChild(inner);

  return { element: wrapper, scaled: true };
}

/**
 * Splits or adapts a single oversized top-level element into one or more
 * page-sized elements that fit within `availH`.
 */
export function splitOversizedElement(
  el: HTMLElement,
  scratch: HTMLElement,
  availH: number,
  availW: number,
): { chunks: HTMLElement[]; scaledOverflow: boolean } {
  if (isMediaBlock(el)) {
    const fitted = scaleMediaToFit(el, availH, availW);
    const { element, scaled } = scaleAtomicFallback(fitted, scratch, availH, availW);
    return { chunks: [element], scaledOverflow: scaled };
  }

  let rawChunks: HTMLElement[] | null = null;

  if (el.tagName === "TABLE") {
    rawChunks = splitTable(el as HTMLTableElement, scratch, availH);
  } else if (el.tagName === "PRE") {
    rawChunks = splitCodeBlock(el as HTMLPreElement, scratch, availH);
  } else if (el.tagName === "UL" || el.tagName === "OL") {
    rawChunks = splitList(el as HTMLUListElement | HTMLOListElement, scratch, availH);
  } else if (el.tagName === "P") {
    rawChunks = splitParagraph(el as HTMLParagraphElement, scratch, availH);
  } else if (
    el.tagName === "BLOCKQUOTE" ||
    el.classList.contains("md2pic-callout")
  ) {
    rawChunks = splitContainerBlock(el, scratch, availH);
  }

  if (rawChunks && rawChunks.length > 0) {
    let anyScaled = false;
    const finalized = rawChunks.map((chunk) => {
      const res = scaleAtomicFallback(chunk, scratch, availH, availW);
      if (res.scaled) anyScaled = true;
      return res.element;
    });
    return { chunks: finalized, scaledOverflow: anyScaled };
  }

  const fallback = scaleAtomicFallback(el, scratch, availH, availW);
  return { chunks: [fallback.element], scaledOverflow: fallback.scaled };
}
