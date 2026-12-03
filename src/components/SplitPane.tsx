import React, { useCallback, useEffect, useRef, useState } from "react";

interface SplitPaneProps {
  left: React.ReactNode;
  right: React.ReactNode;
  initialLeftPct?: number;
  minLeftPx?: number;
  minRightPx?: number;
}

export function SplitPane({
  left,
  right,
  initialLeftPct = 44,
  minLeftPx = 300,
  minRightPx = 360,
}: SplitPaneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [leftPct, setLeftPct] = useState(initialLeftPct);
  const draggingRef = useRef(false);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    draggingRef.current = true;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  }, []);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (!draggingRef.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      if (rect.width <= 0) return;

      const rawPx = e.clientX - rect.left;
      const clampedPx = Math.max(
        minLeftPx,
        Math.min(rect.width - minRightPx, rawPx),
      );
      setLeftPct((clampedPx / rect.width) * 100);
    };

    const handlePointerUp = () => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [minLeftPx, minRightPx]);

  return (
    <div
      ref={containerRef}
      className="flex flex-1 min-h-0 w-full overflow-hidden"
    >
      <div
        style={{ width: `${leftPct}%` }}
        className="h-full min-w-0 shrink-0 overflow-hidden"
      >
        {left}
      </div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="调整编辑区与预览区宽度"
        onPointerDown={handlePointerDown}
        className="group relative w-1.5 shrink-0 cursor-col-resize bg-border hover:bg-primary/40 transition-colors"
      >
        <div className="absolute inset-y-0 -left-1 -right-1" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-8 w-1 rounded-full bg-muted-foreground/30 group-hover:bg-primary" />
      </div>
      <div className="flex-1 h-full min-w-0 overflow-hidden">{right}</div>
    </div>
  );
}
