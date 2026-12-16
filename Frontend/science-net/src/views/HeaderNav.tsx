"use client";

import type { ActiveTab } from "@/src/models/scienceItem";

interface HeaderNavProps {
  activeTab: ActiveTab;
  databaseCount: number;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenCreate: () => void;
}

export function HeaderNav({
  activeTab,
  databaseCount,
  onSelectTab,
  onOpenCreate,
}: HeaderNavProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-indigo-600 text-slate-950 shadow-lg shadow-cyan-500/20">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="h-5 w-5"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M3.6 9h16.8M3.6 15h16.8M11.5 3a17 17 0 000 18M12.5 3a17 17 0 010 18" />
            </svg>
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-50">
              ScienceNet
            </h1>
            <p className="text-xs text-slate-400">
              Eksplorator zasobów naukowych NASA
            </p>
          </div>
        </div>

        <nav
          aria-label="Nawigacja główna"
          className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/80 p-1"
        >
          <button
            type="button"
            data-testid="nav-tab-search"
            onClick={() => onSelectTab("search")}
            className={`cursor-pointer rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "search"
                ? "bg-cyan-500/20 text-cyan-200 shadow-inner"
                : "text-slate-300 hover:bg-slate-800 hover:text-white"
            }`}
          >
            Wyszukiwarka
          </button>
          <button
            type="button"
            data-testid="nav-tab-database"
            onClick={() => onSelectTab("database")}
            className={`cursor-pointer rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "database"
                ? "bg-cyan-500/20 text-cyan-200 shadow-inner"
                : "text-slate-300 hover:bg-slate-800 hover:text-white"
            }`}
          >
            Moja baza
            {databaseCount > 0 && (
              <span className="ml-2 rounded-full bg-slate-800 px-2 py-0.5 text-xs text-cyan-300">
                {databaseCount}
              </span>
            )}
          </button>
        </nav>

        <button
          type="button"
          data-testid="btn-open-create"
          onClick={onOpenCreate}
          className="cursor-pointer rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-cyan-500/20 transition hover:brightness-110"
        >
          + Dodaj wpis
        </button>
      </div>
    </header>
  );
}
