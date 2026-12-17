"use client";

import { useEffect } from "react";
import { useScienceNetController } from "@/src/controllers/useScienceNetController";
import { ConfirmDeleteModal } from "@/src/views/ConfirmDeleteModal";
import { HeaderNav } from "@/src/views/HeaderNav";
import { ItemDetailModal } from "@/src/views/ItemDetailModal";
import { ItemFormModal } from "@/src/views/ItemFormModal";
import { LazyItemGrid } from "@/src/views/LazyItemGrid";
import { SearchBar } from "@/src/views/SearchBar";
import { StreamStatusBar } from "@/src/views/StreamStatusBar";

export function ScienceNetApp() {
  const { state, controller } = useScienceNetController();

  useEffect(() => {
    void controller.loadInitialItems();
  }, [controller]);

  return (
    <div className="flex min-h-screen flex-col bg-space-bg text-slate-100">
      <HeaderNav onOpenCreate={() => controller.openCreateModal()} />

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
        {state.errorMessage && state.formModal === null && (
          <div
            role="alert"
            className="flex items-center justify-between gap-4 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-3 text-sm text-rose-200"
          >
            <span>{state.errorMessage}</span>
            <button
              type="button"
              onClick={() => controller.clearError()}
              className="cursor-pointer text-xs font-semibold underline hover:text-white"
            >
              Zamknij
            </button>
          </div>
        )}

        <section className="flex flex-col gap-6">
          <SearchBar
            query={state.searchQuery}
            isStreaming={state.isStreaming}
            onQueryChange={(value) => controller.setSearchQuery(value)}
            onSubmit={() => void controller.runSearch()}
          />

          <StreamStatusBar
            origin={state.searchOrigin}
            loaded={state.streamLoaded}
            total={state.streamTotal}
            isStreaming={state.isStreaming}
          />

          {state.items.length > 0 ? (
            <LazyItemGrid
              key={`grid-${state.searchRunId}`}
              items={state.items}
              translatingIds={state.translatingIds}
              translatedViewIds={state.translatedViewIds}
              onViewDetails={(item) => controller.openDetailModal(item)}
              onEdit={(item) => controller.openEditModal(item)}
              onDelete={(item) => controller.openDeleteModal(item)}
              onTranslate={(item) => void controller.translateOrToggleItem(item)}
            />
          ) : state.isLoadingInitial ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 px-6 py-16 text-center text-sm text-slate-400">
              Ładowanie zapisanych zasobów...
            </div>
          ) : !state.isStreaming ? (
            <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 px-6 py-16 text-center">
              <p className="text-sm text-slate-400">
                {state.hasSearched
                  ? "Nie znaleziono wyników dla podanej frazy."
                  : "Wpisz frazę, aby przeszukać zasoby NASA lub dodaj własny wpis."}
              </p>
            </div>
          ) : null}
        </section>
      </main>

      <ItemDetailModal
        item={state.selectedItem}
        isTranslating={
          state.selectedItem !== null &&
          state.translatingIds.includes(state.selectedItem.id)
        }
        isTranslated={
          state.selectedItem !== null &&
          state.translatedViewIds.includes(state.selectedItem.id)
        }
        onTranslate={(item) => void controller.translateOrToggleItem(item)}
        onClose={() => controller.closeDetailModal()}
      />

      <ItemFormModal
        modal={state.formModal}
        isMutating={state.isMutating}
        errorMessage={state.errorMessage}
        onSubmit={(payload) => controller.submitItemForm(payload)}
        onCancel={() => controller.closeFormModal()}
      />

      <ConfirmDeleteModal
        item={state.deletingItem}
        isMutating={state.isMutating}
        onConfirm={() => controller.confirmDeleteItem()}
        onCancel={() => controller.closeDeleteModal()}
      />
    </div>
  );
}
