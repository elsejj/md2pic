import { describe, expect, test } from "bun:test";
import { extractDocumentTitle, resolveTemplate } from "./metadata";
import { preprocessPagebreaks, renderMarkdownToHtml } from "./pipeline";

describe("markdown metadata helpers", () => {
  test("extractDocumentTitle ignores fenced code blocks and strips inline formatting", () => {
    const md = [
      "```markdown",
      "# Not This Title",
      "```",
      "",
      "# **Hello** [World](https://example.com) `v1`",
      "",
      "Body text",
    ].join("\n");

    expect(extractDocumentTitle(md)).toBe("Hello World v1");
    expect(extractDocumentTitle("No heading here")).toBe("Untitled");
  });

  test("resolveTemplate replaces page, total, title, and date tokens", () => {
    const out = resolveTemplate("{title} · 第 {page}/{total} 页 ({date})", {
      page: 2,
      total: 5,
      title: "测试文档",
      date: "2026-12-03",
    });
    expect(out).toBe("测试文档 · 第 2/5 页 (2026-12-03)");
  });
});

describe("markdown pipeline", () => {
  test("preprocessPagebreaks converts standalone pagebreak markers outside code fences", () => {
    const md = [
      "Before",
      "<!-- pagebreak -->",
      "Middle",
      "```md",
      "<!-- pagebreak -->",
      "\\pagebreak",
      "```",
      "\\pagebreak",
      "After",
    ].join("\n");

    const processed = preprocessPagebreaks(md);
    const matches = processed.match(/data-pagebreak="true"/g);
    expect(matches?.length).toBe(2);
  });

  test("renders GFM tables, task lists, KaTeX math, Callouts, Mermaid, and code-lines", async () => {
    const md = [
      "# Title",
      "",
      "> [!TIP] 实用技巧",
      "> 支持 **Callout** 提示块",
      "",
      "Inline math $E=mc^2$ and block:",
      "",
      "$$",
      "x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}",
      "$$",
      "",
      "```mermaid",
      "flowchart LR",
      "  A --> B",
      "```",
      "",
      "```ts",
      "const a = 1;",
      "const b = 2;",
      "```",
      "",
      "| A | B |",
      "| --- | --- |",
      "| 1 | 2 |",
      "",
      "- [x] Done",
      "- [ ] Todo",
    ].join("\n");

    const html = await renderMarkdownToHtml(md);

    expect(html).toContain('class="md2pic-callout md2pic-callout-tip"');
    expect(html).toContain("实用技巧");
    expect(html).toContain('class="katex"');
    expect(html).toContain('class="katex-display"');
    expect(html).toContain('class="md2pic-mermaid"');
    expect(html).toContain("data-mermaid-code=");
    expect(html).not.toContain('language-mermaid hljs');
    expect(html).toContain('class="code-line"');
    expect(html).toContain("<table>");
    expect(html).toContain('type="checkbox"');
  });
});
