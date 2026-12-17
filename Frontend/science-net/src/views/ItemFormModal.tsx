"use client";

import { useState, type FormEvent } from "react";
import type { FormModalState } from "@/src/controllers/scienceNetStore";
import type {
  ScienceItem,
  ScienceItemCreatePayload,
} from "@/src/models/scienceItem";

interface ItemFormModalProps {
  modal: FormModalState;
  isMutating: boolean;
  errorMessage: string | null;
  onSubmit: (payload: ScienceItemCreatePayload) => Promise<boolean>;
  onCancel: () => void;
}

interface InnerFormProps {
  editingItem: ScienceItem | null;
  isMutating: boolean;
  errorMessage: string | null;
  onSubmit: (payload: ScienceItemCreatePayload) => Promise<boolean>;
  onCancel: () => void;
}

function ItemFormDialog({
  editingItem,
  isMutating,
  errorMessage,
  onSubmit,
  onCancel,
}: InnerFormProps) {
  const [title, setTitle] = useState(editingItem?.title ?? "");
  const [description, setDescription] = useState(editingItem?.description ?? "");
  const [imageUrl, setImageUrl] = useState(editingItem?.image_url ?? "");
  const [queryTag, setQueryTag] = useState(editingItem?.query_tag ?? "");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await onSubmit({
      title,
      description,
      image_url: imageUrl,
      query_tag: queryTag,
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#020617]/80 p-4 backdrop-blur-md">
      <div
        data-testid="item-form-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="item-form-modal-title"
        className="w-full max-w-[468px] overflow-hidden rounded-[24px] border border-slate-400/18 bg-[#0A1024]/95 shadow-[0_32px_80px_rgba(0,0,0,0.68)]"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-400/10 px-7 pb-4 pt-6">
          <div className="flex flex-col gap-1">
            <h2
              id="item-form-modal-title"
              className="font-display text-[22px] font-bold tracking-[-0.015em] text-slate-50"
            >
              {editingItem === null ? "Nowy artykuł" : "Edytuj artykuł"}
            </h2>
            <p className="text-[13px] text-slate-500">
              {editingItem === null
                ? "Dodaj własny wpis do kosmicznej kolekcji"
                : "Zaktualizuj treść zapisanego wpisu"}
            </p>
          </div>
          <button
            type="button"
            aria-label="Zamknij formularz"
            onClick={onCancel}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-slate-400/18 bg-white/[0.05] text-sm text-slate-300 transition hover:border-slate-300/35 hover:text-white"
          >
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="flex flex-col gap-4 px-7 py-5">
            {errorMessage && (
              <p
                role="alert"
                className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200"
              >
                {errorMessage}
              </p>
            )}

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="item-title-input"
                className="text-[13px] font-medium text-slate-300"
              >
                Tytuł
              </label>
              <input
                id="item-title-input"
                type="text"
                data-testid="input-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="np. Zorza polarna z orbity ISS"
                className="rounded-xl border border-slate-400/18 bg-[#060B1A] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400/60 focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="item-description-input"
                className="text-[13px] font-medium text-slate-300"
              >
                Opis
              </label>
              <textarea
                id="item-description-input"
                rows={3}
                data-testid="input-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Krótki opis obserwacji lub misji kosmicznej..."
                className="rounded-xl border border-slate-400/18 bg-[#060B1A] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400/60 focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="item-image-url-input"
                className="text-[13px] font-medium text-slate-300"
              >
                URL zdjęcia
              </label>
              <input
                id="item-image-url-input"
                type="text"
                data-testid="input-image-url"
                value={imageUrl}
                onChange={(event) => setImageUrl(event.target.value)}
                placeholder="https://..."
                className="rounded-xl border border-slate-400/18 bg-[#060B1A] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400/60 focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="item-query-tag-input"
                className="text-[13px] font-medium text-slate-300"
              >
                Tag
              </label>
              <input
                id="item-query-tag-input"
                type="text"
                data-testid="input-query-tag"
                value={queryTag}
                onChange={(event) => setQueryTag(event.target.value)}
                placeholder="np. Mars, Orbita Ziemi"
                className="rounded-xl border border-slate-400/18 bg-[#060B1A] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400/60 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-400/10 px-7 py-4">
            <button
              type="button"
              data-testid="btn-form-cancel"
              onClick={onCancel}
              className="cursor-pointer rounded-full border border-slate-400/18 bg-white/[0.04] px-5 py-2.5 text-[13px] font-medium text-slate-300 transition hover:border-slate-300/35 hover:text-white"
            >
              Anuluj
            </button>
            <button
              type="submit"
              data-testid="btn-form-submit"
              disabled={isMutating}
              className="cursor-pointer rounded-full bg-gradient-to-r from-[#38BDF8] to-[#818CF8] px-6 py-2.5 text-[13px] font-semibold text-[#030612] shadow-[0_0_16px_rgba(56,189,248,0.22)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isMutating ? "Zapisywanie..." : "Zapisz"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ItemFormModal({
  modal,
  isMutating,
  errorMessage,
  onSubmit,
  onCancel,
}: ItemFormModalProps) {
  if (modal === null) {
    return null;
  }

  if (modal.mode === "edit") {
    return (
      <ItemFormDialog
        key={modal.item.id}
        editingItem={modal.item}
        isMutating={isMutating}
        errorMessage={errorMessage}
        onSubmit={onSubmit}
        onCancel={onCancel}
      />
    );
  }

  return (
    <ItemFormDialog
      editingItem={null}
      isMutating={isMutating}
      errorMessage={errorMessage}
      onSubmit={onSubmit}
      onCancel={onCancel}
    />
  );
}
