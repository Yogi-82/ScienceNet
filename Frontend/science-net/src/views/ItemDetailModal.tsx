"use client";

import {
  formatDisplayDate,
  getItemDisplayContent,
  getTranslateButtonLabel,
  type ScienceItem,
} from "@/src/models/scienceItem";
import { ApiClient } from "@/src/services/apiClient";
import { AsyncCardImage } from "@/src/views/AsyncCardImage";

interface ItemDetailModalProps {
  item: ScienceItem | null;
  isTranslating: boolean;
  isTranslated: boolean;
  onTranslate: (item: ScienceItem) => void;
  onEdit: (item: ScienceItem) => void;
  onDelete: (item: ScienceItem) => void;
  onClose: () => void;
}

export function ItemDetailModal({
  item,
  isTranslating,
  isTranslated,
  onTranslate,
  onEdit,
  onDelete,
  onClose,
}: ItemDetailModalProps) {
  if (item === null) {
    return null;
  }

  const imageSrc = ApiClient.getInstance().resolveItemImageUrl(item);
  const display = getItemDisplayContent(item, isTranslated);
  const translateLabel = getTranslateButtonLabel(
    isTranslating,
    display.isShowingPolish,
  );
  const translateStyle = display.isShowingPolish
    ? "border-cyan-400/35 bg-cyan-400/12 text-cyan-300"
    : "border-indigo-400/35 bg-indigo-400/12 text-indigo-200";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#020617]/80 p-4 backdrop-blur-md">
      <div
        data-testid="detail-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="detail-modal-title"
        className="max-h-[90vh] w-full max-w-[700px] overflow-y-auto rounded-[24px] border border-slate-400/18 bg-[#0A1024]/95 shadow-[0_32px_80px_rgba(0,0,0,0.68)]"
      >
        <div className="relative">
          <AsyncCardImage
            src={imageSrc}
            alt={display.title}
            aspectClassName="h-[240px] sm:h-[280px]"
          />

          {display.isShowingPolish && (
            <span
              data-testid="translation-badge"
              className="absolute left-6 top-5 rounded-full border border-cyan-400/60 bg-[#030612]/75 px-2.5 py-1 text-[11px] font-semibold tracking-[0.05em] text-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.22)] backdrop-blur-sm"
            >
              PL
            </span>
          )}

          <button
            type="button"
            data-testid="btn-close-detail"
            aria-label="Zamknij"
            onClick={onClose}
            className="absolute right-5 top-4 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-[#030612]/70 text-base text-slate-200 backdrop-blur-sm transition hover:border-white/40 hover:text-white"
          >
            ×
          </button>
        </div>

        <div className="flex flex-col gap-4 px-6 pb-7 pt-5 sm:px-9">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <time className="text-[13px] font-medium text-slate-500">
              {formatDisplayDate(item.date_created)}
            </time>
            <button
              type="button"
              data-testid="btn-detail-translate"
              disabled={isTranslating}
              onClick={() => onTranslate(item)}
              className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-medium transition hover:brightness-115 disabled:cursor-not-allowed disabled:opacity-60 ${translateStyle}`}
            >
              {translateLabel}
            </button>
          </div>

          <h2
            id="detail-modal-title"
            className="font-display text-2xl font-bold leading-snug tracking-[-0.02em] text-slate-50 sm:text-[28px]"
          >
            {display.title}
          </h2>

          <p className="whitespace-pre-line text-[15px] leading-[26px] text-slate-300">
            {display.description ?? "Brak szczegółowego opisu."}
          </p>
        </div>

        <div className="flex items-center justify-between border-t border-slate-400/10 px-6 py-4 sm:px-9">
          <div className="flex items-center gap-4 text-[13px] font-medium">
            <button
              type="button"
              onClick={() => onEdit(item)}
              className="cursor-pointer text-slate-400 transition hover:text-slate-100"
            >
              Edytuj
            </button>
            <button
              type="button"
              onClick={() => onDelete(item)}
              className="cursor-pointer text-red-400/85 transition hover:text-red-300"
            >
              Usuń
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-full border border-slate-400/18 bg-white/[0.05] px-4 py-2 text-[13px] font-medium text-slate-300 transition hover:border-slate-300/35 hover:text-white"
          >
            Zamknij
          </button>
        </div>
      </div>
    </div>
  );
}
