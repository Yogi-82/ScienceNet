"use client";

import {
  formatDisplayDate,
  getItemDisplayContent,
  getSourceLabel,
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
  onClose: () => void;
}

export function ItemDetailModal({
  item,
  isTranslating,
  isTranslated,
  onTranslate,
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div
        data-testid="detail-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="detail-modal-title"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"
      >
        <AsyncCardImage
          src={imageSrc}
          alt={display.title}
          aspectClassName="aspect-[16/9]"
        />

        <div className="flex flex-col gap-4 p-6">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-indigo-500/20 px-3 py-1 font-medium text-indigo-200">
              {getSourceLabel(item.source)}
            </span>
            {display.isShowingPolish && (
              <span
                data-testid="translation-badge"
                className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 font-semibold text-emerald-200"
              >
                PL
              </span>
            )}
            {item.query_tag && (
              <span className="rounded-full bg-slate-800 px-3 py-1 text-slate-300">
                #{item.query_tag}
              </span>
            )}
            {item.nasa_id && (
              <span className="rounded-full bg-cyan-500/15 px-3 py-1 font-mono text-cyan-200">
                NASA ID: {item.nasa_id}
              </span>
            )}
          </div>

          <h2
            id="detail-modal-title"
            className="text-xl font-bold text-slate-50"
          >
            {display.title}
          </h2>

          <p className="whitespace-pre-line text-sm leading-relaxed text-slate-300">
            {display.description ?? "Brak szczegółowego opisu."}
          </p>

          <dl className="grid grid-cols-1 gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-slate-400">Data materiału</dt>
              <dd className="mt-1 font-mono text-slate-200">
                {formatDisplayDate(item.date_created)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400">Dodano do bazy</dt>
              <dd className="mt-1 font-mono text-slate-200">
                {formatDisplayDate(item.created_at)}
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              data-testid="btn-detail-translate"
              disabled={isTranslating}
              onClick={() => onTranslate(item)}
              className="cursor-pointer rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-sm font-medium text-emerald-200 transition hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {translateLabel}
            </button>
            <button
              type="button"
              data-testid="btn-close-detail"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-slate-700 bg-slate-800 px-5 py-2.5 text-sm font-medium text-slate-100 transition hover:bg-slate-700"
            >
              Zamknij
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
