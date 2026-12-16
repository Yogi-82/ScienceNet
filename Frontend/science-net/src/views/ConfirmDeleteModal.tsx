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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div
        data-testid="confirm-delete-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-delete-title"
        className="w-full max-w-md rounded-2xl border border-rose-500/40 bg-slate-900 p-6 shadow-2xl"
      >
        <h2
          id="confirm-delete-title"
          className="text-lg font-bold text-slate-50"
        >
          Potwierdź usunięcie
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-slate-300">
          Czy na pewno chcesz usunąć wpis „{item.title}”? Tej operacji nie można
          cofnąć.
        </p>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            data-testid="btn-cancel-delete"
            onClick={onCancel}
            className="cursor-pointer rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-700"
          >
            Anuluj
          </button>
          <button
            type="button"
            data-testid="btn-confirm-delete"
            disabled={isMutating}
            onClick={() => void onConfirm()}
            className="cursor-pointer rounded-xl bg-rose-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isMutating ? "Usuwanie..." : "Usuń"}
          </button>
        </div>
      </div>
    </div>
  );
}
