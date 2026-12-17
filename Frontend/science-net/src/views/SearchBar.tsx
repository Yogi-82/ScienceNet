"use client";

import type { FormEvent } from "react";
import { TOPIC_PILLS } from "@/src/models/suggestedArticles";

interface SearchBarProps {
  query: string;
  isStreaming: boolean;
  onQueryChange: (value: string) => void;
  onSubmit: () => void;
  onSelectTopic: (topicQuery: string) => void;
}

export function SearchBar({
  query,
  isStreaming,
  onQueryChange,
  onSubmit,
  onSelectTopic,
}: SearchBarProps) {
  const normalizedQuery = query.trim().toLowerCase();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit();
  }

  return (
    <div className="mx-auto flex w-full max-w-[680px] flex-col items-center gap-4">
      <form
        onSubmit={handleSubmit}
        className="flex h-[60px] w-full items-center gap-2 rounded-full border border-indigo-400/30 bg-[#0B1229]/90 pl-5 pr-1.5 shadow-[0_0_28px_rgba(56,189,248,0.12),0_12px_36px_rgba(2,6,23,0.55)] backdrop-blur-md transition focus-within:border-sky-400/50"
      >
        <label htmlFor="science-search-input" className="sr-only">
          Wyszukaj zasoby naukowe
        </label>
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="h-[18px] w-[18px] shrink-0 text-slate-400"
        >
          <circle cx="11" cy="11" r="7" />
          <path strokeLinecap="round" d="m20 20-3.5-3.5" />
        </svg>
        <input
          id="science-search-input"
          type="text"
          data-testid="search-input"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Szukaj tematów z kosmosu, np. Mars, Apollo, Hubble..."
          className="w-full flex-1 bg-transparent px-2 text-[15px] text-slate-50 placeholder:text-slate-500 focus:outline-none"
        />
        <button
          type="submit"
          data-testid="btn-search-submit"
          className="h-[48px] shrink-0 cursor-pointer rounded-full bg-gradient-to-r from-[#38BDF8] to-[#818CF8] px-6 text-sm font-semibold text-[#030612] shadow-[0_0_18px_rgba(56,189,248,0.25)] transition hover:brightness-110"
        >
          {isStreaming ? "Szukanie..." : "Szukaj"}
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {TOPIC_PILLS.map((topic) => {
          const isActive = normalizedQuery === topic.query;
          const chipStyle = isActive
            ? "border-sky-400/50 bg-sky-400/15 font-semibold text-sky-100"
            : "border-slate-400/20 bg-white/[0.04] font-medium text-slate-300";

          return (
            <button
              key={topic.query}
              type="button"
              data-testid="topic-chip"
              onClick={() => onSelectTopic(topic.query)}
              className={`cursor-pointer rounded-full border px-4 py-1.5 text-[13px] transition hover:border-sky-400/40 hover:text-slate-100 ${chipStyle}`}
            >
              {topic.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
