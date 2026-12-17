"use client";

import {
  formatDisplayDate,
  getItemDisplayContent,
  getTranslateButtonLabel,
  type ScienceItem,
} from "@/src/models/scienceItem";
import { ApiClient } from "@/src/services/apiClient";
import { AsyncCardImage } from "@/src/views/AsyncCardImage";

interface ItemCardProps {
  item: ScienceItem;
  isTranslating: boolean;
  isTranslated: boolean;
  onViewDetails: (item: ScienceItem) => void;
  onEdit: (item: ScienceItem) => void;
  onDelete: (item: ScienceItem) => void;
  onTranslate: (item: ScienceItem) => void;
}

export function ItemCard({
  item,
  isTranslating,
  isTranslated,
  onViewDetails,
  onEdit,
  onDelete,
  onTranslate,
}: ItemCardProps) {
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
    <article
      data-testid="item-card"
      className="group flex flex-col overflow-hidden rounded-[20px] border border-slate-400/15 bg-[#0B1126]/85 shadow-[0_18px_44px_rgba(2,6,23,0.45)] transition hover:border-indigo-400/35"
    >
      <div className="relative">
        <AsyncCardImage src={imageSrc} alt={display.title} />
        {display.isShowingPolish && (
          <span
            data-testid="translation-badge"
            className="absolute right-3.5 top-3.5 rounded-full border border-cyan-400/60 bg-[#030612]/75 px-2.5 py-1 text-[11px] font-semibold tracking-[0.05em] text-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.22)] backdrop-blur-sm"
          >
            PL
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2.5 px-[22px] pb-4 pt-[18px]">
        <time className="text-xs font-medium text-slate-500">
          {formatDisplayDate(item.date_created)}
        </time>

        <h2 className="font-display line-clamp-2 text-[19px] font-bold leading-[25px] tracking-[-0.015em] text-slate-50">
          {display.title}
        </h2>

        <p className="line-clamp-3 flex-1 text-sm leading-[21px] text-slate-400">
          {display.description ?? "Brak opisu."}
        </p>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-slate-400/10 px-[22px] pb-4 pt-3.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="btn-item-translate"
            disabled={isTranslating}
            onClick={() => onTranslate(item)}
            className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-medium transition hover:brightness-115 disabled:cursor-not-allowed disabled:opacity-60 ${translateStyle}`}
          >
            {translateLabel}
          </button>
          <button
            type="button"
            data-testid="btn-item-details"
            onClick={() => onViewDetails(item)}
            className="cursor-pointer rounded-full border border-slate-50/18 bg-slate-50/10 px-3 py-1.5 text-xs font-semibold text-slate-50 transition hover:bg-slate-50/18"
          >
            Czytaj
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs font-medium">
          <button
            type="button"
            data-testid="btn-item-edit"
            onClick={() => onEdit(item)}
            className="cursor-pointer text-slate-500 transition hover:text-slate-200"
          >
            Edytuj
          </button>
          <button
            type="button"
            data-testid="btn-item-delete"
            onClick={() => onDelete(item)}
            className="cursor-pointer text-red-400/80 transition hover:text-red-300"
          >
            Usuń
          </button>
        </div>
      </div>
    </article>
  );
}
