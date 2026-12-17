"use client";

import {
  SUGGESTED_ARTICLES,
  type SuggestedArticle,
} from "@/src/models/suggestedArticles";

interface SuggestedArticlesSectionProps {
  onSelectQuery: (query: string) => void;
}

interface EditorialCardProps {
  article: SuggestedArticle;
  aspectClassName: string;
  titleClassName: string;
  onSelectQuery: (query: string) => void;
}

function EditorialCard({
  article,
  aspectClassName,
  titleClassName,
  onSelectQuery,
}: EditorialCardProps) {
  return (
    <button
      type="button"
      data-testid="suggested-article-card"
      onClick={() => onSelectQuery(article.query)}
      className="group flex cursor-pointer flex-col overflow-hidden rounded-[20px] border border-slate-400/15 bg-[#0B1126]/80 text-left shadow-[0_16px_40px_rgba(2,6,23,0.42)] transition hover:border-indigo-400/40"
    >
      <div className={`${aspectClassName} w-full overflow-hidden bg-[#060C22]`}>
        {/* Static local SVG artwork from public/cosmic/ */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={article.artworkSrc}
          alt=""
          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
        />
      </div>
      <div className="flex flex-1 flex-col items-start gap-3 px-6 pb-6 pt-5">
        <span
          className={`rounded-full border px-3 py-1 text-[11px] font-semibold tracking-[0.02em] ${article.pillClassName}`}
        >
          {article.category}
        </span>
        <h3
          className={`font-display font-bold tracking-[-0.015em] text-slate-50 ${titleClassName}`}
        >
          {article.title}
        </h3>
        <p className="text-sm leading-[22px] text-slate-400">
          {article.teaser}
        </p>
        <span className="mt-auto pt-1 text-[13px] font-semibold text-sky-300 transition group-hover:translate-x-1">
          {article.ctaLabel}
        </span>
      </div>
    </button>
  );
}

export function SuggestedArticlesSection({
  onSelectQuery,
}: SuggestedArticlesSectionProps) {
  const leadArticle = SUGGESTED_ARTICLES[0];
  const secondaryRow = SUGGESTED_ARTICLES.slice(1, 4);
  const featureRow = SUGGESTED_ARTICLES.slice(4, 6);

  return (
    <section
      data-testid="suggested-articles-section"
      className="flex flex-col gap-7 pb-16 pt-2"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="font-display text-[28px] font-bold tracking-[-0.02em] text-slate-50">
          Polecane z kosmosu
        </h2>
        <p className="text-sm text-slate-500">
          Wyselekcjonowane tematy z fotografiami NASA
        </p>
      </div>

      <button
        type="button"
        data-testid="suggested-article-card"
        onClick={() => onSelectQuery(leadArticle.query)}
        className="group grid w-full cursor-pointer grid-cols-1 overflow-hidden rounded-[24px] border border-slate-400/16 bg-[#0B1126]/85 text-left shadow-[0_24px_60px_rgba(2,6,23,0.55)] transition hover:border-indigo-400/40 lg:grid-cols-[55%_45%]"
      >
        <div className="aspect-[660/400] w-full overflow-hidden bg-[#060C22] lg:aspect-auto lg:min-h-[380px]">
          {/* Static local SVG artwork from public/cosmic/ */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={leadArticle.artworkSrc}
            alt=""
            className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
          />
        </div>
        <div className="flex flex-col items-start justify-center gap-4 p-7 sm:p-10 lg:px-11">
          <span
            className={`rounded-full border px-3 py-1 text-xs font-semibold tracking-[0.02em] ${leadArticle.pillClassName}`}
          >
            {leadArticle.category}
          </span>
          <h3 className="font-display text-2xl font-bold leading-tight tracking-[-0.02em] text-slate-50 sm:text-[30px]">
            {leadArticle.title}
          </h3>
          <p className="text-[15px] leading-6 text-slate-400">
            {leadArticle.teaser}
          </p>
          <span className="pt-2 text-sm font-semibold text-sky-400 transition group-hover:translate-x-1">
            {leadArticle.ctaLabel}
          </span>
        </div>
      </button>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {secondaryRow.map((article) => (
          <EditorialCard
            key={article.id}
            article={article}
            aspectClassName="aspect-[384/204]"
            titleClassName="text-xl leading-[26px]"
            onSelectQuery={onSelectQuery}
          />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {featureRow.map((article) => (
          <EditorialCard
            key={article.id}
            article={article}
            aspectClassName="aspect-[588/220]"
            titleClassName="text-[22px] leading-[28px]"
            onSelectQuery={onSelectQuery}
          />
        ))}
      </div>
    </section>
  );
}
