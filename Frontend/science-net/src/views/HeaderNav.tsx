"use client";

interface HeaderNavProps {
  onOpenCreate: () => void;
  onGoHome: () => void;
}

export function HeaderNav({ onOpenCreate, onGoHome }: HeaderNavProps) {
  return (
    <header className="sticky top-0 z-30 h-[72px] border-b border-slate-400/12 bg-[#060B1E]/75 backdrop-blur-xl">
      <div className="mx-auto flex h-full w-full max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6">
        <button
          type="button"
          onClick={onGoHome}
          className="inline-flex cursor-pointer items-center gap-3 text-left transition hover:opacity-90"
        >
          {/* Static local SVG artwork from public/cosmic/ */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/cosmic/orbital-emblem.svg"
            alt=""
            width={34}
            height={34}
            className="h-[34px] w-[34px] shrink-0"
          />
          <span className="font-display text-xl font-bold tracking-[-0.02em] text-slate-50">
            ScienceNet
          </span>
        </button>

        <button
          type="button"
          data-testid="btn-open-create"
          onClick={onOpenCreate}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-violet-400/40 bg-violet-500/15 px-5 py-2.5 text-[13px] font-semibold text-slate-50 shadow-[0_0_20px_rgba(124,58,237,0.22)] transition hover:border-violet-300/60 hover:bg-violet-500/25"
        >
          + Dodaj wpis
        </button>
      </div>
    </header>
  );
}
