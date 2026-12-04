import React, { useEffect, useRef, useState } from "react";
import {
  Archive,
  Check,
  ClipboardPaste,
  Download,
  FileDown,
  FileUp,
  Lock,
  RotateCcw,
  ScrollText,
  Sparkles,
  SplitSquareVertical,
  Unlock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  DPI_PRESETS,
  FONT_OPTIONS,
  SIZE_PRESETS,
} from "@/constants/presets";
import { getThemeMeta, THEMES } from "@/constants/themes";
import type {
  AppConfig,
  ExportFormat,
  FontFamilyId,
  SizePresetId,
  ThemeId,
} from "@/types/config";

type PasteStatus = "idle" | "success" | "empty" | "error";

interface ToolbarProps {
  config: AppConfig;
  pageCount: number;
  exportProgress: { current: number; total: number } | null;
  onChangeConfig: (updater: (prev: AppConfig) => AppConfig) => void;
  onImportMarkdown: (content: string) => void;
  onExportMarkdown: () => void;
  onResetAll: () => void;
  onExportAll: () => void;
}

export function Toolbar({
  config,
  pageCount,
  exportProgress,
  onChangeConfig,
  onImportMarkdown,
  onExportMarkdown,
  onResetAll,
  onExportAll,
}: ToolbarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pasteStatus, setPasteStatus] = useState<PasteStatus>("idle");
  const [isPasting, setIsPasting] = useState(false);
  const pasteTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pasteTimerRef.current !== null) {
        window.clearTimeout(pasteTimerRef.current);
      }
    };
  }, []);

  const currentTheme = getThemeMeta(config.themeId);
  const effectiveAccent = config.typography.accentColor || currentTheme.defaultAccent;
  const scaleFactor = config.dpi / 96;
  const outWidthPx = Math.round(config.width * scaleFactor);
  const outHeightPx = Math.round(config.height * scaleFactor);
  const isCustomDpi = !DPI_PRESETS.some((p) => p.value === config.dpi);

  const handlePresetChange = (presetId: SizePresetId) => {
    if (presetId === "custom") {
      onChangeConfig((prev) => ({ ...prev, presetId: "custom" }));
      return;
    }
    const preset = SIZE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    onChangeConfig((prev) => ({
      ...prev,
      presetId,
      width: preset.width,
      height: preset.height,
    }));
  };

  const handleDimensionChange = (field: "width" | "height", raw: string) => {
    const val = Math.max(200, Math.min(2400, Number(raw) || 200));
    onChangeConfig((prev) => ({
      ...prev,
      presetId: "custom",
      [field]: val,
    }));
  };

  const handleMarginChange = (
    side: "top" | "right" | "bottom" | "left",
    raw: string,
  ) => {
    const val = Math.max(0, Math.min(160, Number(raw) || 0));
    onChangeConfig((prev) => {
      if (prev.margins.locked) {
        return {
          ...prev,
          margins: { top: val, right: val, bottom: val, left: val, locked: true },
        };
      }
      return {
        ...prev,
        margins: { ...prev.margins, [side]: val },
      };
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onImportMarkdown(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const flashPasteStatus = (status: PasteStatus) => {
    if (pasteTimerRef.current !== null) {
      window.clearTimeout(pasteTimerRef.current);
    }
    setPasteStatus(status);
    pasteTimerRef.current = window.setTimeout(() => {
      setPasteStatus("idle");
      pasteTimerRef.current = null;
    }, 1800);
  };

  const handlePasteReplace = async () => {
    if (isPasting) return;
    if (!navigator.clipboard?.readText) {
      flashPasteStatus("error");
      return;
    }
    setIsPasting(true);
    try {
      const text = await navigator.clipboard.readText();
      if (!text) {
        flashPasteStatus("empty");
        return;
      }
      onImportMarkdown(text);
      flashPasteStatus("success");
    } catch {
      flashPasteStatus("error");
    } finally {
      setIsPasting(false);
    }
  };

  const isExporting = exportProgress !== null;

  return (
    <header className="shrink-0 border-b border-border bg-card text-card-foreground shadow-xs">
      {/* Row 1: Core Canvas, Theme, DPI & Export */}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 px-3 py-2 border-b border-border/70">
        {/* Brand + File I/O */}
        <div className="flex items-center gap-1.5 pr-2.5 border-r border-border">
          <div className="flex items-center gap-1.5 font-semibold text-sm tracking-tight text-foreground mr-1">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Sparkles className="h-3.5 w-3.5" />
            </span>
            <span>md2pic</span>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".md,.markdown,.txt"
            className="hidden"
            onChange={handleFileChange}
          />
          <Button
            variant="outline"
            size="xs"
            onClick={() => fileInputRef.current?.click()}
            title="导入本地 Markdown 文件"
          >
            <FileUp className="h-3 w-3" />
            导入
          </Button>
          <Button
            variant="outline"
            size="xs"
            onClick={onExportMarkdown}
            title="下载当前 Markdown 源码"
          >
            <FileDown className="h-3 w-3" />
            保存.md
          </Button>
          <Button
            variant="ghost"
            size="xs"
            onClick={onResetAll}
            title="恢复默认示例与默认设置"
          >
            <RotateCcw className="h-3 w-3" />
            重置
          </Button>
          <Button
            variant="ghost"
            size="xs"
            disabled={isPasting}
            onClick={handlePasteReplace}
            title={
              pasteStatus === "error"
                ? "无法读取剪贴板，请确认已授予浏览器剪贴板读取权限"
                : "读取剪贴板内容并替换当前文本"
            }
          >
            {pasteStatus === "success" ? (
              <Check className="h-3 w-3 text-emerald-600" />
            ) : (
              <ClipboardPaste className="h-3 w-3" />
            )}
            {pasteStatus === "success"
              ? "已替换"
              : pasteStatus === "empty"
                ? "剪贴板为空"
                : pasteStatus === "error"
                  ? "读取失败"
                  : "粘贴替换"}
          </Button>
        </div>

        {/* Size Preset + Width/Height + Pagination Mode */}
        <div className="flex items-center gap-1.5 pr-2.5 border-r border-border">
          <span className="text-[11px] font-medium text-muted-foreground">尺寸</span>
          <NativeSelect
            aria-label="尺寸预设"
            value={config.presetId}
            onChange={(e) => handlePresetChange(e.target.value as SizePresetId)}
          >
            {SIZE_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label} ({preset.width}×{preset.height})
              </option>
            ))}
            <option value="custom">自定义尺寸</option>
          </NativeSelect>

          <div className="flex items-center gap-1">
            <Input
              type="number"
              aria-label="画布宽度"
              min={200}
              max={2400}
              value={config.width}
              onChange={(e) => handleDimensionChange("width", e.target.value)}
              className="w-16 text-center tabular-nums"
              title="逻辑宽度 (CSS px)"
            />
            <span className="text-xs text-muted-foreground">×</span>
            <Input
              type="number"
              aria-label="画布高度"
              min={200}
              max={2400}
              disabled={config.paginationMode === "long"}
              value={config.height}
              onChange={(e) => handleDimensionChange("height", e.target.value)}
              className="w-16 text-center tabular-nums"
              title={
                config.paginationMode === "long"
                  ? "长图模式下高度自适应内容"
                  : "单页逻辑高度 (CSS px)"
              }
            />
          </div>

          <div className="inline-flex rounded-md border border-input bg-muted/40 p-0.5">
            <button
              type="button"
              onClick={() =>
                onChangeConfig((p) => ({ ...p, paginationMode: "paginated" }))
              }
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                config.paginationMode === "paginated"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              title="按设定高度智能切分为多张图片"
            >
              <SplitSquareVertical className="h-3 w-3" />
              分页
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeConfig((p) => ({ ...p, paginationMode: "long" }))
              }
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                config.paginationMode === "long"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              title="整篇文档导出为一张长图"
            >
              <ScrollText className="h-3 w-3" />
              长图
            </button>
          </div>
        </div>

        {/* Theme */}
        <div className="flex items-center gap-1.5 pr-2.5 border-r border-border">
          <span className="text-[11px] font-medium text-muted-foreground">主题</span>
          <span
            className="h-3.5 w-3.5 rounded-full border border-border shrink-0"
            style={{ backgroundColor: currentTheme.swatch }}
          />
          <NativeSelect
            aria-label="主题选择"
            value={config.themeId}
            onChange={(e) =>
              onChangeConfig((prev) => ({
                ...prev,
                themeId: e.target.value as ThemeId,
              }))
            }
          >
            {THEMES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </NativeSelect>
        </div>

        {/* Export Format, DPI & Batch Download */}
        <div className="flex items-center gap-1.5 ml-auto">
          <NativeSelect
            aria-label="导出图片格式"
            value={config.exportFormat}
            onChange={(e) =>
              onChangeConfig((prev) => ({
                ...prev,
                exportFormat: e.target.value as ExportFormat,
              }))
            }
          >
            <option value="png">PNG</option>
            <option value="jpeg">JPEG</option>
            <option value="webp">WebP</option>
          </NativeSelect>

          <NativeSelect
            aria-label="DPI 预设"
            value={isCustomDpi ? "custom" : String(config.dpi)}
            onChange={(e) => {
              if (e.target.value === "custom") return;
              onChangeConfig((prev) => ({ ...prev, dpi: Number(e.target.value) }));
            }}
          >
            {DPI_PRESETS.map((d) => (
              <option key={d.value} value={String(d.value)}>
                {d.label}
              </option>
            ))}
            {isCustomDpi && <option value="custom">自定义 {config.dpi} DPI</option>}
          </NativeSelect>

          <Input
            type="number"
            aria-label="自定义 DPI"
            min={72}
            max={600}
            step={12}
            value={config.dpi}
            onChange={(e) => {
              const nextDpi = Math.max(72, Math.min(600, Number(e.target.value) || 96));
              onChangeConfig((prev) => ({ ...prev, dpi: nextDpi }));
            }}
            className="w-15 text-center tabular-nums"
            title="导出 DPI（96 DPI = 1×）"
          />

          <span
            className="hidden xl:inline-flex items-center rounded bg-muted px-2 py-0.5 text-[11px] font-mono text-muted-foreground tabular-nums"
            title="按当前宽高与 DPI 实际生成的图片像素尺寸"
          >
            {outWidthPx}×
            {config.paginationMode === "long" ? "自适应" : outHeightPx}px
          </span>

          <Button
            size="sm"
            disabled={isExporting || pageCount === 0}
            onClick={onExportAll}
            className="ml-1"
          >
            {config.paginationMode === "long" || pageCount <= 1 ? (
              <Download className="h-3.5 w-3.5" />
            ) : (
              <Archive className="h-3.5 w-3.5" />
            )}
            {isExporting
              ? `导出中 ${exportProgress.current}/${exportProgress.total}`
              : config.paginationMode === "long" || pageCount <= 1
                ? "导出图片"
                : `打包导出 (${pageCount}页)`}
          </Button>
        </div>
      </div>

      {/* Row 2: Margins, Typography, Header & Footer (Fully Expanded) */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 bg-muted/25 px-3 py-1.5 text-xs">
        {/* Margins */}
        <div className="flex items-center gap-1 pr-2.5 border-r border-border">
          <span className="text-[11px] font-medium text-muted-foreground mr-0.5">
            边距
          </span>
          {(
            [
              ["top", "上"],
              ["right", "右"],
              ["bottom", "下"],
              ["left", "左"],
            ] as const
          ).map(([side, label]) => (
            <label key={side} className="inline-flex items-center gap-0.5">
              <span className="text-[10px] text-muted-foreground">{label}</span>
              <Input
                type="number"
                min={0}
                max={160}
                value={config.margins[side]}
                onChange={(e) => handleMarginChange(side, e.target.value)}
                className="h-6 w-12 px-1 text-center text-[11px] tabular-nums"
              />
            </label>
          ))}
          <Button
            variant={config.margins.locked ? "secondary" : "ghost"}
            size="icon"
            className="h-6 w-6"
            onClick={() =>
              onChangeConfig((prev) => ({
                ...prev,
                margins: { ...prev.margins, locked: !prev.margins.locked },
              }))
            }
            title={config.margins.locked ? "已锁定四边同步修改" : "独立设置四边边距"}
          >
            {config.margins.locked ? (
              <Lock className="h-3 w-3" />
            ) : (
              <Unlock className="h-3 w-3" />
            )}
          </Button>
        </div>

        {/* Typography */}
        <div className="flex items-center gap-1.5 pr-2.5 border-r border-border">
          <span className="text-[11px] font-medium text-muted-foreground">排版</span>
          <NativeSelect
            aria-label="字体"
            value={config.typography.fontFamily}
            onChange={(e) =>
              onChangeConfig((prev) => ({
                ...prev,
                typography: {
                  ...prev.typography,
                  fontFamily: e.target.value as FontFamilyId,
                },
              }))
            }
            className="h-6 text-[11px]"
          >
            {FONT_OPTIONS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </NativeSelect>

          <label className="inline-flex items-center gap-1" title="正文字号 (px)">
            <span className="text-[10px] text-muted-foreground">字号</span>
            <Input
              type="number"
              min={11}
              max={26}
              value={config.typography.fontSize}
              onChange={(e) =>
                onChangeConfig((prev) => ({
                  ...prev,
                  typography: {
                    ...prev.typography,
                    fontSize: Math.max(11, Math.min(26, Number(e.target.value) || 15)),
                  },
                }))
              }
              className="h-6 w-12 px-1 text-center text-[11px] tabular-nums"
            />
          </label>

          <label className="inline-flex items-center gap-1" title="行高倍数">
            <span className="text-[10px] text-muted-foreground">行高</span>
            <Input
              type="number"
              min={1.2}
              max={2.4}
              step={0.05}
              value={config.typography.lineHeight}
              onChange={(e) =>
                onChangeConfig((prev) => ({
                  ...prev,
                  typography: {
                    ...prev.typography,
                    lineHeight: Math.max(
                      1.2,
                      Math.min(2.4, Number(e.target.value) || 1.75),
                    ),
                  },
                }))
              }
              className="h-6 w-13 px-1 text-center text-[11px] tabular-nums"
            />
          </label>

          <label className="inline-flex items-center gap-1" title="主题强调色">
            <input
              type="color"
              aria-label="强调色"
              value={effectiveAccent}
              onChange={(e) =>
                onChangeConfig((prev) => ({
                  ...prev,
                  typography: { ...prev.typography, accentColor: e.target.value },
                }))
              }
              className="h-6 w-6 cursor-pointer rounded border border-input bg-background p-0.5"
            />
          </label>
          {config.typography.accentColor && (
            <button
              type="button"
              onClick={() =>
                onChangeConfig((prev) => ({
                  ...prev,
                  typography: { ...prev.typography, accentColor: "" },
                }))
              }
              className="text-[10px] text-muted-foreground hover:text-foreground underline cursor-pointer"
              title="恢复当前主题默认强调色"
            >
              默认色
            </button>
          )}
        </div>

        {/* Header */}
        <div className="flex items-center gap-1 pr-2.5 border-r border-border">
          <Switch
            checked={config.header.enabled}
            onCheckedChange={(enabled) =>
              onChangeConfig((prev) => ({
                ...prev,
                header: { ...prev.header, enabled },
              }))
            }
            label="启用页眉"
          />
          <span className="text-[11px] font-medium text-muted-foreground">页眉</span>
          <Input
            disabled={!config.header.enabled}
            value={config.header.left}
            placeholder="左"
            onChange={(e) =>
              onChangeConfig((prev) => ({
                ...prev,
                header: { ...prev.header, left: e.target.value },
              }))
            }
            className="h-6 w-20 px-1.5 text-[11px]"
          />
          <Input
            disabled={!config.header.enabled}
            value={config.header.center}
            placeholder="中"
            onChange={(e) =>
              onChangeConfig((prev) => ({
                ...prev,
                header: { ...prev.header, center: e.target.value },
              }))
            }
            className="h-6 w-16 px-1.5 text-[11px]"
          />
          <Input
            disabled={!config.header.enabled}
            value={config.header.right}
            placeholder="右"
            onChange={(e) =>
              onChangeConfig((prev) => ({
                ...prev,
                header: { ...prev.header, right: e.target.value },
              }))
            }
            className="h-6 w-20 px-1.5 text-[11px]"
          />
          <button
            type="button"
            disabled={!config.header.enabled}
            onClick={() =>
              onChangeConfig((prev) => ({
                ...prev,
                header: { ...prev.header, showDivider: !prev.header.showDivider },
              }))
            }
            className={`h-6 px-1.5 rounded border text-[10px] cursor-pointer disabled:opacity-40 ${
              config.header.showDivider
                ? "border-primary/40 bg-primary/10 text-foreground"
                : "border-input text-muted-foreground"
            }`}
            title="页眉分隔线"
          >
            线
          </button>
        </div>

        {/* Footer + First-Page Hide + Variables Hint */}
        <div className="flex items-center gap-1">
          <Switch
            checked={config.footer.enabled}
            onCheckedChange={(enabled) =>
              onChangeConfig((prev) => ({
                ...prev,
                footer: { ...prev.footer, enabled },
              }))
            }
            label="启用页脚"
          />
          <span className="text-[11px] font-medium text-muted-foreground">页脚</span>
          <Input
            disabled={!config.footer.enabled}
            value={config.footer.left}
            placeholder="左"
            onChange={(e) =>
              onChangeConfig((prev) => ({
                ...prev,
                footer: { ...prev.footer, left: e.target.value },
              }))
            }
            className="h-6 w-20 px-1.5 text-[11px]"
          />
          <Input
            disabled={!config.footer.enabled}
            value={config.footer.center}
            placeholder="中"
            onChange={(e) =>
              onChangeConfig((prev) => ({
                ...prev,
                footer: { ...prev.footer, center: e.target.value },
              }))
            }
            className="h-6 w-16 px-1.5 text-[11px]"
          />
          <Input
            disabled={!config.footer.enabled}
            value={config.footer.right}
            placeholder="右"
            onChange={(e) =>
              onChangeConfig((prev) => ({
                ...prev,
                footer: { ...prev.footer, right: e.target.value },
              }))
            }
            className="h-6 w-24 px-1.5 text-[11px]"
          />
          <button
            type="button"
            disabled={!config.footer.enabled}
            onClick={() =>
              onChangeConfig((prev) => ({
                ...prev,
                footer: { ...prev.footer, showDivider: !prev.footer.showDivider },
              }))
            }
            className={`h-6 px-1.5 rounded border text-[10px] cursor-pointer disabled:opacity-40 ${
              config.footer.showDivider
                ? "border-primary/40 bg-primary/10 text-foreground"
                : "border-input text-muted-foreground"
            }`}
            title="页脚分隔线"
          >
            线
          </button>

          <label className="ml-1 inline-flex items-center gap-1 cursor-pointer select-none">
            <Switch
              checked={config.hideHeaderFooterOnFirstPage}
              onCheckedChange={(hide) =>
                onChangeConfig((prev) => ({
                  ...prev,
                  hideHeaderFooterOnFirstPage: hide,
                }))
              }
              label="首页隐藏页眉页脚"
            />
            <span className="text-[11px] text-muted-foreground">首页隐藏</span>
          </label>

          <span
            className="hidden 2xl:inline-block ml-1 text-[10px] text-muted-foreground font-mono"
            title="可用变量：{page} 页码、{total} 总页数、{title} 标题、{date} 日期"
          >
            变量: {"{page} {total} {title} {date}"}
          </span>
        </div>
      </div>
    </header>
  );
}
