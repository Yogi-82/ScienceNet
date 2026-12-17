"use client";

import { getOriginLabel, type StreamOrigin } from "@/src/models/scienceItem";

interface StreamStatusBarProps {
  origin: StreamOrigin | null;
  loaded: number;
  total: number;
  isStreaming: boolean;
  showSuggestedButton: boolean;
  onShowSuggested: () => void;
}

export function StreamStatusBar({
  origin,
  loaded,
  total,
  isStreaming,
  showSuggestedButton,
  onShowSuggested,
}: StreamStatusBarProps) {
  if (origin === null && !isStreaming && !showSuggestedButton) {
    return null;
  }

  const originStyle =
    origin === "nasa_api"
      ? "border-sky-400/35 bg-sky-400/10 text-sky-200"
      : "border-emerald-400/35 bg-emerald-400/10 text-emerald-200";

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-1 text-sm">
      <div className="flex flex-wrap items-center gap-3.5">
        {origin !== null && (
          <span
            data-testid="origin-badge"
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${originStyle}`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {getOriginLabel(origin)}
          </span>
        )}
        {isStreaming && (
          <span className="inline-flex items-center gap-2 text-xs text-sky-300">
            <span className="h-1.5 w-1.5 animate-ping rounded-full bg-sky-400" />
            Strumieniowanie danych...
          </span>
        )}
        {(origin !== null || isStreaming) && (
          <span
            data-testid="stream-progress"
            className="text-[13px] text-slate-500"
          >
            Załadowano {loaded} / {total}
          </span>
        )}
      </div>

      {showSuggestedButton && (
        <button
          type="button"
          data-testid="btn-show-suggested"
          onClick={onShowSuggested}
          className="cursor-pointer rounded-full border border-slate-400/15 bg-white/[0.03] px-3.5 py-1.5 text-[13px] font-medium text-slate-400 transition hover:border-slate-300/30 hover:text-slate-100"
        >
          ← Polecane
        </button>
      )}
    </div>
  );
}
