import type { ThemeId } from "@/types/config";

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  description: string;
  swatch: string;
  pageBg: string;
  defaultAccent: string;
  codeTheme: "light" | "dark";
  mermaidTheme: "default" | "base" | "dark" | "forest" | "neutral";
  mermaidVariables: {
    darkMode: boolean;
    background: string;
    primaryColor: string;
    primaryTextColor: string;
    primaryBorderColor: string;
    lineColor: string;
    secondaryColor: string;
    tertiaryColor: string;
  };
}

export const THEMES: ThemeMeta[] = [
  {
    id: "minimal",
    name: "简约白",
    description: "干净通透，现代阅读体验",
    swatch: "#4F46E5",
    pageBg: "#FFFFFF",
    defaultAccent: "#4F46E5",
    codeTheme: "light",
    mermaidTheme: "base",
    mermaidVariables: {
      darkMode: false,
      background: "#FFFFFF",
      primaryColor: "#EEF2FF",
      primaryTextColor: "#1E293B",
      primaryBorderColor: "#6366F1",
      lineColor: "#64748B",
      secondaryColor: "#F8FAFC",
      tertiaryColor: "#F1F5F9",
    },
  },
  {
    id: "paper",
    name: "纸质暖色",
    description: "象牙纸底与赤陶点缀，适合长文阅读",
    swatch: "#B45309",
    pageBg: "#FAF6EE",
    defaultAccent: "#B45309",
    codeTheme: "light",
    mermaidTheme: "base",
    mermaidVariables: {
      darkMode: false,
      background: "#FAF6EE",
      primaryColor: "#F3E8D2",
      primaryTextColor: "#2C241B",
      primaryBorderColor: "#B45309",
      lineColor: "#786958",
      secondaryColor: "#F5EFE3",
      tertiaryColor: "#EFE6D5",
    },
  },
  {
    id: "dark-geek",
    name: "暗夜极客",
    description: "深邃炭黑背景，青绿荧光高亮",
    swatch: "#22D3EE",
    pageBg: "#13161C",
    defaultAccent: "#22D3EE",
    codeTheme: "dark",
    mermaidTheme: "dark",
    mermaidVariables: {
      darkMode: true,
      background: "#13161C",
      primaryColor: "#1E293B",
      primaryTextColor: "#E2E8F0",
      primaryBorderColor: "#22D3EE",
      lineColor: "#94A3B8",
      secondaryColor: "#1B212C",
      tertiaryColor: "#242C3A",
    },
  },
  {
    id: "xhs-fresh",
    name: "小红书清新",
    description: "珊瑚粉标题徽章与柔和卡片阴影",
    swatch: "#F43F5E",
    pageBg: "#FFFBFB",
    defaultAccent: "#F43F5E",
    codeTheme: "light",
    mermaidTheme: "base",
    mermaidVariables: {
      darkMode: false,
      background: "#FFFBFB",
      primaryColor: "#FFE4E6",
      primaryTextColor: "#27272A",
      primaryBorderColor: "#FB7185",
      lineColor: "#71717A",
      secondaryColor: "#FFF1F2",
      tertiaryColor: "#FEF2F2",
    },
  },
  {
    id: "academic",
    name: "学术论文",
    description: "居中标题与严谨三线表结构",
    swatch: "#1E3A8A",
    pageBg: "#FFFFFF",
    defaultAccent: "#1E3A8A",
    codeTheme: "light",
    mermaidTheme: "neutral",
    mermaidVariables: {
      darkMode: false,
      background: "#FFFFFF",
      primaryColor: "#EFF6FF",
      primaryTextColor: "#111827",
      primaryBorderColor: "#1E3A8A",
      lineColor: "#4B5563",
      secondaryColor: "#F9FAFB",
      tertiaryColor: "#F3F4F6",
    },
  },
  {
    id: "editorial",
    name: "杂志报刊",
    description: "高对比衬线感与刊物级标题线",
    swatch: "#991B1B",
    pageBg: "#FCFBF7",
    defaultAccent: "#991B1B",
    codeTheme: "light",
    mermaidTheme: "base",
    mermaidVariables: {
      darkMode: false,
      background: "#FCFBF7",
      primaryColor: "#FEF2F2",
      primaryTextColor: "#1C1917",
      primaryBorderColor: "#991B1B",
      lineColor: "#57534E",
      secondaryColor: "#F5F5F4",
      tertiaryColor: "#E7E5E4",
    },
  },
  {
    id: "business",
    name: "蓝调商务",
    description: "皇家蓝左竖线引导，适合汇报与周报",
    swatch: "#0284C7",
    pageBg: "#F8FAFC",
    defaultAccent: "#0284C7",
    codeTheme: "light",
    mermaidTheme: "base",
    mermaidVariables: {
      darkMode: false,
      background: "#F8FAFC",
      primaryColor: "#E0F2FE",
      primaryTextColor: "#0F172A",
      primaryBorderColor: "#0284C7",
      lineColor: "#475569",
      secondaryColor: "#F1F5F9",
      tertiaryColor: "#E2E8F0",
    },
  },
];

export function getThemeMeta(themeId: ThemeId): ThemeMeta {
  return THEMES.find((t) => t.id === themeId) ?? THEMES[0]!;
}
