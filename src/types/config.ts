export type PaginationMode = "paginated" | "long";

export type ExportFormat = "png" | "jpeg" | "webp";

export type FontFamilyId = "sans" | "serif" | "mono" | "fangsong";

export type ThemeId =
  | "minimal"
  | "paper"
  | "dark-geek"
  | "xhs-fresh"
  | "academic"
  | "editorial"
  | "business";

export type SizePresetId =
  | "xhs-3-4"
  | "phone-9-16"
  | "square-1-1"
  | "a4"
  | "ppt-16-9"
  | "custom";

export interface PageMargins {
  top: number;
  right: number;
  bottom: number;
  left: number;
  locked: boolean;
}

export interface HeaderFooterSlots {
  enabled: boolean;
  left: string;
  center: string;
  right: string;
  showDivider: boolean;
}

export interface TypographyConfig {
  fontFamily: FontFamilyId;
  fontSize: number;
  lineHeight: number;
  /** Empty string means use theme's built-in accent color */
  accentColor: string;
}

export interface AppConfig {
  presetId: SizePresetId;
  width: number;
  height: number;
  paginationMode: PaginationMode;
  margins: PageMargins;
  header: HeaderFooterSlots;
  footer: HeaderFooterSlots;
  hideHeaderFooterOnFirstPage: boolean;
  themeId: ThemeId;
  typography: TypographyConfig;
  exportFormat: ExportFormat;
  dpi: number;
  writePngDpi: boolean;
}

export interface PaginatedPage {
  index: number;
  html: string;
  contentHeight: number;
  availableHeight: number;
  hasOverflowWarning?: boolean;
}
