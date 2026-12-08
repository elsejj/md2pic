import React, { useCallback, useEffect, useRef } from "react";
import { EditorState } from "@codemirror/state";
import {
  EditorView,
  highlightActiveLine,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { defaultHighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { markdown } from "@codemirror/lang-markdown";
import { languages } from "@codemirror/language-data";
import { searchKeymap } from "@codemirror/search";
import {
  GitBranch,
  ImagePlus,
  MessageSquareQuote,
  ScissorsLineDashed,
  Sigma,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FsFileHandle } from "@/lib/localFiles";

interface EditorPaneProps {
  value: string;
  onChange: (next: string) => void;
  onImportMarkdownFile?: (file: File, handle?: FsFileHandle) => void;
}

const EDITOR_THEME = EditorView.theme({
  "&": {
    height: "100%",
    fontSize: "13.5px",
    backgroundColor: "var(--background)",
    color: "var(--foreground)",
  },
  ".cm-scroller": {
    overflow: "auto",
    fontFamily:
      '"JetBrains Mono", "Fira Code", "PingFang SC", "Microsoft YaHei", ui-monospace, monospace',
    lineHeight: "1.65",
    padding: "10px 0",
  },
  ".cm-content": {
    padding: "0 14px",
    caretColor: "var(--primary)",
  },
  ".cm-gutters": {
    backgroundColor: "var(--background)",
    color: "var(--muted-foreground)",
    borderRight: "1px solid var(--border)",
    paddingRight: "4px",
  },
  ".cm-activeLine": {
    backgroundColor: "color-mix(in srgb, var(--primary) 5%, transparent)",
  },
  ".cm-activeLineGutter": {
    backgroundColor: "color-mix(in srgb, var(--primary) 7%, transparent)",
  },
  "&.cm-focused": {
    outline: "none",
  },
});

export function EditorPane({ value, onChange, onImportMarkdownFile }: EditorPaneProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const onImportMarkdownFileRef = useRef(onImportMarkdownFile);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  onChangeRef.current = onChange;
  onImportMarkdownFileRef.current = onImportMarkdownFile;

  const insertSnippet = useCallback((snippet: string) => {
    const view = viewRef.current;
    if (!view) return;
    const { from, to } = view.state.selection.main;
    view.dispatch({
      changes: { from, to, insert: snippet },
      selection: { anchor: from + snippet.length },
    });
    view.focus();
  }, []);

  const handleImageFiles = useCallback(
    (files: FileList | File[]) => {
      for (const file of Array.from(files)) {
        if (!file.type.startsWith("image/")) continue;
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === "string") {
            const alt = file.name.replace(/\.[^.]+$/, "") || "image";
            insertSnippet(`\n![${alt}](${reader.result})\n`);
          }
        };
        reader.readAsDataURL(file);
      }
    },
    [insertSnippet],
  );

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        highlightActiveLine(),
        history(),
        EditorView.lineWrapping,
        markdown({ codeLanguages: languages }),
        syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
        keymap.of([
          ...defaultKeymap,
          ...historyKeymap,
          ...searchKeymap,
          indentWithTab,
        ]),
        EDITOR_THEME,
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
        EditorView.domEventHandlers({
          paste: (event) => {
            const items = event.clipboardData?.items;
            if (!items) return false;
            const imageFiles: File[] = [];
            for (const item of Array.from(items)) {
              if (item.kind === "file" && item.type.startsWith("image/")) {
                const file = item.getAsFile();
                if (file) imageFiles.push(file);
              }
            }
            if (imageFiles.length > 0) {
              event.preventDefault();
              handleImageFiles(imageFiles);
              return true;
            }
            return false;
          },
          drop: (event) => {
            const files = event.dataTransfer?.files;
            if (!files || files.length === 0) return false;
            const fileList = Array.from(files);
            const hasImage = fileList.some((f) => f.type.startsWith("image/"));
            if (hasImage) {
              event.preventDefault();
              handleImageFiles(files);
              return true;
            }
            const mdFile = fileList.find((f) => /\.(md|markdown|txt)$/i.test(f.name));
            if (mdFile && onImportMarkdownFileRef.current) {
              event.preventDefault();
              const items = event.dataTransfer?.items;
              const matchedItem = items
                ? Array.from(items).find((item) => item.kind === "file")
                : undefined;
              const getHandle = (
                matchedItem as
                  | (DataTransferItem & {
                      getAsFileSystemHandle?: () => Promise<FsFileHandle | null>;
                    })
                  | undefined
              )?.getAsFileSystemHandle;

              if (typeof getHandle === "function") {
                void getHandle
                  .call(matchedItem)
                  .then((handle) => {
                    onImportMarkdownFileRef.current?.(
                      mdFile,
                      handle?.kind === "file" ? handle : undefined,
                    );
                  })
                  .catch(() => {
                    onImportMarkdownFileRef.current?.(mdFile);
                  });
              } else {
                onImportMarkdownFileRef.current(mdFile);
              }
              return true;
            }
            return false;
          },
        }),
      ],
    });

    const view = new EditorView({
      state,
      parent: host,
    });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, [handleImageFiles]);

  // Synchronize external resets / file imports
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  const lineCount = value ? value.split(/\r?\n/).length : 0;

  return (
    <section className="flex h-full flex-col bg-background">
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-border bg-muted/20 px-2.5 py-1.5">
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[11px] font-semibold text-muted-foreground mr-1">
            Markdown 源码
          </span>
          <Button
            variant="ghost"
            size="xs"
            onClick={() => insertSnippet("\n<!-- pagebreak -->\n")}
            title="插入手动分页符"
          >
            <ScissorsLineDashed className="h-3 w-3" />
            分页符
          </Button>
          <Button
            variant="ghost"
            size="xs"
            onClick={() => insertSnippet("\n$$\n\\int_0^1 x^2\\,dx = \\frac{1}{3}\n$$\n")}
            title="插入块级 LaTeX 公式"
          >
            <Sigma className="h-3 w-3" />
            公式
          </Button>
          <Button
            variant="ghost"
            size="xs"
            onClick={() =>
              insertSnippet(
                "\n```mermaid\nflowchart TD\n  A[开始] --> B[处理]\n  B --> C[完成]\n```\n",
              )
            }
            title="插入 Mermaid 图表"
          >
            <GitBranch className="h-3 w-3" />
            Mermaid
          </Button>
          <Button
            variant="ghost"
            size="xs"
            onClick={() => insertSnippet("\n> [!TIP]\n> 在此处输入提示内容\n")}
            title="插入提示块"
          >
            <MessageSquareQuote className="h-3 w-3" />
            提示块
          </Button>
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) handleImageFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <Button
            variant="ghost"
            size="xs"
            onClick={() => imageInputRef.current?.click()}
            title="插入本地图片（亦支持直接粘贴或拖拽）"
          >
            <ImagePlus className="h-3 w-3" />
            图片
          </Button>
        </div>
        <span className="text-[11px] text-muted-foreground tabular-nums">
          {lineCount} 行 · {value.length} 字符
        </span>
      </div>
      <div ref={hostRef} className="flex-1 min-h-0 overflow-hidden" />
    </section>
  );
}
