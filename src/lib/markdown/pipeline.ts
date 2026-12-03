import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkRehype from "remark-rehype";
import rehypeKatex from "rehype-katex";
import rehypeHighlight from "rehype-highlight";
import rehypeStringify from "rehype-stringify";
import { visit } from "unist-util-visit";
import type { Element, ElementContent, Root, Text } from "hast";

const PAGEBREAK_HTML = '<div class="md2pic-pagebreak" data-pagebreak="true"></div>';

const CALLOUT_LABELS: Record<string, string> = {
  note: "NOTE",
  tip: "TIP",
  important: "IMPORTANT",
  warning: "WARNING",
  caution: "CAUTION",
};

/**
 * Replaces standalone `<!-- pagebreak -->` or `\pagebreak` lines outside fenced
 * code blocks with an explicit HTML marker element before parsing.
 */
export function preprocessPagebreaks(markdown: string): string {
  const lines = markdown.split(/\r?\n/);
  const output: string[] = [];
  let inFence = false;
  let fenceChar = "";

  for (const line of lines) {
    const trimmed = line.trim();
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
      output.push(line);
      continue;
    }

    if (
      !inFence &&
      (/^<!--\s*pagebreak\s*-->$/i.test(trimmed) || /^\\pagebreak$/i.test(trimmed))
    ) {
      output.push("", PAGEBREAK_HTML, "");
      continue;
    }

    output.push(line);
  }

  return output.join("\n");
}

function extractNodeText(node: ElementContent): string {
  if (node.type === "text") return node.value;
  if (node.type === "element") {
    return node.children.map(extractNodeText).join("");
  }
  return "";
}

function getClassNames(el: Element): string[] {
  const cls: unknown = el.properties?.className;
  if (Array.isArray(cls)) return cls.map(String);
  if (typeof cls === "string") return cls.split(/\s+/).filter(Boolean);
  return [];
}

/**
 * Transforms GitHub/Obsidian style `> [!NOTE]` blockquotes into styled Callout blocks.
 */
function rehypeCallouts() {
  return (tree: Root) => {
    visit(tree, "element", (node: Element) => {
      if (node.tagName !== "blockquote") return;
      const firstElementIndex = node.children.findIndex(
        (child) => child.type === "element",
      );
      if (firstElementIndex === -1) return;

      const firstParagraph = node.children[firstElementIndex];
      if (!firstParagraph || firstParagraph.type !== "element" || firstParagraph.tagName !== "p") {
        return;
      }

      const firstTextIndex = firstParagraph.children.findIndex(
        (c) => c.type === "text" && c.value.trim().length > 0,
      );
      if (firstTextIndex === -1) return;

      const firstTextNode = firstParagraph.children[firstTextIndex];
      if (!firstTextNode || firstTextNode.type !== "text") return;

      const match = firstTextNode.value.match(
        /^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:[ \t]+([^\r\n]+))?(?:\r?\n([\s\S]*))?$/i,
      );
      if (!match || !match[1]) return;

      const calloutType = match[1].toLowerCase();
      const customTitle = match[2]?.trim();
      const remainingFirstLine = match[3] ?? "";

      const titleText = customTitle || (CALLOUT_LABELS[calloutType] ?? calloutType.toUpperCase());

      if (remainingFirstLine.length > 0) {
        firstTextNode.value = remainingFirstLine;
      } else {
        firstParagraph.children.splice(firstTextIndex, 1);
        // Strip leading soft break if present
        const nextChild = firstParagraph.children[firstTextIndex];
        if (nextChild?.type === "element" && nextChild.tagName === "br") {
          firstParagraph.children.splice(firstTextIndex, 1);
        } else if (nextChild?.type === "text") {
          nextChild.value = nextChild.value.replace(/^\r?\n/, "");
        }
      }

      const bodyChildren = node.children.filter((child) => {
        if (child === firstParagraph && firstParagraph.children.length === 0) {
          return false;
        }
        return !(child.type === "text" && child.value.trim() === "");
      });

      node.tagName = "div";
      node.properties = {
        className: ["md2pic-callout", `md2pic-callout-${calloutType}`],
      };
      node.children = [
        {
          type: "element",
          tagName: "div",
          properties: { className: ["md2pic-callout-title"] },
          children: [{ type: "text", value: titleText }],
        },
        {
          type: "element",
          tagName: "div",
          properties: { className: ["md2pic-callout-body"] },
          children: bodyChildren,
        },
      ];
    });
  };
}

/**
 * Converts `<pre><code class="language-mermaid">...</code></pre>` into a dedicated
 * container BEFORE highlight.js runs, preserving raw Mermaid syntax safely.
 */
function rehypeMermaidBlocks() {
  return (tree: Root) => {
    visit(tree, "element", (node: Element) => {
      if (node.tagName !== "pre") return;
      const codeEl = node.children.find(
        (c): c is Element => c.type === "element" && c.tagName === "code",
      );
      if (!codeEl) return;

      const classes = getClassNames(codeEl);
      if (!classes.includes("language-mermaid")) return;

      const source = codeEl.children.map(extractNodeText).join("").trim();
      node.tagName = "div";
      node.properties = {
        className: ["md2pic-mermaid"],
        dataMermaidCode: source,
      };
      node.children = [
        {
          type: "text",
          value: "Mermaid diagram loading...",
        },
      ];
    });
  };
}

/**
 * Recursively splits HAST element contents across newline boundaries so every
 * code line can be wrapped in `<span class="code-line">` while preserving
 * nested highlight.js token spans across multi-line tokens.
 */
function splitHastNodesByLine(nodes: ElementContent[]): ElementContent[][] {
  const lines: ElementContent[][] = [[]];

  const pushToCurrentLine = (item: ElementContent) => {
    const current = lines[lines.length - 1];
    if (current) current.push(item);
  };

  for (const child of nodes) {
    if (child.type === "text") {
      const parts = child.value.split(/\r?\n/);
      parts.forEach((part, idx) => {
        if (idx > 0) {
          lines.push([]);
        }
        if (part.length > 0) {
          const textNode: Text = { type: "text", value: part };
          pushToCurrentLine(textNode);
        }
      });
    } else if (child.type === "element") {
      const childLines = splitHastNodesByLine(child.children);
      childLines.forEach((lineNodes, idx) => {
        if (idx > 0) {
          lines.push([]);
        }
        if (lineNodes.length > 0) {
          pushToCurrentLine({
            type: "element",
            tagName: child.tagName,
            properties: { ...child.properties },
            children: lineNodes,
          });
        }
      });
    }
  }

  return lines;
}

/**
 * Wraps each line inside `<pre><code>` in `<span class="code-line">` so the
 * pagination engine can split tall code blocks line-by-line cleanly.
 */
function rehypeWrapCodeLines() {
  return (tree: Root) => {
    visit(tree, "element", (node: Element) => {
      if (node.tagName !== "pre") return;
      const codeEl = node.children.find(
        (c): c is Element => c.type === "element" && c.tagName === "code",
      );
      if (!codeEl) return;

      const lines = splitHastNodesByLine(codeEl.children);
      // Drop trailing empty line caused by final `\n` in fenced code blocks
      if (lines.length > 1 && lines[lines.length - 1]?.length === 0) {
        lines.pop();
      }

      codeEl.children = lines.map(
        (lineNodes): Element => ({
          type: "element",
          tagName: "span",
          properties: { className: ["code-line"] },
          children: lineNodes.length > 0 ? lineNodes : [{ type: "text", value: " " }],
        }),
      );
    });
  };
}

/**
 * Adds `crossOrigin="anonymous"` to external HTTP/HTTPS `<img>` elements so
 * SnapDOM can inline CORS-enabled images cleanly.
 */
function rehypeExternalImages() {
  return (tree: Root) => {
    visit(tree, "element", (node: Element) => {
      if (node.tagName !== "img") return;
      const src = node.properties?.src;
      if (typeof src === "string" && /^https?:\/\//i.test(src)) {
        node.properties = {
          ...node.properties,
          crossOrigin: "anonymous",
        };
      }
    });
  };
}

const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkMath)
  .use(remarkRehype, { allowDangerousHtml: true })
  .use(rehypeCallouts)
  .use(rehypeMermaidBlocks)
  .use(rehypeExternalImages)
  .use(rehypeKatex, { throwOnError: false, strict: false })
  .use(rehypeHighlight, { detect: false, ignoreMissing: true })
  .use(rehypeWrapCodeLines)
  .use(rehypeStringify, { allowDangerousHtml: true });

export async function renderMarkdownToHtml(markdown: string): Promise<string> {
  const prepared = preprocessPagebreaks(markdown);
  const file = await processor.process(prepared);
  return String(file);
}
