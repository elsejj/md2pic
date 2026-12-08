import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Loader2, Maximize2, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageCard } from "@/components/PageCard";
import type { AppConfig, PaginatedPage } from "@/types/config";

interface PreviewPaneProps {
  pages: PaginatedPage[];
  title: string;
  config: AppConfig;
  corsIssues: string[];
  localImageIssues?: string[];
  isPaginating: boolean;
  error: string | null;
  stageRef: React.RefObject<HTMLDivElement | null>;
  registerPageElement: (index: number, el: HTMLDivElement | null) => void;
}

export function PreviewPane({
  pages,
  title,
  config,
  corsIssues,
  localImageIssues = [],
  isPaginating,
  error,
  stageRef,
  registerPageElement,
}: PreviewPaneProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [fitToWidth, setFitToWidth] = useState(true);
  const [manualZoom, setManualZoom] = useState(0.85);
  const [containerWidth, setContainerWidth] = useState(640);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const update = () => {
      setContainerWidth(el.clientWidth);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const computedFitZoom = Math.max(
    0.35,
    Math.min(1.2, (containerWidth - 64) / Math.max(200, config.width)),
  );
  const zoom = fitToWidth ? computedFitZoom : manualZoom;

  const stepZoom = useCallback(
    (delta: number) => {
      setFitToWidth(false);
      setManualZoom((prev) => {
        const base = fitToWidth ? computedFitZoom : prev;
        return Math.max(0.3, Math.min(2, Math.round((base + delta) * 20) / 20));
      });
    },
    [fitToWidth, computedFitZoom],
  );

  return (
    <section className="relative flex h-full flex-col bg-muted/35">
      {/* Preview Top Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-border bg-card/80 px-3 py-1.5 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-muted-foreground">分页预览</span>
          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground tabular-nums">
            {config.paginationMode === "long"
              ? "单张长图"
              : `共 ${pages.length} 页`}
          </span>
          {isPaginating && (
            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
              <Loader2 className="h-3 w-3 animate-spin" />
              排版测算中...
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant={fitToWidth ? "secondary" : "ghost"}
            size="xs"
            onClick={() => setFitToWidth(true)}
            title="自动适应预览区宽度"
          >
            <Maximize2 className="h-3 w-3" />
            适应
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            onClick={() => stepZoom(-0.1)}
            title="缩小预览"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </Button>
          <button
            type="button"
            onClick={() => {
              setFitToWidth(false);
              setManualZoom(1);
            }}
            className="min-w-11 text-center text-[11px] font-mono text-muted-foreground hover:text-foreground cursor-pointer tabular-nums"
            title="点击重置为 100%"
          >
            {Math.round(zoom * 100)}%
          </button>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            onClick={() => stepZoom(0.1)}
            title="放大预览"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* CORS Warning Banner */}
      {corsIssues.length > 0 && (
        <div className="flex items-start gap-2 border-b border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
          <div>
            <span className="font-medium">
              检测到 {corsIssues.length} 张外链图片未开启 CORS 跨域许可：
            </span>
            预览可见但浏览器安全策略可能阻止图片内嵌进导出文件。建议在左侧编辑器直接粘贴或拖入本地图片。
          </div>
        </div>
      )}

      {/* Local Image Warning Banner */}
      {localImageIssues.length > 0 && (
        <div className="flex items-start gap-2 border-b border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
          <div>
            <span className="font-medium">
              有 {localImageIssues.length} 张本地图片未能读取：
            </span>
            <span className="font-mono text-[11px]">
              {localImageIssues.slice(0, 3).join("、")}
              {localImageIssues.length > 3 ? ` 等 ${localImageIssues.length} 项` : ""}
            </span>
            。请确认已开启扩展「允许访问文件网址」权限，或通过上方「打开目录 / 输入本地文件路径」加载文档以解析相对路径图片。
          </div>
        </div>
      )}

      {/* Error Banner */}
      {error && (
        <div className="border-b border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          渲染或分页异常：{error}
        </div>
      )}

      {/* Scrollable Page List */}
      <div
        ref={viewportRef}
        className="flex-1 overflow-auto p-6"
        style={{
          backgroundImage:
            "radial-gradient(circle, color-mix(in srgb, var(--foreground) 12%, transparent) 1px, transparent 1px)",
          backgroundSize: "18px 18px",
        }}
      >
        <div className="flex flex-col items-center gap-7 pb-10">
          {pages.map((page) => (
            <PageCard
              key={`${page.index}-${pages.length}`}
              page={page}
              totalPages={pages.length}
              title={title}
              config={config}
              zoom={zoom}
              registerPageElement={registerPageElement}
            />
          ))}
        </div>
      </div>

      {/* Offscreen Measurement Stage (Always mounted & unscaled) */}
      <div
        ref={stageRef}
        aria-hidden="true"
        style={{
          position: "fixed",
          left: "-99999px",
          top: 0,
          visibility: "hidden",
          pointerEvents: "none",
          zIndex: -1,
        }}
      />
    </section>
  );
}
