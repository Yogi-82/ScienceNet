"use client";

import { useEffect, useRef, useState } from "react";
import type { ScienceItem } from "@/src/models/scienceItem";
import { ItemCard } from "@/src/views/ItemCard";

export const DEFAULT_LAZY_BATCH_SIZE = 6;

interface LazyItemGridProps {
  items: ScienceItem[];
  batchSize?: number;
  translatingIds: number[];
  translatedViewIds: number[];
  onViewDetails: (item: ScienceItem) => void;
  onEdit: (item: ScienceItem) => void;
  onDelete: (item: ScienceItem) => void;
  onTranslate: (item: ScienceItem) => void;
}

export function LazyItemGrid({
  items,
  batchSize = DEFAULT_LAZY_BATCH_SIZE,
  translatingIds,
  translatedViewIds,
  onViewDetails,
  onEdit,
  onDelete,
  onTranslate,
}: LazyItemGridProps) {
  const [visibleCount, setVisibleCount] = useState<number>(batchSize);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const hasMore = visibleCount < items.length;

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === "undefined") {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((prev) => Math.min(prev + batchSize, items.length));
        }
      },
      { rootMargin: "160px" },
    );

    observer.observe(sentinel);
    return () => {
      observer.disconnect();
    };
  }, [hasMore, batchSize, items.length]);

  const visibleItems = items.slice(0, visibleCount);

  return (
    <div className="flex flex-col gap-7">
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {visibleItems.map((item) => (
          <ItemCard
            key={item.id}
            item={item}
            isTranslating={translatingIds.includes(item.id)}
            isTranslated={translatedViewIds.includes(item.id)}
            onViewDetails={onViewDetails}
            onEdit={onEdit}
            onDelete={onDelete}
            onTranslate={onTranslate}
          />
        ))}
      </div>

      {hasMore && (
        <div
          ref={sentinelRef}
          data-testid="lazy-load-sentinel"
          className="flex items-center justify-center pt-2"
        >
          <button
            type="button"
            onClick={() =>
              setVisibleCount((prev) => Math.min(prev + batchSize, items.length))
            }
            className="cursor-pointer rounded-full border border-slate-400/20 bg-white/[0.04] px-6 py-2.5 text-[13px] font-medium text-slate-200 transition hover:border-sky-400/40 hover:bg-white/[0.08]"
          >
            Załaduj więcej artykułów ({visibleItems.length} / {items.length})
          </button>
        </div>
      )}
    </div>
  );
}
