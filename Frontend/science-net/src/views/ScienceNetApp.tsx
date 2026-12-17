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
import { SuggestedArticlesSection } from "@/src/views/SuggestedArticlesSection";

export function ScienceNetApp() {
  const { state, controller } = useScienceNetController();

  useEffect(() => {
    void controller.loadInitialItems();
  }, [controller]);

  const isSuggestedView =
    state.showingSuggested ||
    (!state.hasSearched &&
      state.items.length === 0 &&
      !state.isLoadingInitial);

  return (
    <div className="cosmic-orbit-backdrop flex min-h-screen flex-col text-slate-100">
      <HeaderNav
        onOpenCreate={() => controller.openCreateModal()}
        onGoHome={() => controller.showSuggestedView()}
      />

      <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-6 px-4 sm:px-6">
        {state.errorMessage && state.formModal === null && (
          <div
            role="alert"
            className="mt-6 flex items-center justify-between gap-4 rounded-2xl border border-rose-400/35 bg-rose-500/15 px-4 py-3 text-sm text-rose-200 backdrop-blur-md"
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

        <section className="flex flex-col items-center gap-5 pb-4 pt-10 text-center">
          {isSuggestedView && (
            <div className="flex flex-col items-center gap-4 pt-6 sm:pt-10">
              <h1 className="font-display text-4xl font-bold leading-[1.1] tracking-[-0.025em] text-slate-50 sm:text-5xl lg:text-[56px]">
                Kosmos w obiektywie NASA
              </h1>
              <p className="max-w-xl text-base leading-7 text-slate-400 sm:text-lg">
                Odkrywaj artykuły i fotografie z misji kosmicznych.
              </p>
            </div>
          )}

          <div className="w-full pt-1">
            <SearchBar
              query={state.searchQuery}
              isStreaming={state.isStreaming}
              onQueryChange={(value) => controller.setSearchQuery(value)}
              onSubmit={() => void controller.runSearch()}
              onSelectTopic={(topicQuery) =>
                void controller.runSearch(topicQuery)
              }
            />
          </div>
        </section>

        {isSuggestedView ? (
          <SuggestedArticlesSection
            onSelectQuery={(query) => void controller.runSearch(query)}
          />
        ) : (
          <section className="flex flex-col gap-6 pb-16">
            <StreamStatusBar
              origin={state.searchOrigin}
              loaded={state.streamLoaded}
              total={state.streamTotal}
              isStreaming={state.isStreaming}
              showSuggestedButton={!state.isLoadingInitial}
              onShowSuggested={() => controller.showSuggestedView()}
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
                onTranslate={(item) =>
                  void controller.translateOrToggleItem(item)
                }
              />
            ) : state.isLoadingInitial ? (
              <div className="rounded-[20px] border border-slate-400/15 bg-[#0B1126]/75 px-6 py-16 text-center text-sm text-slate-400">
                Ładowanie zapisanych zasobów...
              </div>
            ) : !state.isStreaming ? (
              <div className="rounded-[20px] border border-slate-400/15 bg-[#0B1126]/70 px-6 py-16 text-center">
                <p className="text-sm text-slate-400">
                  Nie znaleziono wyników dla podanej frazy.
                </p>
              </div>
            ) : null}
          </section>
        )}
      </main>

      <footer className="mt-auto border-t border-slate-400/10 py-8">
        <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-3 px-4 text-[13px] text-slate-500 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="font-display text-sm font-bold text-slate-400">
              ScienceNet
            </span>
            <span aria-hidden="true">·</span>
            <span>Artykuły i fotografie z otwartych zasobów NASA</span>
          </div>
          <span>Odkrywaj wszechświat bez szumu</span>
        </div>
      </footer>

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
        onEdit={(item) => {
          controller.closeDetailModal();
          controller.openEditModal(item);
        }}
        onDelete={(item) => {
          controller.closeDetailModal();
          controller.openDeleteModal(item);
        }}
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
