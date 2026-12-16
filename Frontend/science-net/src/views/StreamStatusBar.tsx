"use client";

import { getOriginLabel, type StreamOrigin } from "@/src/models/scienceItem";

interface StreamStatusBarProps {
  origin: StreamOrigin | null;
  loaded: number;
  total: number;
  isStreaming: boolean;
}

export function StreamStatusBar({
  origin,
  loaded,
  total,
  isStreaming,
}: StreamStatusBarProps) {
  if (origin === null && !isStreaming) {
    return null;
  }

  const originStyle =
    origin === "nasa_api"
      ? "border-cyan-500/40 bg-cyan-500/15 text-cyan-200"
      : "border-emerald-500/40 bg-emerald-500/15 text-emerald-200";

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3 text-sm">
      <div className="flex items-center gap-3">
        {origin !== null && (
          <span
            data-testid="origin-badge"
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${originStyle}`}
          >
            <span className="h-2 w-2 rounded-full bg-current" />
            {getOriginLabel(origin)}
          </span>
        )}
        {isStreaming && (
          <span className="inline-flex items-center gap-2 text-xs text-cyan-300">
            <span className="h-2 w-2 animate-ping rounded-full bg-cyan-400" />
            Strumieniowanie danych...
          </span>
        )}
      </div>

      <span
        data-testid="stream-progress"
        className="font-mono text-xs text-slate-300"
      >
        Załadowano {loaded} / {total}
      </span>
    </div>
  );
}
