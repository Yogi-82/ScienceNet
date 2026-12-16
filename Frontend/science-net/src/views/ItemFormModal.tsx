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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div
        data-testid="item-form-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="item-form-modal-title"
        className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl"
      >
        <h2
          id="item-form-modal-title"
          className="text-lg font-bold text-slate-50"
        >
          {editingItem === null ? "Nowy wpis naukowy" : "Edytuj wpis"}
        </h2>

        {errorMessage && (
          <p className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
            {errorMessage}
          </p>
        )}

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="item-title-input"
              className="text-xs font-medium text-slate-300"
            >
              Tytuł *
            </label>
            <input
              id="item-title-input"
              type="text"
              data-testid="input-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="np. Teleskop Jamesa Webba"
              className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="item-description-input"
              className="text-xs font-medium text-slate-300"
            >
              Opis
            </label>
            <textarea
              id="item-description-input"
              rows={3}
              data-testid="input-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Krótki opis zasobu naukowego..."
              className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="item-image-url-input"
              className="text-xs font-medium text-slate-300"
            >
              Adres URL obrazu
            </label>
            <input
              id="item-image-url-input"
              type="text"
              data-testid="input-image-url"
              value={imageUrl}
              onChange={(event) => setImageUrl(event.target.value)}
              placeholder="https://..."
              className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="item-query-tag-input"
              className="text-xs font-medium text-slate-300"
            >
              Tag wyszukiwania
            </label>
            <input
              id="item-query-tag-input"
              type="text"
              data-testid="input-query-tag"
              value={queryTag}
              onChange={(event) => setQueryTag(event.target.value)}
              placeholder="np. kosmos, mars"
              className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div className="mt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              data-testid="btn-form-cancel"
              onClick={onCancel}
              className="cursor-pointer rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-slate-700"
            >
              Anuluj
            </button>
            <button
              type="submit"
              data-testid="btn-form-submit"
              disabled={isMutating}
              className="cursor-pointer rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-60"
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
