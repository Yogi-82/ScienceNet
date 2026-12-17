import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ScienceItem } from "@/src/models/scienceItem";
import { ConfirmDeleteModal } from "@/src/views/ConfirmDeleteModal";
import { HeaderNav } from "@/src/views/HeaderNav";
import { ItemCard } from "@/src/views/ItemCard";
import { ItemDetailModal } from "@/src/views/ItemDetailModal";
import { ItemFormModal } from "@/src/views/ItemFormModal";
import { SearchBar } from "@/src/views/SearchBar";
import { StreamStatusBar } from "@/src/views/StreamStatusBar";
import { SuggestedArticlesSection } from "@/src/views/SuggestedArticlesSection";

function makeItem(overrides: Partial<ScienceItem> = {}): ScienceItem {
  return {
    id: 1,
    search_query_id: 10,
    nasa_id: "PIA00001",
    title: "Apollo 11",
    description: "Opis misji Apollo 11.",
    title_pl: null,
    description_pl: null,
    image_url: "https://example.com/apollo.jpg",
    query_tag: "apollo",
    date_created: "1969-07-20T00:00:00Z",
    source: "nasa_api",
    created_at: "2024-01-01T00:00:00Z",
    updated_at: "2024-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("HeaderNav", () => {
  it("renders minimal cosmic brand and dispatches create and home callbacks", () => {
    const onOpenCreate = vi.fn();
    const onGoHome = vi.fn();

    render(<HeaderNav onOpenCreate={onOpenCreate} onGoHome={onGoHome} />);

    const brandBtn = screen.getByRole("button", { name: "ScienceNet" });
    expect(brandBtn).toBeInTheDocument();
    expect(screen.queryByTestId("nav-tab-search")).not.toBeInTheDocument();
    expect(screen.queryByTestId("nav-tab-database")).not.toBeInTheDocument();
    expect(screen.queryByText(/NASA API/)).not.toBeInTheDocument();

    fireEvent.click(brandBtn);
    expect(onGoHome).toHaveBeenCalledTimes(1);

    const createBtn = screen.getByTestId("btn-open-create");
    expect(createBtn).toHaveTextContent("+ Dodaj wpis");
    fireEvent.click(createBtn);
    expect(onOpenCreate).toHaveBeenCalledTimes(1);
  });
});

describe("SearchBar", () => {
  it("renders floating search bar, Szukaj vs Szukanie..., prevents default submit, and handles 6 topic chips", () => {
    const onSubmit = vi.fn();
    const onSelectTopic = vi.fn();
    const { rerender, container } = render(
      <SearchBar
        query="  MARS "
        isStreaming={false}
        onQueryChange={vi.fn()}
        onSubmit={onSubmit}
        onSelectTopic={onSelectTopic}
      />,
    );

    expect(screen.getByTestId("btn-search-submit")).toHaveTextContent("Szukaj");

    const chips = screen.getAllByTestId("topic-chip");
    expect(chips).toHaveLength(6);
    expect(chips[0]).toHaveTextContent("Mars");
    expect(chips[0]).toHaveClass(
      "border-sky-400/50",
      "bg-sky-400/15",
      "font-semibold",
      "text-sky-100",
    );
    expect(chips[1]).toHaveTextContent("Apollo 11");
    expect(chips[1]).toHaveClass(
      "border-slate-400/20",
      "bg-white/[0.04]",
      "font-medium",
      "text-slate-300",
    );

    fireEvent.click(chips[5]);
    expect(onSelectTopic).toHaveBeenCalledWith("nebula");

    const form = container.querySelector("form")!;
    const submitEvent = new Event("submit", { bubbles: true, cancelable: true });
    form.dispatchEvent(submitEvent);
    expect(submitEvent.defaultPrevented).toBe(true);
    expect(onSubmit).toHaveBeenCalledTimes(1);

    rerender(
      <SearchBar
        query="mars"
        isStreaming={true}
        onQueryChange={vi.fn()}
        onSubmit={onSubmit}
        onSelectTopic={onSelectTopic}
      />,
    );
    expect(screen.getByTestId("btn-search-submit")).toHaveTextContent("Szukanie...");
  });
});

describe("StreamStatusBar", () => {
  it("returns null when idle with no origin or suggested link, and renders status variants cleanly", () => {
    const onShowSuggested = vi.fn();
    const { container, rerender } = render(
      <StreamStatusBar
        origin={null}
        loaded={0}
        total={0}
        isStreaming={false}
        showSuggestedButton={false}
        onShowSuggested={onShowSuggested}
      />,
    );
    expect(container.firstChild).toBeNull();

    // Only suggested button active (e.g. initial persisted DB items without search)
    rerender(
      <StreamStatusBar
        origin={null}
        loaded={0}
        total={0}
        isStreaming={false}
        showSuggestedButton={true}
        onShowSuggested={onShowSuggested}
      />,
    );
    expect(screen.queryByTestId("origin-badge")).not.toBeInTheDocument();
    expect(screen.queryByTestId("stream-progress")).not.toBeInTheDocument();
    const suggestedBtn = screen.getByTestId("btn-show-suggested");
    expect(suggestedBtn).toHaveTextContent("← Polecane");
    fireEvent.click(suggestedBtn);
    expect(onShowSuggested).toHaveBeenCalledTimes(1);

    // Streaming without origin yet
    rerender(
      <StreamStatusBar
        origin={null}
        loaded={0}
        total={5}
        isStreaming={true}
        showSuggestedButton={false}
        onShowSuggested={onShowSuggested}
      />,
    );
    expect(screen.queryByTestId("origin-badge")).not.toBeInTheDocument();
    expect(screen.queryByTestId("btn-show-suggested")).not.toBeInTheDocument();
    expect(screen.getByText("Strumieniowanie danych...")).toBeInTheDocument();
    expect(screen.getByTestId("stream-progress")).toHaveTextContent("Załadowano 0 / 5");

    // NASA API origin while streaming
    rerender(
      <StreamStatusBar
        origin="nasa_api"
        loaded={2}
        total={5}
        isStreaming={true}
        showSuggestedButton={true}
        onShowSuggested={onShowSuggested}
      />,
    );
    const nasaBadge = screen.getByTestId("origin-badge");
    expect(nasaBadge).toHaveTextContent("Źródło: NASA API");
    expect(nasaBadge).toHaveClass(
      "inline-flex",
      "border-sky-400/35",
      "bg-sky-400/10",
      "text-sky-200",
    );
    expect(screen.getByText("Strumieniowanie danych...")).toBeInTheDocument();

    // Database origin when done without suggested button (kills origin === null -> true)
    rerender(
      <StreamStatusBar
        origin="database"
        loaded={5}
        total={5}
        isStreaming={false}
        showSuggestedButton={false}
        onShowSuggested={onShowSuggested}
      />,
    );
    const dbBadge = screen.getByTestId("origin-badge");
    expect(dbBadge).toHaveTextContent("Źródło: Baza danych");
    expect(dbBadge).toHaveClass(
      "inline-flex",
      "border-emerald-400/35",
      "bg-emerald-400/10",
      "text-emerald-200",
    );
    expect(screen.queryByText("Strumieniowanie danych...")).not.toBeInTheDocument();
    expect(screen.queryByTestId("btn-show-suggested")).not.toBeInTheDocument();
    expect(screen.getByTestId("stream-progress")).toHaveTextContent("Załadowano 5 / 5");
  });
});

describe("SuggestedArticlesSection", () => {
  it("renders 6 curated editorial stories across 3 layout rows and triggers query on click", () => {
    const onSelectQuery = vi.fn();
    render(<SuggestedArticlesSection onSelectQuery={onSelectQuery} />);

    expect(screen.getByTestId("suggested-articles-section")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Polecane z kosmosu" }),
    ).toBeInTheDocument();

    const cards = screen.getAllByTestId("suggested-article-card");
    expect(cards).toHaveLength(6);
    expect(cards[0]).toHaveTextContent("Łazik Perseverance w kraterze Jezero");
    expect(cards[0]).toHaveTextContent("Czytaj artykuły o Marsie →");
    expect(screen.getByText("Eksploracja Marsa")).toHaveClass(
      "rounded-full",
      "border-amber-500/35",
    );
    expect(cards[1]).toHaveTextContent("Teleskop Jamesa Webba — głębokie pole kosmosu");
    expect(cards[1].firstChild).toHaveClass("aspect-[384/204]", "overflow-hidden");
    expect(screen.getByText("Teleskopy")).toHaveClass(
      "rounded-full",
      "border-violet-400/30",
    );
    expect(
      screen.getByRole("heading", {
        name: "Teleskop Jamesa Webba — głębokie pole kosmosu",
      }),
    ).toHaveClass("font-display", "text-xl");
    expect(cards[2]).toHaveTextContent("Misja Apollo 11 — pierwszy krok na Księżycu");
    expect(cards[3]).toHaveTextContent("Mgławica Carina w obiektywie Hubble’a");
    expect(cards[4]).toHaveTextContent("Pierścienie Saturna i księżyc Tytan");
    expect(cards[4].firstChild).toHaveClass("aspect-[588/220]", "overflow-hidden");
    expect(
      screen.getByRole("heading", {
        name: "Pierścienie Saturna i księżyc Tytan",
      }),
    ).toHaveClass("font-display", "text-[22px]");
    expect(cards[5]).toHaveTextContent("Międzynarodowa Stacja Kosmiczna (ISS)");

    fireEvent.click(cards[0]);
    expect(onSelectQuery).toHaveBeenCalledWith("mars");

    fireEvent.click(cards[3]);
    expect(onSelectQuery).toHaveBeenCalledWith("nebula");

    fireEvent.click(cards[5]);
    expect(onSelectQuery).toHaveBeenCalledWith("space station");
  });
});

describe("ItemCard", () => {
  it("renders clean photo-first editorial layout without technical badges and toggles translation state", () => {
    const onTranslate = vi.fn();
    const item = makeItem({
      source: "nasa_api",
      query_tag: "mars",
      title: "Mars Rover",
      description: "Opis Marsa",
      title_pl: "Łazik marsjański",
      description_pl: "Polski opis Marsa",
    });

    const { rerender } = render(
      <ItemCard
        item={item}
        isTranslating={false}
        isTranslated={false}
        onViewDetails={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onTranslate={onTranslate}
      />,
    );

    expect(screen.queryByText("NASA API")).not.toBeInTheDocument();
    expect(screen.queryByText("Własny wpis")).not.toBeInTheDocument();
    expect(screen.queryByText("#mars")).not.toBeInTheDocument();
    expect(screen.getByText("Mars Rover")).toBeInTheDocument();
    expect(screen.getByText("Opis Marsa")).toBeInTheDocument();
    expect(screen.getByTestId("btn-item-details")).toHaveTextContent("Czytaj");
    expect(screen.queryByTestId("translation-badge")).not.toBeInTheDocument();

    const translateBtn = screen.getByTestId("btn-item-translate");
    expect(translateBtn).toHaveTextContent("Przetłumacz na PL");
    expect(translateBtn).toHaveClass(
      "border-indigo-400/35",
      "bg-indigo-400/12",
      "text-indigo-200",
    );
    expect(translateBtn).not.toBeDisabled();
    fireEvent.click(translateBtn);
    expect(onTranslate).toHaveBeenCalledWith(item);

    // Translating state disables button and updates label
    rerender(
      <ItemCard
        item={item}
        isTranslating={true}
        isTranslated={false}
        onViewDetails={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onTranslate={onTranslate}
      />,
    );
    expect(screen.getByTestId("btn-item-translate")).toHaveTextContent("Tłumaczenie...");
    expect(screen.getByTestId("btn-item-translate")).toBeDisabled();

    // Translated state displays Polish content, floating PL badge, and cyan toggle-back button
    rerender(
      <ItemCard
        item={item}
        isTranslating={false}
        isTranslated={true}
        onViewDetails={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onTranslate={onTranslate}
      />,
    );
    expect(screen.getByTestId("translation-badge")).toHaveTextContent("PL");
    expect(screen.getByText("Łazik marsjański")).toBeInTheDocument();
    expect(screen.getByText("Polski opis Marsa")).toBeInTheDocument();
    const translatedBtn = screen.getByTestId("btn-item-translate");
    expect(translatedBtn).toHaveTextContent("Pokaż oryginał");
    expect(translatedBtn).toHaveClass(
      "border-cyan-400/35",
      "bg-cyan-400/12",
      "text-cyan-300",
    );
  });

  it("renders fallback description when description is null", () => {
    render(
      <ItemCard
        item={makeItem({ source: "manual", query_tag: null, description: null })}
        isTranslating={false}
        isTranslated={false}
        onViewDetails={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onTranslate={vi.fn()}
      />,
    );

    expect(screen.queryByText("Własny wpis")).not.toBeInTheDocument();
    expect(screen.getByText("Brak opisu.")).toBeInTheDocument();
  });
});

describe("ItemDetailModal", () => {
  it("renders clean magazine reader without technical metadata table and handles translate, edit, delete, and close", () => {
    const onTranslate = vi.fn();
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    const onClose = vi.fn();
    const item = makeItem({
      query_tag: "apollo",
      nasa_id: "PIA42",
      title: "Apollo Mission",
      description: "Pełny opis",
      title_pl: "Misja Apollo",
      description_pl: "Pełny opis po polsku",
    });

    const { rerender } = render(
      <ItemDetailModal
        item={item}
        isTranslating={false}
        isTranslated={false}
        onTranslate={onTranslate}
        onEdit={onEdit}
        onDelete={onDelete}
        onClose={onClose}
      />,
    );

    expect(screen.queryByText("#apollo")).not.toBeInTheDocument();
    expect(screen.queryByText(/NASA ID/)).not.toBeInTheDocument();
    expect(screen.queryByText("Dodano do bazy")).not.toBeInTheDocument();
    expect(screen.getByText("Apollo Mission")).toBeInTheDocument();
    expect(screen.getByText("Pełny opis")).toBeInTheDocument();
    expect(screen.queryByTestId("translation-badge")).not.toBeInTheDocument();

    const detailTranslateBtn = screen.getByTestId("btn-detail-translate");
    expect(detailTranslateBtn).toHaveTextContent("Przetłumacz na PL");
    expect(detailTranslateBtn).toHaveClass(
      "border-indigo-400/35",
      "bg-indigo-400/12",
      "text-indigo-200",
    );
    expect(detailTranslateBtn).not.toBeDisabled();
    fireEvent.click(detailTranslateBtn);
    expect(onTranslate).toHaveBeenCalledWith(item);

    fireEvent.click(screen.getByRole("button", { name: "Edytuj" }));
    expect(onEdit).toHaveBeenCalledWith(item);

    fireEvent.click(screen.getByRole("button", { name: "Usuń" }));
    expect(onDelete).toHaveBeenCalledWith(item);

    fireEvent.click(screen.getByTestId("btn-close-detail"));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText("Zamknij"));
    expect(onClose).toHaveBeenCalledTimes(2);

    rerender(
      <ItemDetailModal
        item={item}
        isTranslating={true}
        isTranslated={false}
        onTranslate={onTranslate}
        onEdit={onEdit}
        onDelete={onDelete}
        onClose={onClose}
      />,
    );
    expect(screen.getByTestId("btn-detail-translate")).toHaveTextContent("Tłumaczenie...");
    expect(screen.getByTestId("btn-detail-translate")).toBeDisabled();

    rerender(
      <ItemDetailModal
        item={item}
        isTranslating={false}
        isTranslated={true}
        onTranslate={onTranslate}
        onEdit={onEdit}
        onDelete={onDelete}
        onClose={onClose}
      />,
    );
    expect(screen.getByTestId("translation-badge")).toHaveTextContent("PL");
    expect(screen.getByText("Misja Apollo")).toBeInTheDocument();
    expect(screen.getByText("Pełny opis po polsku")).toBeInTheDocument();
    const translatedDetailBtn = screen.getByTestId("btn-detail-translate");
    expect(translatedDetailBtn).toHaveTextContent("Pokaż oryginał");
    expect(translatedDetailBtn).toHaveClass(
      "border-cyan-400/35",
      "bg-cyan-400/12",
      "text-cyan-300",
    );

    rerender(
      <ItemDetailModal
        item={makeItem({ query_tag: null, nasa_id: null, description: null })}
        isTranslating={false}
        isTranslated={false}
        onTranslate={onTranslate}
        onEdit={onEdit}
        onDelete={onDelete}
        onClose={onClose}
      />,
    );

    expect(screen.getByText("Brak szczegółowego opisu.")).toBeInTheDocument();
  });
});

describe("ItemFormModal", () => {
  it("initializes create and edit forms, handles all field edits, prevents default submit, and resets state via key", () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    const onCancel = vi.fn();
    const { rerender, container } = render(
      <ItemFormModal
        modal={{ mode: "create" }}
        isMutating={false}
        errorMessage={null}
        onSubmit={onSubmit}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByRole("heading", { name: "Nowy artykuł" })).toBeInTheDocument();
    expect(
      screen.getByText("Dodaj własny wpis do kosmicznej kolekcji"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("input-title")).toHaveValue("");
    expect(screen.getByTestId("input-description")).toHaveValue("");
    expect(screen.getByTestId("input-image-url")).toHaveValue("");
    expect(screen.getByTestId("input-query-tag")).toHaveValue("");
    expect(screen.getByTestId("btn-form-submit")).toHaveTextContent("Zapisz");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Zamknij formularz" }));
    expect(onCancel).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByTestId("input-title"), { target: { value: "Tytuł" } });
    fireEvent.change(screen.getByTestId("input-description"), { target: { value: "Opis" } });
    fireEvent.change(screen.getByTestId("input-image-url"), { target: { value: "https://a.pl/1.png" } });
    fireEvent.change(screen.getByTestId("input-query-tag"), { target: { value: "tag1" } });

    const form = container.querySelector("form")!;
    const submitEvent = new Event("submit", { bubbles: true, cancelable: true });
    form.dispatchEvent(submitEvent);
    expect(submitEvent.defaultPrevented).toBe(true);
    expect(onSubmit).toHaveBeenCalledWith({
      title: "Tytuł",
      description: "Opis",
      image_url: "https://a.pl/1.png",
      query_tag: "tag1",
    });

    // Switch to edit mode with null optional fields + mutating + error state
    const itemA = makeItem({
      id: 11,
      title: "Wpis A",
      description: null,
      image_url: null,
      query_tag: null,
    });
    rerender(
      <ItemFormModal
        modal={{ mode: "edit", item: itemA }}
        isMutating={true}
        errorMessage="Błąd zapisu"
        onSubmit={onSubmit}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByRole("heading", { name: "Edytuj artykuł" })).toBeInTheDocument();
    expect(
      screen.getByText("Zaktualizuj treść zapisanego wpisu"),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Błąd zapisu");
    expect(screen.getByTestId("btn-form-submit")).toHaveTextContent("Zapisywanie...");
    expect(screen.getByTestId("input-title")).toHaveValue("Wpis A");
    expect(screen.getByTestId("input-description")).toHaveValue("");
    expect(screen.getByTestId("input-image-url")).toHaveValue("");
    expect(screen.getByTestId("input-query-tag")).toHaveValue("");

    // Switch to edit a second item with populated fields -> key must remount and prefill new item
    const itemB = makeItem({
      id: 22,
      title: "Wpis B",
      description: "Opis B",
      image_url: "https://b.pl/img.jpg",
      query_tag: "tagB",
    });
    rerender(
      <ItemFormModal
        modal={{ mode: "edit", item: itemB }}
        isMutating={false}
        errorMessage={null}
        onSubmit={onSubmit}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByTestId("input-title")).toHaveValue("Wpis B");
    expect(screen.getByTestId("input-description")).toHaveValue("Opis B");
    expect(screen.getByTestId("input-image-url")).toHaveValue("https://b.pl/img.jpg");
    expect(screen.getByTestId("input-query-tag")).toHaveValue("tagB");

    // Switch back to create mode -> resets inputs to empty
    rerender(
      <ItemFormModal
        modal={{ mode: "create" }}
        isMutating={false}
        errorMessage={null}
        onSubmit={onSubmit}
        onCancel={onCancel}
      />,
    );
    expect(screen.getByTestId("input-title")).toHaveValue("");
  });
});

describe("ConfirmDeleteModal", () => {
  it("renders Usuń vs Usuwanie... based on isMutating state", () => {
    const item = makeItem({ title: "Kometa" });
    const { rerender } = render(
      <ConfirmDeleteModal
        item={item}
        isMutating={false}
        onConfirm={vi.fn().mockResolvedValue(true)}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.getByTestId("btn-confirm-delete")).toHaveTextContent("Usuń");
    expect(screen.getByTestId("btn-confirm-delete")).not.toBeDisabled();

    rerender(
      <ConfirmDeleteModal
        item={item}
        isMutating={true}
        onConfirm={vi.fn().mockResolvedValue(true)}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getByTestId("btn-confirm-delete")).toHaveTextContent("Usuwanie...");
    expect(screen.getByTestId("btn-confirm-delete")).toBeDisabled();
  });
});
