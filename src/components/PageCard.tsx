import React, { useEffect, useRef, useState } from "react";
import { Check, Copy, Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getFontCssFamily } from "@/constants/presets";
import { getThemeMeta } from "@/constants/themes";
import { formatCurrentDate, resolveTemplate } from "@/lib/markdown/metadata";
import {
  copyPageToClipboard,
  downloadBlob,
  getExtensionForFormat,
  renderPageToBlob,
} from "@/lib/export/snapdom";
import type { AppConfig, PaginatedPage } from "@/types/config";

interface PageCardProps {
  page: PaginatedPage;
  totalPages: number;
  title: string;
  config: AppConfig;
  zoom: number;
  registerPageElement: (index: number, el: HTMLDivElement | null) => void;
}

export function PageCard({
  page,
  totalPages,
  title,
  config,
  zoom,
  registerPageElement,
}: PageCardProps) {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const [measuredHeight, setMeasuredHeight] = useState<number>(config.height);
  const [downloading, setDownloading] = useState(false);
  const [copying, setCopying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const themeMeta = getThemeMeta(config.themeId);
  const accent = config.typography.accentColor || themeMeta.defaultAccent;
  const codeClass =
    themeMeta.codeTheme === "dark" ? "md2pic-code-dark" : "md2pic-code-light";

  const isLong = config.paginationMode === "long";
  const hideChrome = page.index === 0 && config.hideHeaderFooterOnFirstPage;
  const showHeader = config.header.enabled && !hideChrome;
  const showFooter = config.footer.enabled && !hideChrome;

  const templateCtx = {
    page: page.index + 1,
    total: totalPages,
    title,
    date: formatCurrentDate(),
  };

  useEffect(() => {
    const el = pageRef.current;
    registerPageElement(page.index, el);
    return () => registerPageElement(page.index, null);
  }, [page.index, registerPageElement]);

  useEffect(() => {
    const el = pageRef.current;
    if (!el) return;
    if (!isLong) {
      setMeasuredHeight(config.height);
      return;
    }

    const update = () => {
      setMeasuredHeight(el.offsetHeight || config.height);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isLong, config.height, page.html, config]);

  const handleDownloadSingle = async () => {
    const el = pageRef.current;
    if (!el || downloading) return;
    setDownloading(true);
    setActionError(null);
    try {
      const blob = await renderPageToBlob(el, config);
      const ext = getExtensionForFormat(config.exportFormat);
      const safeTitle = title.replace(/[\\/:*?"<>|]/g, "_").slice(0, 40) || "md2pic";
      const filename =
        totalPages === 1
          ? `${safeTitle}.${ext}`
          : `${safeTitle}-p${String(page.index + 1).padStart(2, "0")}.${ext}`;
      downloadBlob(blob, filename);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "导出失败");
    } finally {
      setDownloading(false);
    }
  };

  const handleCopySingle = async () => {
    const el = pageRef.current;
    if (!el || copying) return;
    setCopying(true);
    setActionError(null);
    try {
      await copyPageToClipboard(el, config);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "复制失败");
    } finally {
      setCopying(false);
    }
  };

  const scaledWidth = Math.round(config.width * zoom);
  const scaledHeight = Math.round(measuredHeight * zoom);

  const pageStyle: React.CSSProperties & Record<`--${string}`, string> = {
    width: `${config.width}px`,
    height: isLong ? "auto" : `${config.height}px`,
    minHeight: isLong ? `${config.height}px` : undefined,
    padding: `${config.margins.top}px ${config.margins.right}px ${config.margins.bottom}px ${config.margins.left}px`,
    transform: `scale(${zoom})`,
    transformOrigin: "top left",
    "--md-font-family": getFontCssFamily(config.typography.fontFamily),
    "--md-font-size": `${config.typography.fontSize}px`,
    "--md-line-height": String(config.typography.lineHeight),
    "--md-accent": accent,
  };

  return (
    <div className="flex flex-col items-center">
      {/* Page Action Header */}
      <div
        style={{ width: `${scaledWidth}px` }}
        className="mb-1.5 flex items-center justify-between gap-2 text-xs text-muted-foreground"
      >
        <div className="flex items-center gap-2">
          <span className="font-medium text-foreground/80">
            {isLong
              ? "单张长图"
              : `第 ${page.index + 1} / ${totalPages} 页`}
          </span>
          {!isLong && (
            <span className="text-[11px] tabular-nums opacity-75">
              内容 {page.contentHeight}/{page.availableHeight}px
            </span>
          )}
          {page.hasOverflowWarning && (
            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
              已自适应缩放防溢出
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {actionError && (
            <span className="text-[11px] text-destructive mr-1">{actionError}</span>
          )}
          <Button
            variant="outline"
            size="xs"
            disabled={copying}
            onClick={handleCopySingle}
            title="复制本页图片到剪贴板"
          >
            {copying ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : copied ? (
              <Check className="h-3 w-3 text-emerald-600" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            {copied ? "已复制" : "复制"}
          </Button>
          <Button
            variant="outline"
            size="xs"
            disabled={downloading}
            onClick={handleDownloadSingle}
            title="下载本页图片"
          >
            {downloading ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Download className="h-3 w-3" />
            )}
            下载
          </Button>
        </div>
      </div>

      {/* Scaled Frame */}
      <div
        style={{
          width: `${scaledWidth}px`,
          height: `${scaledHeight}px`,
        }}
        className="relative rounded-sm shadow-lg ring-1 ring-black/10 overflow-hidden bg-white"
      >
        <div
          ref={pageRef}
          style={pageStyle}
          className={`md2pic-page md2pic-theme-${config.themeId} ${codeClass}`}
        >
          {showHeader && (
            <div
              className={`md2pic-header${config.header.showDivider ? " has-divider" : ""}`}
            >
              <div className="md2pic-slot-left">
                {resolveTemplate(config.header.left, templateCtx) || "\u00a0"}
              </div>
              <div className="md2pic-slot-center">
                {resolveTemplate(config.header.center, templateCtx)}
              </div>
              <div className="md2pic-slot-right">
                {resolveTemplate(config.header.right, templateCtx) || "\u00a0"}
              </div>
            </div>
          )}

          <div
            className="md2pic-content"
            dangerouslySetInnerHTML={{ __html: page.html }}
          />

          {showFooter && (
            <div
              className={`md2pic-footer${config.footer.showDivider ? " has-divider" : ""}`}
            >
              <div className="md2pic-slot-left">
                {resolveTemplate(config.footer.left, templateCtx) || "\u00a0"}
              </div>
              <div className="md2pic-slot-center">
                {resolveTemplate(config.footer.center, templateCtx)}
              </div>
              <div className="md2pic-slot-right">
                {resolveTemplate(config.footer.right, templateCtx) || "\u00a0"}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
