"use client";

import type { ScienceItem } from "@/src/models/scienceItem";

interface ConfirmDeleteModalProps {
  item: ScienceItem | null;
  isMutating: boolean;
  onConfirm: () => Promise<boolean>;
  onCancel: () => void;
}

export function ConfirmDeleteModal({
  item,
  isMutating,
  onConfirm,
  onCancel,
}: ConfirmDeleteModalProps) {
  if (item === null) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#020617]/80 p-4 backdrop-blur-md">
      <div
        data-testid="confirm-delete-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-delete-title"
        className="w-full max-w-[440px] rounded-[24px] border border-red-400/25 bg-[#0A1024]/95 p-7 shadow-[0_32px_80px_rgba(0,0,0,0.68)]"
      >
        <h2
          id="confirm-delete-title"
          className="font-display text-xl font-bold tracking-[-0.015em] text-slate-50"
        >
          Potwierdź usunięcie
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-slate-400">
          Czy na pewno chcesz usunąć artykuł „{item.title}”? Tej operacji nie
          można cofnąć.
        </p>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            data-testid="btn-cancel-delete"
            onClick={onCancel}
            className="cursor-pointer rounded-full border border-slate-400/18 bg-white/[0.04] px-5 py-2 text-[13px] font-medium text-slate-300 transition hover:border-slate-300/35 hover:text-white"
          >
            Anuluj
          </button>
          <button
            type="button"
            data-testid="btn-confirm-delete"
            disabled={isMutating}
            onClick={() => void onConfirm()}
            className="cursor-pointer rounded-full bg-rose-500 px-5 py-2 text-[13px] font-semibold text-white transition hover:bg-rose-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isMutating ? "Usuwanie..." : "Usuń"}
          </button>
        </div>
      </div>
    </div>
  );
}
