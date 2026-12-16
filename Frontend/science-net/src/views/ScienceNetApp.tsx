"use client";

import type { FormEvent } from "react";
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

  function handleDatabaseFilterSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void controller.loadDatabaseItems();
  }

  return (
    <div className="flex min-h-screen flex-col bg-space-bg text-slate-100">
      <HeaderNav
        activeTab={state.activeTab}
        databaseCount={state.databaseItems.length}
        onSelectTab={(tab) => void controller.switchTab(tab)}
        onOpenCreate={() => controller.openCreateModal()}
      />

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

        {state.activeTab === "search" ? (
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

            {state.searchItems.length > 0 ? (
              <LazyItemGrid
                key={`search-${state.searchRunId}`}
                items={state.searchItems}
                onViewDetails={(item) => controller.openDetailModal(item)}
                onEdit={(item) => controller.openEditModal(item)}
                onDelete={(item) => controller.openDeleteModal(item)}
              />
            ) : !state.isStreaming ? (
              <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 px-6 py-16 text-center">
                <p className="text-sm text-slate-400">
                  {state.hasSearched
                    ? "Nie znaleziono wyników dla podanej frazy."
                    : "Wpisz hasło naukowe, aby przeszukać archiwum NASA i lokalną bazę danych."}
                </p>
              </div>
            ) : null}
          </section>
        ) : (
          <section className="flex flex-col gap-6">
            <form
              onSubmit={handleDatabaseFilterSubmit}
              className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:flex-row"
            >
              <input
                type="text"
                value={state.databaseFilter}
                onChange={(event) =>
                  controller.setDatabaseFilter(event.target.value)
                }
                placeholder="Filtruj zapisane zasoby po tytule lub opisie..."
                className="w-full flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="submit"
                className="cursor-pointer rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-5 py-2.5 text-sm font-medium text-cyan-200 transition hover:bg-cyan-500/25"
              >
                Filtruj
              </button>
            </form>

            {state.isLoadingDatabase ? (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/50 px-6 py-16 text-center text-sm text-slate-400">
                Ładowanie zapisanych zasobów...
              </div>
            ) : state.databaseItems.length > 0 ? (
              <LazyItemGrid
                key="database-grid"
                items={state.databaseItems}
                onViewDetails={(item) => controller.openDetailModal(item)}
                onEdit={(item) => controller.openEditModal(item)}
                onDelete={(item) => controller.openDeleteModal(item)}
              />
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 px-6 py-16 text-center text-sm text-slate-400">
                Twoja baza danych jest pusta. Wyszukaj zasoby NASA lub dodaj
                własny wpis.
              </div>
            )}
          </section>
        )}
      </main>

      <ItemDetailModal
        item={state.selectedItem}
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
