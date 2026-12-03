import React, { useCallback, useRef, useState } from "react";
import "./index.css";
import { EditorPane } from "@/components/EditorPane";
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

  const { pages, title, corsIssues, isPaginating, error } = usePagination(
    markdown,
    config,
    stageRef,
  );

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
        onImportMarkdown={setMarkdown}
        onExportMarkdown={handleExportMarkdown}
        onResetAll={handleResetAll}
        onExportAll={handleExportAll}
      />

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
        left={<EditorPane value={markdown} onChange={setMarkdown} />}
        right={
          <PreviewPane
            pages={pages}
            title={title}
            config={config}
            corsIssues={corsIssues}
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
