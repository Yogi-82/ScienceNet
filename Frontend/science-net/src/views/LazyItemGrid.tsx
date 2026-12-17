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
    <div className="flex flex-col gap-6">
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
          className="flex items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-900/40 py-4 text-xs text-slate-400"
        >
          Ładowanie kolejnych elementów ({visibleItems.length} / {items.length})...
        </div>
      )}
    </div>
  );
}
