import React, { useCallback, useEffect, useRef, useState } from "react";
import "./index.css";
import { EditorPane } from "@/components/EditorPane";
import { LocalFileBar } from "@/components/LocalFileBar";
import { PreviewPane } from "@/components/PreviewPane";
import { SplitPane } from "@/components/SplitPane";
import { Toolbar } from "@/components/Toolbar";
import { DEFAULT_MARKDOWN } from "@/constants/defaultMarkdown";
import { DEFAULT_CONFIG } from "@/constants/presets";
import { usePagination } from "@/hooks/usePagination";
import { usePersistedState } from "@/hooks/usePersistedState";
import {
  downloadBlob,
  getExtensionForFormat,
  renderPageToBlob,
} from "@/lib/export/snapdom";
import { createZipBlob } from "@/lib/export/zip";
import {
  checkFileSchemeAccess,
  clearLocalImageCache,
  consumePendingSessionText,
  getAutoOpenLocalMd,
  isChromeExtension,
  openExtensionSettings,
  openLocalDirectoryWithPicker,
  openLocalFileWithPicker,
  readDirectoryMarkdownFile,
  readLocalFileByUrl,
  reloadLocalSource,
  setAutoOpenLocalMd,
  type FsFileHandle,
  type LocalFileSource,
} from "@/lib/localFiles";
import type { AppConfig } from "@/types/config";

const STORAGE_MARKDOWN_KEY = "md2pic:markdown:v1";
const STORAGE_CONFIG_KEY = "md2pic:config:v1";

export function App() {
  const [markdown, setMarkdown] = usePersistedState<string>(
    STORAGE_MARKDOWN_KEY,
    DEFAULT_MARKDOWN,
  );
  const [config, setConfig] = usePersistedState<AppConfig>(
    STORAGE_CONFIG_KEY,
    DEFAULT_CONFIG,
  );

  const stageRef = useRef<HTMLDivElement | null>(null);
  const pageElementsRef = useRef<Map<number, HTMLDivElement>>(new Map());
  const [exportProgress, setExportProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const isExt = isChromeExtension();
  const [localSource, setLocalSource] = useState<LocalFileSource | null>(null);
  const [fileSchemeAllowed, setFileSchemeAllowed] = useState<boolean | null>(null);
  const [autoOpenLocalMd, setAutoOpenLocalMdState] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);
  const [isLoadingLocal, setIsLoadingLocal] = useState(false);
  const [assetVersion, setAssetVersion] = useState(0);

  const { pages, title, corsIssues, localImageIssues, isPaginating, error } = usePagination(
    markdown,
    config,
    stageRef,
    localSource,
    assetVersion,
  );

  const refreshFileSchemePermission = useCallback(async () => {
    if (!isExt) return;
    const allowed = await checkFileSchemeAccess();
    setFileSchemeAllowed(allowed);
  }, [isExt]);

  const handleOpenLocalPath = useCallback(
    async (rawPath: string) => {
      setIsLoadingLocal(true);
      setLocalError(null);
      try {
        clearLocalImageCache();
        const { content, source } = await readLocalFileByUrl(rawPath);
        setLocalSource(source);
        setMarkdown(content);
        setAssetVersion((v) => v + 1);
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : String(err));
      } finally {
        setIsLoadingLocal(false);
      }
    },
    [setMarkdown],
  );

  const handleOpenLocalFile = useCallback(async () => {
    setIsLoadingLocal(true);
    setLocalError(null);
    try {
      const picked = await openLocalFileWithPicker();
      if (!picked) return;
      clearLocalImageCache();
      setLocalSource(picked.source);
      setMarkdown(picked.content);
      setAssetVersion((v) => v + 1);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsLoadingLocal(false);
    }
  }, [setMarkdown]);

  const handleOpenLocalDirectory = useCallback(async () => {
    setIsLoadingLocal(true);
    setLocalError(null);
    try {
      const picked = await openLocalDirectoryWithPicker();
      if (!picked) return;
      clearLocalImageCache();
      setLocalSource(picked.source);
      setMarkdown(picked.content);
      setAssetVersion((v) => v + 1);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsLoadingLocal(false);
    }
  }, [setMarkdown]);

  const handleSelectDirFile = useCallback(
    async (relativePath: string) => {
      if (localSource?.kind !== "dir-entry") return;
      setIsLoadingLocal(true);
      setLocalError(null);
      try {
        const next = await readDirectoryMarkdownFile(localSource, relativePath);
        setLocalSource(next.source);
        setMarkdown(next.content);
        setAssetVersion((v) => v + 1);
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : String(err));
      } finally {
        setIsLoadingLocal(false);
      }
    },
    [localSource, setMarkdown],
  );

  const handleReloadLocal = useCallback(async () => {
    if (!localSource) return;
    setIsLoadingLocal(true);
    setLocalError(null);
    try {
      clearLocalImageCache();
      const content = await reloadLocalSource(localSource);
      setMarkdown(content);
      setAssetVersion((v) => v + 1);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsLoadingLocal(false);
    }
  }, [localSource, setMarkdown]);

  const handleDetachLocal = useCallback(() => {
    clearLocalImageCache();
    setLocalSource(null);
    setLocalError(null);
    setAssetVersion((v) => v + 1);
  }, []);

  const handleDropMarkdownFile = useCallback(
    async (file: File, handle?: FsFileHandle) => {
      setLocalError(null);
      try {
        const content = await file.text();
        clearLocalImageCache();
        if (handle) {
          setLocalSource({ kind: "file-handle", handle, fileName: file.name });
        } else {
          setLocalSource(null);
        }
        setMarkdown(content);
        setAssetVersion((v) => v + 1);
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : String(err));
      }
    },
    [setMarkdown],
  );

  const handleToggleAutoOpenLocalMd = useCallback((enabled: boolean) => {
    setAutoOpenLocalMdState(enabled);
    void setAutoOpenLocalMd(enabled);
  }, []);

  useEffect(() => {
    if (!isExt) return;
    let cancelled = false;

    const initExtension = async () => {
      const [allowed, autoOpen] = await Promise.all([
        checkFileSchemeAccess(),
        getAutoOpenLocalMd(),
      ]);
      if (cancelled) return;
      setFileSchemeAllowed(allowed);
      setAutoOpenLocalMdState(autoOpen);

      const params = new URLSearchParams(window.location.search);
      const fileParam = params.get("file");
      const pendingKey = params.get("pendingKey");

      if (fileParam) {
        setIsLoadingLocal(true);
        setLocalError(null);
        try {
          clearLocalImageCache();
          const { content, source } = await readLocalFileByUrl(fileParam);
          if (cancelled) return;
          setLocalSource(source);
          setMarkdown(content);
          setAssetVersion((v) => v + 1);
        } catch (err) {
          if (cancelled) return;
          setLocalError(err instanceof Error ? err.message : String(err));
        } finally {
          if (!cancelled) setIsLoadingLocal(false);
        }
      } else if (pendingKey) {
        const text = await consumePendingSessionText(pendingKey);
        if (!cancelled && text !== null) {
          setMarkdown(text);
        }
        params.delete("pendingKey");
        const nextSearch = params.toString();
        const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
        window.history.replaceState(null, "", nextUrl);
      }
    };

    void initExtension();
    return () => {
      cancelled = true;
    };
  }, [isExt, setMarkdown]);

  const registerPageElement = useCallback(
    (index: number, el: HTMLDivElement | null) => {
      if (el) {
        pageElementsRef.current.set(index, el);
      } else {
        pageElementsRef.current.delete(index);
      }
    },
    [],
  );

  const handleExportMarkdown = useCallback(() => {
    const safeTitle = title.replace(/[\\/:*?"<>|]/g, "_").slice(0, 48) || "document";
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    downloadBlob(blob, `${safeTitle}.md`);
  }, [markdown, title]);

  const handleResetAll = useCallback(() => {
    setMarkdown(DEFAULT_MARKDOWN);
    setConfig(DEFAULT_CONFIG);
  }, [setMarkdown, setConfig]);

  const handleExportAll = useCallback(async () => {
    if (pages.length === 0 || exportProgress !== null) return;
    setExportError(null);

    const safeTitle = title.replace(/[\\/:*?"<>|]/g, "_").slice(0, 40) || "md2pic";
    const ext = getExtensionForFormat(config.exportFormat);

    // Single page or long-image mode -> direct image download
    if (pages.length === 1) {
      const el = pageElementsRef.current.get(0);
      if (!el) return;
      setExportProgress({ current: 1, total: 1 });
      try {
        const blob = await renderPageToBlob(el, config);
        downloadBlob(blob, `${safeTitle}.${ext}`);
      } catch (err) {
        setExportError(err instanceof Error ? err.message : "导出失败");
      } finally {
        setExportProgress(null);
      }
      return;
    }

    // Multiple pages -> sequentially capture and bundle into ZIP
    setExportProgress({ current: 0, total: pages.length });
    try {
      const entries: Array<{ name: string; data: Uint8Array }> = [];
      for (let i = 0; i < pages.length; i++) {
        setExportProgress({ current: i + 1, total: pages.length });
        const el = pageElementsRef.current.get(i);
        if (!el) continue;
        const blob = await renderPageToBlob(el, config);
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const fileName = `${safeTitle}-p${String(i + 1).padStart(2, "0")}.${ext}`;
        entries.push({ name: fileName, data: bytes });
      }

      const zipBlob = createZipBlob(entries);
      downloadBlob(zipBlob, `${safeTitle}-pages.zip`);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "批量打包导出失败");
    } finally {
      setExportProgress(null);
    }
  }, [pages, config, title, exportProgress]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-background text-foreground">
      <Toolbar
        config={config}
        pageCount={pages.length}
        exportProgress={exportProgress}
        onChangeConfig={setConfig}
        onImportMarkdown={(content) => {
          setLocalSource(null);
          setMarkdown(content);
        }}
        onExportMarkdown={handleExportMarkdown}
        onResetAll={handleResetAll}
        onExportAll={handleExportAll}
      />

      {isExt && (
        <LocalFileBar
          fileSchemeAllowed={fileSchemeAllowed}
          autoOpenLocalMd={autoOpenLocalMd}
          localSource={localSource}
          localError={localError}
          isLoadingLocal={isLoadingLocal}
          onOpenPath={handleOpenLocalPath}
          onOpenFile={handleOpenLocalFile}
          onOpenDirectory={handleOpenLocalDirectory}
          onSelectDirFile={handleSelectDirFile}
          onReload={handleReloadLocal}
          onDetach={handleDetachLocal}
          onOpenSettings={() => void openExtensionSettings()}
          onRecheckPermission={() => void refreshFileSchemePermission()}
          onToggleAutoOpenLocalMd={handleToggleAutoOpenLocalMd}
          onClearError={() => setLocalError(null)}
        />
      )}

      {exportError && (
        <div className="flex items-center justify-between border-b border-destructive/30 bg-destructive/10 px-3 py-1.5 text-xs text-destructive">
          <span>导出失败：{exportError}</span>
          <button
            type="button"
            onClick={() => setExportError(null)}
            className="underline cursor-pointer"
          >
            关闭
          </button>
        </div>
      )}

      <SplitPane
        left={
          <EditorPane
            value={markdown}
            onChange={setMarkdown}
            onImportMarkdownFile={handleDropMarkdownFile}
          />
        }
        right={
          <PreviewPane
            pages={pages}
            title={title}
            config={config}
            corsIssues={corsIssues}
            localImageIssues={localImageIssues}
            isPaginating={isPaginating}
            error={error}
            stageRef={stageRef}
            registerPageElement={registerPageElement}
          />
        }
      />
    </div>
  );
}

export default App;
