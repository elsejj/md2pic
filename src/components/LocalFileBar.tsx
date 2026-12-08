import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  FileText,
  FolderOpen,
  HardDrive,
  RefreshCw,
  Settings,
  Unlink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { LocalFileSource } from "@/lib/localFiles";

interface LocalFileBarProps {
  fileSchemeAllowed: boolean | null;
  autoOpenLocalMd: boolean;
  localSource: LocalFileSource | null;
  localError: string | null;
  isLoadingLocal: boolean;
  onOpenPath: (path: string) => void;
  onOpenFile: () => void;
  onOpenDirectory: () => void;
  onSelectDirFile: (relPath: string) => void;
  onReload: () => void;
  onDetach: () => void;
  onOpenSettings: () => void;
  onRecheckPermission: () => void;
  onToggleAutoOpenLocalMd: (enabled: boolean) => void;
  onClearError: () => void;
}

export function LocalFileBar({
  fileSchemeAllowed,
  autoOpenLocalMd,
  localSource,
  localError,
  isLoadingLocal,
  onOpenPath,
  onOpenFile,
  onOpenDirectory,
  onSelectDirFile,
  onReload,
  onDetach,
  onOpenSettings,
  onRecheckPermission,
  onToggleAutoOpenLocalMd,
  onClearError,
}: LocalFileBarProps) {
  const [pathInput, setPathInput] = useState("");

  useEffect(() => {
    if (localSource?.kind === "file-url") {
      setPathInput(localSource.displayPath);
    }
  }, [localSource]);

  const handleSubmitPath = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = pathInput.trim();
    if (!trimmed) return;
    onOpenPath(trimmed);
  };

  const activeTitle =
    localSource?.kind === "file-url"
      ? localSource.displayPath
      : localSource?.kind === "dir-entry"
        ? `${localSource.dirName}/${localSource.relativePath}`
        : localSource?.fileName ?? "";

  return (
    <div className="shrink-0 border-b border-border bg-muted/20 text-xs">
      {fileSchemeAllowed === false && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-3 py-1.5 text-amber-950">
          <div className="flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
            <span>
              尚未开启「允许访问文件网址」权限：当前无法直接通过路径或{" "}
              <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">
                file://
              </code>{" "}
              读取本地文件与本地相对路径图片（仍可使用右侧「打开文件 / 打开目录」）。
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="xs"
              onClick={onOpenSettings}
              className="border-amber-300 bg-white text-amber-950 hover:bg-amber-100"
            >
              <Settings className="h-3 w-3" />
              前往开启权限
            </Button>
            <Button
              variant="ghost"
              size="xs"
              onClick={onRecheckPermission}
              className="text-amber-900 hover:bg-amber-100"
            >
              重新检测
            </Button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 px-3 py-1.5">
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
          <HardDrive className="h-3 w-3" />
          本地文件
        </span>

        <form onSubmit={handleSubmitPath} className="flex items-center gap-1 flex-1 min-w-60 max-w-xl">
          <Input
            value={pathInput}
            onChange={(e) => setPathInput(e.target.value)}
            placeholder="输入本地绝对路径或 file:// 地址，例如 /path/to/note.md"
            className="h-6 flex-1 text-[11px] font-mono"
            disabled={isLoadingLocal}
          />
          <Button
            type="submit"
            variant="outline"
            size="xs"
            disabled={isLoadingLocal || !pathInput.trim()}
          >
            读取
          </Button>
        </form>

        <Button
          variant="outline"
          size="xs"
          disabled={isLoadingLocal}
          onClick={onOpenFile}
          title="使用系统文件选择器打开本地 Markdown 文件"
        >
          <FileText className="h-3 w-3" />
          打开文件
        </Button>

        <Button
          variant="outline"
          size="xs"
          disabled={isLoadingLocal}
          onClick={onOpenDirectory}
          title="选择本地目录，可自动解析目录内相对路径图片"
        >
          <FolderOpen className="h-3 w-3" />
          打开目录
        </Button>

        {localSource?.kind === "dir-entry" && (
          <NativeSelect
            aria-label="目录 Markdown 文件列表"
            value={localSource.relativePath}
            onChange={(e) => onSelectDirFile(e.target.value)}
            className="h-6 max-w-64 text-[11px]"
          >
            {localSource.files.map((item) => (
              <option key={item.relativePath} value={item.relativePath}>
                {item.relativePath}
              </option>
            ))}
          </NativeSelect>
        )}

        <label
          className="inline-flex items-center gap-1.5 cursor-pointer select-none pl-1 border-l border-border"
          title="开启后，在 Chrome 中打开本地 .md / .markdown 文件时将自动跳转到 md2pic 界面"
        >
          <Switch
            checked={autoOpenLocalMd}
            onCheckedChange={onToggleAutoOpenLocalMd}
            label="自动接管本地 .md 文件"
          />
          <span className="text-[11px] text-muted-foreground">自动接管 .md</span>
        </label>

        {localSource && (
          <div className="flex items-center gap-1.5 ml-auto">
            <span
              className="inline-flex items-center gap-1 rounded bg-background border border-border px-2 py-0.5 text-[11px] font-medium text-foreground max-w-56 truncate"
              title={activeTitle}
            >
              {localSource.fileName}
            </span>
            <Button
              variant="ghost"
              size="xs"
              disabled={isLoadingLocal}
              onClick={onReload}
              title="重新从磁盘读取当前文件并刷新本地图片缓存"
            >
              <RefreshCw className={`h-3 w-3 ${isLoadingLocal ? "animate-spin" : ""}`} />
              重新读取
            </Button>
            <Button
              variant="ghost"
              size="xs"
              disabled={isLoadingLocal}
              onClick={onDetach}
              title="断开与当前本地文件的关联"
            >
              <Unlink className="h-3 w-3" />
              断开
            </Button>
          </div>
        )}
      </div>

      {localError && (
        <div className="flex items-center justify-between border-t border-destructive/30 bg-destructive/10 px-3 py-1 text-[11px] text-destructive">
          <span>{localError}</span>
          <button
            type="button"
            onClick={onClearError}
            className="underline cursor-pointer ml-2 shrink-0"
          >
            关闭
          </button>
        </div>
      )}
    </div>
  );
}
