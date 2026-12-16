"use client";

import type { FormEvent } from "react";

interface SearchBarProps {
  query: string;
  isStreaming: boolean;
  onQueryChange: (value: string) => void;
  onSubmit: () => void;
}

export function SearchBar({
  query,
  isStreaming,
  onQueryChange,
  onSubmit,
}: SearchBarProps) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 shadow-xl shadow-slate-950/60 sm:flex-row"
    >
      <label htmlFor="science-search-input" className="sr-only">
        Wyszukaj zasoby naukowe
      </label>
      <input
        id="science-search-input"
        type="text"
        data-testid="search-input"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        placeholder="Wyszukaj zasoby NASA, np. Apollo 11, Mars, Hubble..."
        className="w-full flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/25"
      />
      <button
        type="submit"
        data-testid="btn-search-submit"
        className="cursor-pointer rounded-xl bg-cyan-500 px-6 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isStreaming ? "Szukanie..." : "Szukaj"}
      </button>
    </form>
  );
}
