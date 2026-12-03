import type { AppConfig, FontFamilyId, SizePresetId } from "@/types/config";

export interface SizePreset {
  id: Exclude<SizePresetId, "custom">;
  label: string;
  width: number;
  height: number;
  ratioLabel: string;
}

export const SIZE_PRESETS: SizePreset[] = [
  { id: "xhs-3-4", label: "小红书 3:4", width: 540, height: 720, ratioLabel: "3:4" },
  { id: "phone-9-16", label: "手机竖屏 9:16", width: 450, height: 800, ratioLabel: "9:16" },
  { id: "square-1-1", label: "方形卡片 1:1", width: 600, height: 600, ratioLabel: "1:1" },
  { id: "a4", label: "A4 文档", width: 794, height: 1123, ratioLabel: "A4" },
  { id: "ppt-16-9", label: "PPT 16:9", width: 960, height: 540, ratioLabel: "16:9" },
];

export interface DpiPreset {
  value: number;
  label: string;
}

export const DPI_PRESETS: DpiPreset[] = [
  { value: 96, label: "96 DPI (1×)" },
  { value: 144, label: "144 DPI (1.5×)" },
  { value: 192, label: "192 DPI (2×)" },
  { value: 300, label: "300 DPI (印刷)" },
];

export interface FontOption {
  id: FontFamilyId;
  label: string;
  cssFamily: string;
}

export const FONT_OPTIONS: FontOption[] = [
  {
    id: "sans",
    label: "现代无衬线",
    cssFamily:
      '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", "Inter", system-ui, -apple-system, sans-serif',
  },
  {
    id: "serif",
    label: "优雅衬线",
    cssFamily:
      '"Noto Serif SC", "Source Han Serif SC", "Songti SC", "STSong", Georgia, "Times New Roman", serif',
  },
  {
    id: "fangsong",
    label: "仿宋/楷书韵",
    cssFamily:
      '"FangSong", "STFangsong", "Kaiti SC", "STKaiti", "Noto Serif SC", Georgia, serif',
  },
  {
    id: "mono",
    label: "等宽极客",
    cssFamily:
      '"JetBrains Mono", "Fira Code", "SF Mono", "Cascadia Code", "Noto Sans Mono CJK SC", ui-monospace, monospace',
  },
];

export const HEADER_FOOTER_VARIABLES = [
  { token: "{page}", desc: "当前页码" },
  { token: "{total}", desc: "总页数" },
  { token: "{title}", desc: "文档首行 H1 标题" },
  { token: "{date}", desc: "当前日期 (YYYY-MM-DD)" },
];

export const DEFAULT_CONFIG: AppConfig = {
  presetId: "xhs-3-4",
  width: 540,
  height: 720,
  paginationMode: "paginated",
  margins: {
    top: 36,
    right: 36,
    bottom: 36,
    left: 36,
    locked: true,
  },
  header: {
    enabled: true,
    left: "{title}",
    center: "",
    right: "{date}",
    showDivider: true,
  },
  footer: {
    enabled: true,
    left: "md2pic",
    center: "",
    right: "{page} / {total}",
    showDivider: true,
  },
  hideHeaderFooterOnFirstPage: false,
  themeId: "minimal",
  typography: {
    fontFamily: "sans",
    fontSize: 15,
    lineHeight: 1.75,
    accentColor: "",
  },
  exportFormat: "png",
  dpi: 192,
  writePngDpi: true,
};

export function getFontCssFamily(id: FontFamilyId): string {
  return FONT_OPTIONS.find((f) => f.id === id)?.cssFamily ?? FONT_OPTIONS[0]!.cssFamily;
}
