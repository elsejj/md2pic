import { useEffect, useRef, useState, type RefObject } from "react";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { extractDocumentTitle } from "@/lib/markdown/metadata";
import { renderMarkdownToHtml } from "@/lib/markdown/pipeline";
import { paginateDocument } from "@/lib/pagination/engine";
import type { AppConfig, PaginatedPage } from "@/types/config";

export interface UsePaginationReturn {
  pages: PaginatedPage[];
  title: string;
  corsIssues: string[];
  isPaginating: boolean;
  error: string | null;
}

export function usePagination(
  markdown: string,
  config: AppConfig,
  stageRef: RefObject<HTMLDivElement | null>,
): UsePaginationReturn {
  const debouncedMarkdown = useDebouncedValue(markdown, 180);
  const debouncedConfig = useDebouncedValue(config, 100);

  const [pages, setPages] = useState<PaginatedPage[]>([]);
  const [title, setTitle] = useState<string>(() => extractDocumentTitle(markdown));
  const [corsIssues, setCorsIssues] = useState<string[]>([]);
  const [isPaginating, setIsPaginating] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const requestIdRef = useRef(0);
  const htmlCacheRef = useRef<{ md: string; html: string } | null>(null);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const currentReqId = ++requestIdRef.current;
    setIsPaginating(true);
    setError(null);

    const run = async () => {
      try {
        const docTitle = extractDocumentTitle(debouncedMarkdown);
        let html: string;
        if (htmlCacheRef.current?.md === debouncedMarkdown) {
          html = htmlCacheRef.current.html;
        } else {
          html = await renderMarkdownToHtml(debouncedMarkdown);
          htmlCacheRef.current = { md: debouncedMarkdown, html };
        }

        if (requestIdRef.current !== currentReqId) return;

        const result = await paginateDocument({
          html,
          config: debouncedConfig,
          title: docTitle,
          stage,
        });

        if (requestIdRef.current !== currentReqId) return;

        setTitle(docTitle);
        setPages(result.pages);
        setCorsIssues(result.corsIssues);
        setIsPaginating(false);
      } catch (err) {
        if (requestIdRef.current !== currentReqId) return;
        setError(err instanceof Error ? err.message : String(err));
        setIsPaginating(false);
      }
    };

    void run();
  }, [debouncedMarkdown, debouncedConfig, stageRef]);

  return { pages, title, corsIssues, isPaginating, error };
}
