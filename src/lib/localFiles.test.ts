import { describe, expect, test } from "bun:test";
import {
  classifyImageSrc,
  getBaseDirUrl,
  inferImageMimeType,
  localPathToFileUrl,
  resolveRelativeSegments,
} from "@/lib/localFiles";

describe("localPathToFileUrl", () => {
  test("converts Unix absolute paths and avoids double-encoding", () => {
    expect(localPathToFileUrl("/Users/alice/notes/hello world.md")).toBe(
      "file:///Users/alice/notes/hello%20world.md",
    );
    expect(localPathToFileUrl('"/tmp/my%20doc.md"')).toBe(
      "file:///tmp/my%20doc.md",
    );
  });

  test("converts Windows drive and UNC paths", () => {
    expect(localPathToFileUrl("C:\\Users\\Alice\\My Notes\\a.md")).toBe(
      "file:///C:/Users/Alice/My%20Notes/a.md",
    );
    expect(localPathToFileUrl("D:/docs/readme.md")).toBe(
      "file:///D:/docs/readme.md",
    );
    expect(localPathToFileUrl("\\\\fileserver\\shared\\doc 1.md")).toBe(
      "file://fileserver/shared/doc%201.md",
    );
  });

  test("normalizes existing file:// URLs and rejects relative or http URLs", () => {
    expect(localPathToFileUrl("file:///home/jia/a%20b.md")).toBe(
      "file:///home/jia/a%20b.md",
    );
    expect(localPathToFileUrl("./notes.md")).toBeNull();
    expect(localPathToFileUrl("https://example.com/a.md")).toBeNull();
    expect(localPathToFileUrl("   ")).toBeNull();
  });
});

describe("getBaseDirUrl", () => {
  test("returns parent directory URL ending with slash", () => {
    expect(getBaseDirUrl("file:///home/jia/docs/readme.md?x=1#top")).toBe(
      "file:///home/jia/docs/",
    );
    expect(getBaseDirUrl("https://example.com/a.md")).toBeNull();
  });
});

describe("classifyImageSrc", () => {
  test("classifies ignore, file-url, absolute-local, and relative-local correctly", () => {
    expect(classifyImageSrc("https://example.com/a.png")).toBe("ignore");
    expect(classifyImageSrc("data:image/png;base64,AAA")).toBe("ignore");
    expect(classifyImageSrc("blob:https://example.com/123")).toBe("ignore");
    expect(classifyImageSrc("//cdn.example.com/a.png")).toBe("ignore");
    expect(classifyImageSrc("file:///tmp/a.png")).toBe("file-url");
    expect(classifyImageSrc("/Users/alice/a.png")).toBe("absolute-local");
    expect(classifyImageSrc("C:\\imgs\\a.png")).toBe("absolute-local");
    expect(classifyImageSrc("./assets/pic.png")).toBe("relative-local");
    expect(classifyImageSrc("../images/pic.jpg")).toBe("relative-local");
  });
});

describe("inferImageMimeType", () => {
  test("prefers valid fallback image MIME or falls back to extension", () => {
    expect(inferImageMimeType("a.bin", "image/webp")).toBe("image/webp");
    expect(inferImageMimeType("/tmp/diagram.svg?v=2#layer", "application/octet-stream")).toBe(
      "image/svg+xml",
    );
    expect(inferImageMimeType("photo.JPEG", "")).toBe("image/jpeg");
    expect(inferImageMimeType("unknown.xyz", "")).toBe("application/octet-stream");
  });
});

describe("resolveRelativeSegments", () => {
  test("resolves relative paths inside a mounted directory and blocks escaping root", () => {
    expect(resolveRelativeSegments("docs/guide/intro.md", "./img/fig%201.png?w=100")).toEqual([
      "docs",
      "guide",
      "img",
      "fig 1.png",
    ]);
    expect(resolveRelativeSegments("docs/guide/intro.md", "../shared/logo.svg")).toEqual([
      "docs",
      "shared",
      "logo.svg",
    ]);
    expect(resolveRelativeSegments("intro.md", "../secret.png")).toBeNull();
  });
});
