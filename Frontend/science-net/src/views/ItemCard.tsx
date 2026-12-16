"use client";

import {
  formatDisplayDate,
  getSourceLabel,
  type ScienceItem,
} from "@/src/models/scienceItem";
import { ApiClient } from "@/src/services/apiClient";
import { AsyncCardImage } from "@/src/views/AsyncCardImage";

interface ItemCardProps {
  item: ScienceItem;
  onViewDetails: (item: ScienceItem) => void;
  onEdit: (item: ScienceItem) => void;
  onDelete: (item: ScienceItem) => void;
}

export function ItemCard({
  item,
  onViewDetails,
  onEdit,
  onDelete,
}: ItemCardProps) {
  const imageSrc = ApiClient.getInstance().resolveItemImageUrl(item);

  return (
    <article
      data-testid="item-card"
      className="group flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/75 shadow-lg shadow-slate-950/50 transition hover:border-cyan-500/40"
    >
      <AsyncCardImage src={imageSrc} alt={item.title} />

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`rounded-full px-2.5 py-0.5 font-medium ${
              item.source === "nasa_api"
                ? "bg-indigo-500/20 text-indigo-200"
                : "bg-amber-500/20 text-amber-200"
            }`}
          >
            {getSourceLabel(item.source)}
          </span>
          {item.query_tag && (
            <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-slate-300">
              #{item.query_tag}
            </span>
          )}
          <span className="ml-auto font-mono text-slate-400">
            {formatDisplayDate(item.date_created)}
          </span>
        </div>

        <h2 className="line-clamp-2 text-base font-semibold leading-snug text-slate-100">
          {item.title}
        </h2>

        <p className="line-clamp-3 flex-1 text-sm leading-relaxed text-slate-400">
          {item.description ?? "Brak opisu."}
        </p>

        <div className="mt-2 flex items-center gap-2 border-t border-slate-800/80 pt-3">
          <button
            type="button"
            data-testid="btn-item-details"
            onClick={() => onViewDetails(item)}
            className="flex-1 cursor-pointer rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/20"
          >
            Szczegóły
          </button>
          <button
            type="button"
            data-testid="btn-item-edit"
            onClick={() => onEdit(item)}
            className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-700"
          >
            Edytuj
          </button>
          <button
            type="button"
            data-testid="btn-item-delete"
            onClick={() => onDelete(item)}
            className="cursor-pointer rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-200 transition hover:bg-rose-500/20"
          >
            Usuń
          </button>
        </div>
      </div>
    </article>
  );
}
