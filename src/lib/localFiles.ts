export interface FsFileHandle {
  kind: "file";
  name: string;
  getFile(): Promise<File>;
}

export interface FsDirectoryHandle {
  kind: "directory";
  name: string;
  entries(): AsyncIterableIterator<[string, FsFileHandle | FsDirectoryHandle]>;
  getDirectoryHandle(name: string): Promise<FsDirectoryHandle>;
  getFileHandle(name: string): Promise<FsFileHandle>;
}

export type LocalFileSource =
  | {
      kind: "file-url";
      fileUrl: string;
      baseDirUrl: string;
      fileName: string;
      displayPath: string;
    }
  | {
      kind: "file-handle";
      handle: FsFileHandle;
      fileName: string;
    }
  | {
      kind: "dir-entry";
      dirHandle: FsDirectoryHandle;
      dirName: string;
      relativePath: string;
      fileName: string;
      files: Array<{ relativePath: string; handle: FsFileHandle }>;
    };

interface ChromeExtensionApi {
  isAllowedFileSchemeAccess?: (cb?: (isAllowed: boolean) => void) => Promise<boolean> | void;
}

interface ChromeRuntimeApi {
  id?: string;
}

interface ChromeTabsApi {
  create?: (opts: { url: string }) => Promise<unknown> | void;
}

interface ChromeStorageSessionApi {
  get?: (keys: string | string[]) => Promise<Record<string, unknown>>;
  remove?: (keys: string | string[]) => Promise<void>;
}

interface ChromeStorageLocalApi {
  get?: (keys: string | string[] | Record<string, unknown>) => Promise<Record<string, unknown>>;
  set?: (items: Record<string, unknown>) => Promise<void>;
}

interface ChromeGlobal {
  runtime?: ChromeRuntimeApi;
  extension?: ChromeExtensionApi;
  tabs?: ChromeTabsApi;
  storage?: {
    session?: ChromeStorageSessionApi;
    local?: ChromeStorageLocalApi;
  };
}

interface PickerWindow {
  showOpenFilePicker?: (opts?: {
    multiple?: boolean;
    types?: Array<{ description?: string; accept: Record<string, string[]> }>;
  }) => Promise<FsFileHandle[]>;
  showDirectoryPicker?: (opts?: { mode?: "read" | "readwrite" }) => Promise<FsDirectoryHandle>;
}

function getChromeApi(): ChromeGlobal | undefined {
  if (typeof globalThis === "undefined") return undefined;
  return (globalThis as { chrome?: ChromeGlobal }).chrome;
}

export function isChromeExtension(): boolean {
  const chrome = getChromeApi();
  return Boolean(chrome?.runtime?.id);
}

export async function checkFileSchemeAccess(): Promise<boolean> {
  const chrome = getChromeApi();
  const fn = chrome?.extension?.isAllowedFileSchemeAccess;
  if (!chrome?.runtime?.id || typeof fn !== "function") {
    return false;
  }

  return await new Promise<boolean>((resolve) => {
    let settled = false;
    const done = (val: unknown) => {
      if (settled) return;
      settled = true;
      resolve(Boolean(val));
    };

    try {
      const maybePromise = fn((allowed) => done(allowed));
      if (maybePromise && typeof (maybePromise as Promise<boolean>).then === "function") {
        (maybePromise as Promise<boolean>).then(done).catch(() => done(false));
      }
    } catch {
      done(false);
    }
  });
}

export async function openExtensionSettings(): Promise<void> {
  const chrome = getChromeApi();
  const id = chrome?.runtime?.id;
  if (!id || typeof chrome?.tabs?.create !== "function") return;
  await chrome.tabs.create({ url: `chrome://extensions/?id=${id}` });
}

export async function consumePendingSessionText(pendingKey: string): Promise<string | null> {
  const chrome = getChromeApi();
  const session = chrome?.storage?.session;
  if (!session?.get) return null;
  try {
    const res = await session.get(pendingKey);
    const val = res[pendingKey];
    if (session.remove) {
      await session.remove(pendingKey).catch(() => {});
    }
    return typeof val === "string" ? val : null;
  } catch {
    return null;
  }
}

export const AUTO_OPEN_LOCAL_MD_KEY = "autoOpenLocalMd";

export async function getAutoOpenLocalMd(): Promise<boolean> {
  const chrome = getChromeApi();
  const local = chrome?.storage?.local;
  if (!local?.get) return true;
  try {
    const res = await local.get({ [AUTO_OPEN_LOCAL_MD_KEY]: true });
    return res[AUTO_OPEN_LOCAL_MD_KEY] !== false;
  } catch {
    return true;
  }
}

export async function setAutoOpenLocalMd(enabled: boolean): Promise<void> {
  const chrome = getChromeApi();
  const local = chrome?.storage?.local;
  if (!local?.set) return;
  try {
    await local.set({ [AUTO_OPEN_LOCAL_MD_KEY]: enabled });
  } catch {
    // Ignore storage write failures
  }
}

function safeDecodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function encodePathSegments(segments: string[]): string {
  return segments.map((seg) => encodeURIComponent(safeDecodeSegment(seg))).join("/");
}

export function localPathToFileUrl(rawPath: string): string | null {
  let trimmed = rawPath.trim();
  if (!trimmed) return null;

  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  if (!trimmed) return null;

  // Existing file:// URL
  if (/^file:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "file:") return null;
      const host = parsed.host ? parsed.host : "";
      const rawSegs = parsed.pathname.split("/").slice(1);
      // Preserve Windows drive letter segment like C:
      const normalizedSegs = rawSegs.map((seg, idx) =>
        idx === 0 && /^[A-Za-z]:$/.test(seg) ? seg : encodeURIComponent(safeDecodeSegment(seg)),
      );
      return `file://${host}/${normalizedSegs.join("/")}`;
    } catch {
      return null;
    }
  }

  // Reject other protocols (http, https, data, blob, etc.)
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) && !/^[A-Za-z]:[\\/]/.test(trimmed)) {
    return null;
  }

  // Windows UNC path: \\server\share\file.md
  if (trimmed.startsWith("\\\\")) {
    const parts = trimmed.slice(2).split(/[\\/]+/).filter(Boolean);
    if (parts.length < 2) return null;
    const host = parts[0]!;
    const rest = encodePathSegments(parts.slice(1));
    return `file://${encodeURIComponent(safeDecodeSegment(host))}/${rest}`;
  }

  // Windows drive path: C:\path\to\file.md or C:/path/to/file.md
  if (/^[A-Za-z]:[\\/]/.test(trimmed)) {
    const drive = trimmed.slice(0, 2);
    const restParts = trimmed.slice(2).split(/[\\/]+/).filter(Boolean);
    const encodedRest = encodePathSegments(restParts);
    return encodedRest ? `file:///${drive}/${encodedRest}` : `file:///${drive}/`;
  }

  // Unix absolute path: /path/to/file.md (not protocol-relative //)
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    const parts = trimmed.split("/").slice(1);
    return `file:///${encodePathSegments(parts)}`;
  }

  return null;
}

export function getBaseDirUrl(fileUrl: string): string | null {
  if (!/^file:\/\//i.test(fileUrl)) return null;
  try {
    const url = new URL(fileUrl);
    if (url.protocol !== "file:") return null;
    url.search = "";
    url.hash = "";
    const pathname = url.pathname;
    const lastSlash = pathname.lastIndexOf("/");
    const dirPath = lastSlash >= 0 ? pathname.slice(0, lastSlash + 1) : "/";
    url.pathname = dirPath;
    return url.toString();
  } catch {
    return null;
  }
}

export function fileUrlToDisplayPath(fileUrl: string): string {
  try {
    const url = new URL(fileUrl);
    const decodedPath = url.pathname
      .split("/")
      .map((s) => safeDecodeSegment(s))
      .join("/");
    if (url.host) {
      return `//${url.host}${decodedPath}`;
    }
    if (/^\/[A-Za-z]:\//.test(decodedPath)) {
      return decodedPath.slice(1);
    }
    return decodedPath;
  } catch {
    return fileUrl;
  }
}

const IMAGE_MIME_MAP: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  avif: "image/avif",
  bmp: "image/bmp",
  ico: "image/x-icon",
};

export function inferImageMimeType(pathOrUrl: string, fallbackType?: string): string {
  if (fallbackType && /^image\/[a-z0-9.+-]+$/i.test(fallbackType.trim())) {
    return fallbackType.trim().toLowerCase();
  }
  const clean = pathOrUrl.split(/[?#]/)[0] ?? "";
  const dotIdx = clean.lastIndexOf(".");
  if (dotIdx >= 0) {
    const ext = clean.slice(dotIdx + 1).toLowerCase();
    const mapped = IMAGE_MIME_MAP[ext];
    if (mapped) return mapped;
  }
  return "application/octet-stream";
}

export type ImageSrcKind = "ignore" | "file-url" | "absolute-local" | "relative-local";

export function classifyImageSrc(rawSrc: string): ImageSrcKind {
  const src = rawSrc.trim();
  if (!src || src.startsWith("#")) return "ignore";
  if (
    /^(data:|blob:|https?:\/\/|chrome-extension:\/\/)/i.test(src) ||
    src.startsWith("//")
  ) {
    return "ignore";
  }
  if (/^file:\/\//i.test(src)) return "file-url";
  if (/^[A-Za-z]:[\\/]/.test(src) || src.startsWith("\\\\")) return "absolute-local";
  if (src.startsWith("/")) return "absolute-local";
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(src)) return "ignore";
  return "relative-local";
}

export function resolveRelativeSegments(
  baseFileRelPath: string,
  relativeImgSrc: string,
): string[] | null {
  const cleanSrc = (relativeImgSrc.split(/[?#]/)[0] ?? "").trim();
  if (!cleanSrc) return null;

  const baseParts = baseFileRelPath.split("/").filter(Boolean);
  if (baseParts.length > 0) {
    baseParts.pop(); // remove filename to get directory segments
  }

  const stack = [...baseParts];
  const relParts = cleanSrc.replaceAll("\\", "/").split("/");

  for (const rawSeg of relParts) {
    if (!rawSeg || rawSeg === ".") continue;
    const seg = safeDecodeSegment(rawSeg);
    if (seg === "..") {
      if (stack.length === 0) return null;
      stack.pop();
    } else {
      stack.push(seg);
    }
  }

  return stack.length > 0 ? stack : null;
}

function getFileNameFromUrl(fileUrl: string): string {
  try {
    const u = new URL(fileUrl);
    const seg = u.pathname.split("/").filter(Boolean).pop();
    return seg ? safeDecodeSegment(seg) : "local.md";
  } catch {
    return "local.md";
  }
}

export async function readLocalFileByUrl(pathOrUrl: string): Promise<{
  content: string;
  source: Extract<LocalFileSource, { kind: "file-url" }>;
}> {
  const fileUrl = localPathToFileUrl(pathOrUrl);
  if (!fileUrl) {
    throw new Error("请输入有效的本地文件绝对路径或 file:// 地址");
  }

  let res: Response;
  try {
    res = await fetch(fileUrl, { cache: "no-store" });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(
      `无法读取本地文件（${detail}）。请确认路径存在，且已在扩展设置中开启「允许访问文件网址」。`,
    );
  }

  if (!res.ok) {
    throw new Error(`读取本地文件失败（HTTP ${res.status}）`);
  }

  const content = await res.text();
  const baseDirUrl = getBaseDirUrl(fileUrl) ?? "file:///";
  const fileName = getFileNameFromUrl(fileUrl);
  const displayPath = fileUrlToDisplayPath(fileUrl);

  return {
    content,
    source: {
      kind: "file-url",
      fileUrl,
      baseDirUrl,
      fileName,
      displayPath,
    },
  };
}

export async function openLocalFileWithPicker(): Promise<{
  content: string;
  source: Extract<LocalFileSource, { kind: "file-handle" }>;
} | null> {
  const picker = (window as unknown as PickerWindow).showOpenFilePicker;
  if (typeof picker !== "function") {
    throw new Error("当前浏览器环境不支持 File System Access 文件选择器");
  }

  try {
    const handles = await picker({
      multiple: false,
      types: [
        {
          description: "Markdown 文档",
          accept: {
            "text/markdown": [".md", ".markdown"],
            "text/plain": [".txt"],
          },
        },
      ],
    });
    const handle = handles[0];
    if (!handle) return null;
    const file = await handle.getFile();
    const content = await file.text();
    return {
      content,
      source: {
        kind: "file-handle",
        handle,
        fileName: file.name,
      },
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return null;
    }
    throw err;
  }
}

const IGNORED_DIR_NAMES = new Set([".git", "node_modules", "dist", ".next", ".cache"]);
const MAX_SCAN_FILES = 500;

async function scanMarkdownFiles(
  dirHandle: FsDirectoryHandle,
  prefix: string,
  out: Array<{ relativePath: string; handle: FsFileHandle }>,
): Promise<void> {
  for await (const [name, entry] of dirHandle.entries()) {
    if (out.length >= MAX_SCAN_FILES) return;
    if (entry.kind === "directory") {
      if (IGNORED_DIR_NAMES.has(name) || name.startsWith(".")) continue;
      await scanMarkdownFiles(entry, prefix ? `${prefix}/${name}` : name, out);
    } else if (/\.(md|markdown)$/i.test(name)) {
      out.push({
        relativePath: prefix ? `${prefix}/${name}` : name,
        handle: entry,
      });
    }
  }
}

export async function openLocalDirectoryWithPicker(): Promise<{
  content: string;
  source: Extract<LocalFileSource, { kind: "dir-entry" }>;
} | null> {
  const picker = (window as unknown as PickerWindow).showDirectoryPicker;
  if (typeof picker !== "function") {
    throw new Error("当前浏览器环境不支持本地目录选择器");
  }

  let dirHandle: FsDirectoryHandle;
  try {
    dirHandle = await picker({ mode: "read" });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return null;
    }
    throw err;
  }

  const files: Array<{ relativePath: string; handle: FsFileHandle }> = [];
  await scanMarkdownFiles(dirHandle, "", files);
  files.sort((a, b) => a.relativePath.localeCompare(b.relativePath));

  if (files.length === 0) {
    throw new Error(`目录「${dirHandle.name}」中未找到 .md 或 .markdown 文件`);
  }

  const preferred =
    files.find((f) => /^readme\.md$/i.test(f.relativePath)) ?? files[0]!;
  const file = await preferred.handle.getFile();
  const content = await file.text();

  return {
    content,
    source: {
      kind: "dir-entry",
      dirHandle,
      dirName: dirHandle.name,
      relativePath: preferred.relativePath,
      fileName: file.name,
      files,
    },
  };
}

export async function readDirectoryMarkdownFile(
  source: Extract<LocalFileSource, { kind: "dir-entry" }>,
  relativePath: string,
): Promise<{
  content: string;
  source: Extract<LocalFileSource, { kind: "dir-entry" }>;
}> {
  const match = source.files.find((f) => f.relativePath === relativePath);
  if (!match) {
    throw new Error(`未在目录中找到文件: ${relativePath}`);
  }
  const file = await match.handle.getFile();
  const content = await file.text();
  return {
    content,
    source: {
      ...source,
      relativePath: match.relativePath,
      fileName: file.name,
    },
  };
}

export async function reloadLocalSource(source: LocalFileSource): Promise<string> {
  if (source.kind === "file-url") {
    const res = await fetch(source.fileUrl, { cache: "no-store" });
    if (!res.ok) {
      throw new Error(`重新读取文件失败（HTTP ${res.status}）`);
    }
    return await res.text();
  }
  if (source.kind === "file-handle") {
    const file = await source.handle.getFile();
    return await file.text();
  }
  const active = source.files.find((f) => f.relativePath === source.relativePath);
  if (!active) {
    throw new Error(`目录中未找到文件: ${source.relativePath}`);
  }
  const file = await active.handle.getFile();
  return await file.text();
}

const LOCAL_IMAGE_CACHE = new Map<string, string>();
const MAX_LOCAL_IMAGE_CACHE = 120;

export function clearLocalImageCache(): void {
  LOCAL_IMAGE_CACHE.clear();
}

function setCachedImage(key: string, dataUrl: string): void {
  if (LOCAL_IMAGE_CACHE.size >= MAX_LOCAL_IMAGE_CACHE && !LOCAL_IMAGE_CACHE.has(key)) {
    const oldest = LOCAL_IMAGE_CACHE.keys().next().value;
    if (oldest !== undefined) LOCAL_IMAGE_CACHE.delete(oldest);
  }
  LOCAL_IMAGE_CACHE.set(key, dataUrl);
}

function arrayBufferToDataUrl(buffer: ArrayBuffer, mimeType: string): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...slice));
  }
  const base64 = btoa(parts.join(""));
  return `data:${mimeType};base64,${base64}`;
}

async function readHandleFileBySegments(
  rootDir: FsDirectoryHandle,
  segments: string[],
): Promise<File> {
  let current: FsDirectoryHandle = rootDir;
  for (let i = 0; i < segments.length - 1; i++) {
    const seg = segments[i]!;
    current = await current.getDirectoryHandle(seg);
  }
  const fileName = segments[segments.length - 1];
  if (!fileName) {
    throw new Error("无效的图片文件路径");
  }
  const fileHandle = await current.getFileHandle(fileName);
  return await fileHandle.getFile();
}

async function fetchLocalImageAsDataUrl(fileUrl: string): Promise<string> {
  const cacheKey = `url::${fileUrl}`;
  const cached = LOCAL_IMAGE_CACHE.get(cacheKey);
  if (cached) return cached;

  const res = await fetch(fileUrl, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const blob = await res.blob();
  const mimeType = inferImageMimeType(fileUrl, blob.type);
  const buffer = await blob.arrayBuffer();
  const dataUrl = arrayBufferToDataUrl(buffer, mimeType);
  setCachedImage(cacheKey, dataUrl);
  return dataUrl;
}

export async function resolveLocalImagesInContainer(
  container: HTMLElement,
  source: LocalFileSource | null,
): Promise<string[]> {
  const images = Array.from(container.querySelectorAll<HTMLImageElement>("img"));
  if (images.length === 0) return [];

  const extEnv = isChromeExtension();
  const issues: string[] = [];

  await Promise.all(
    images.map(async (img) => {
      const rawSrc = img.getAttribute("src") ?? "";
      const kind = classifyImageSrc(rawSrc);
      if (kind === "ignore") return;

      try {
        if (kind === "relative-local" && source?.kind === "dir-entry") {
          const segments = resolveRelativeSegments(source.relativePath, rawSrc);
          if (!segments) {
            issues.push(rawSrc);
            return;
          }
          const cacheKey = `dir::${source.dirName}::${segments.join("/")}`;
          let dataUrl = LOCAL_IMAGE_CACHE.get(cacheKey);
          if (!dataUrl) {
            const file = await readHandleFileBySegments(source.dirHandle, segments);
            const mimeType = inferImageMimeType(file.name, file.type);
            const buffer = await file.arrayBuffer();
            dataUrl = arrayBufferToDataUrl(buffer, mimeType);
            setCachedImage(cacheKey, dataUrl);
          }
          img.removeAttribute("crossorigin");
          img.src = dataUrl;
          return;
        }

        if (!extEnv) {
          issues.push(rawSrc);
          return;
        }

        let targetFileUrl: string | null = null;
        if (kind === "file-url") {
          targetFileUrl = localPathToFileUrl(rawSrc);
        } else if (kind === "absolute-local") {
          targetFileUrl = localPathToFileUrl(rawSrc);
        } else if (kind === "relative-local" && source?.kind === "file-url") {
          const resolved = new URL(rawSrc, source.baseDirUrl);
          if (resolved.protocol === "file:") {
            targetFileUrl = resolved.toString();
          }
        }

        if (!targetFileUrl) {
          issues.push(rawSrc);
          return;
        }

        const dataUrl = await fetchLocalImageAsDataUrl(targetFileUrl);
        img.removeAttribute("crossorigin");
        img.src = dataUrl;
      } catch {
        issues.push(rawSrc);
      }
    }),
  );

  return Array.from(new Set(issues));
}
