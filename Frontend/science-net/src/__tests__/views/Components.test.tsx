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
  it("renders brand logo without navigation tabs and dispatches create callback", () => {
    const onOpenCreate = vi.fn();

    render(<HeaderNav onOpenCreate={onOpenCreate} />);

    expect(screen.getByRole("heading", { name: "ScienceNet" })).toBeInTheDocument();
    expect(screen.queryByTestId("nav-tab-search")).not.toBeInTheDocument();
    expect(screen.queryByTestId("nav-tab-database")).not.toBeInTheDocument();

    const createBtn = screen.getByTestId("btn-open-create");
    expect(createBtn).toHaveTextContent("+ Dodaj wpis");
    fireEvent.click(createBtn);
    expect(onOpenCreate).toHaveBeenCalledTimes(1);
  });
});

describe("SearchBar", () => {
  it("renders Szukaj vs Szukanie... and prevents default form submission", () => {
    const onSubmit = vi.fn();
    const { rerender, container } = render(
      <SearchBar
        query="mars"
        isStreaming={false}
        onQueryChange={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByTestId("btn-search-submit")).toHaveTextContent("Szukaj");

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
      />,
    );
    expect(screen.getByTestId("btn-search-submit")).toHaveTextContent("Szukanie...");
  });
});

describe("StreamStatusBar", () => {
  it("returns null when idle with no origin, and renders streaming/origin variants cleanly", () => {
    const { container, rerender } = render(
      <StreamStatusBar origin={null} loaded={0} total={0} isStreaming={false} />,
    );
    expect(container.firstChild).toBeNull();

    rerender(
      <StreamStatusBar origin={null} loaded={0} total={5} isStreaming={true} />,
    );
    expect(screen.queryByTestId("origin-badge")).not.toBeInTheDocument();
    expect(screen.getByText("Strumieniowanie danych...")).toBeInTheDocument();
    expect(screen.getByTestId("stream-progress")).toHaveTextContent("Załadowano 0 / 5");

    rerender(
      <StreamStatusBar origin="nasa_api" loaded={2} total={5} isStreaming={true} />,
    );
    const nasaBadge = screen.getByTestId("origin-badge");
    expect(nasaBadge).toHaveTextContent("Źródło: NASA API");
    expect(nasaBadge).toHaveClass("inline-flex", "border-cyan-500/40", "bg-cyan-500/15");
    expect(screen.getByText("Strumieniowanie danych...")).toBeInTheDocument();

    rerender(
      <StreamStatusBar origin="database" loaded={5} total={5} isStreaming={false} />,
    );
    const dbBadge = screen.getByTestId("origin-badge");
    expect(dbBadge).toHaveTextContent("Źródło: Baza danych");
    expect(dbBadge).toHaveClass("inline-flex", "border-emerald-500/40", "bg-emerald-500/15");
    expect(screen.queryByText("Strumieniowanie danych...")).not.toBeInTheDocument();
  });
});

describe("ItemCard", () => {
  it("renders NASA badge styling, query tag, description, and translate states", () => {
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

    const sourceBadge = screen.getByText("NASA API");
    expect(sourceBadge).toHaveClass("rounded-full", "bg-indigo-500/20", "text-indigo-200");
    expect(screen.getByText("#mars")).toBeInTheDocument();
    expect(screen.getByText("Mars Rover")).toBeInTheDocument();
    expect(screen.getByText("Opis Marsa")).toBeInTheDocument();
    expect(screen.queryByTestId("translation-badge")).not.toBeInTheDocument();

    const translateBtn = screen.getByTestId("btn-item-translate");
    expect(translateBtn).toHaveTextContent("Przetłumacz na PL");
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

    // Translated state displays Polish content, PL badge, and toggle-back label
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
    expect(screen.getByTestId("btn-item-translate")).toHaveTextContent("Pokaż oryginał");
  });

  it("renders manual badge styling, omits empty query tag, and falls back when description is null", () => {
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

    const sourceBadge = screen.getByText("Własny wpis");
    expect(sourceBadge).toHaveClass("rounded-full", "bg-amber-500/20", "text-amber-200");
    expect(screen.queryByText(/^#/)).not.toBeInTheDocument();
    expect(screen.getByText("Brak opisu.")).toBeInTheDocument();
  });
});

describe("ItemDetailModal", () => {
  it("renders optional fields, fallbacks, Polish translation view, and translate callback", () => {
    const onTranslate = vi.fn();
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
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText("#apollo")).toBeInTheDocument();
    expect(screen.getByText("NASA ID: PIA42")).toBeInTheDocument();
    expect(screen.getByText("Apollo Mission")).toBeInTheDocument();
    expect(screen.getByText("Pełny opis")).toBeInTheDocument();
    expect(screen.queryByTestId("translation-badge")).not.toBeInTheDocument();

    const detailTranslateBtn = screen.getByTestId("btn-detail-translate");
    expect(detailTranslateBtn).toHaveTextContent("Przetłumacz na PL");
    expect(detailTranslateBtn).not.toBeDisabled();
    fireEvent.click(detailTranslateBtn);
    expect(onTranslate).toHaveBeenCalledWith(item);

    rerender(
      <ItemDetailModal
        item={item}
        isTranslating={true}
        isTranslated={false}
        onTranslate={onTranslate}
        onClose={vi.fn()}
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
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByTestId("translation-badge")).toHaveTextContent("PL");
    expect(screen.getByText("Misja Apollo")).toBeInTheDocument();
    expect(screen.getByText("Pełny opis po polsku")).toBeInTheDocument();
    expect(screen.getByTestId("btn-detail-translate")).toHaveTextContent("Pokaż oryginał");

    rerender(
      <ItemDetailModal
        item={makeItem({ query_tag: null, nasa_id: null, description: null })}
        isTranslating={false}
        isTranslated={false}
        onTranslate={onTranslate}
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByText(/^#/)).not.toBeInTheDocument();
    expect(screen.queryByText(/NASA ID:/)).not.toBeInTheDocument();
    expect(screen.getByText("Brak szczegółowego opisu.")).toBeInTheDocument();
  });
});

describe("ItemFormModal", () => {
  it("initializes create and edit forms, handles all field edits, prevents default submit, and resets state via formKey", () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    const { rerender, container } = render(
      <ItemFormModal
        modal={{ mode: "create" }}
        isMutating={false}
        errorMessage={null}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.getByRole("heading", { name: "Nowy wpis naukowy" })).toBeInTheDocument();
    expect(screen.getByTestId("input-title")).toHaveValue("");
    expect(screen.getByTestId("input-description")).toHaveValue("");
    expect(screen.getByTestId("input-image-url")).toHaveValue("");
    expect(screen.getByTestId("input-query-tag")).toHaveValue("");
    expect(screen.getByTestId("btn-form-submit")).toHaveTextContent("Zapisz");
    expect(container.querySelector("p")).toBeNull();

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
        onCancel={vi.fn()}
      />,
    );

    expect(screen.getByRole("heading", { name: "Edytuj wpis" })).toBeInTheDocument();
    expect(screen.getByText("Błąd zapisu")).toBeInTheDocument();
    expect(screen.getByTestId("btn-form-submit")).toHaveTextContent("Zapisywanie...");
    expect(screen.getByTestId("input-title")).toHaveValue("Wpis A");
    expect(screen.getByTestId("input-description")).toHaveValue("");
    expect(screen.getByTestId("input-image-url")).toHaveValue("");
    expect(screen.getByTestId("input-query-tag")).toHaveValue("");

    // Switch to edit a second item with populated fields -> formKey must remount and prefill new item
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
        onCancel={vi.fn()}
      />,
    );

    expect(screen.getByTestId("input-title")).toHaveValue("Wpis B");
    expect(screen.getByTestId("input-description")).toHaveValue("Opis B");
    expect(screen.getByTestId("input-image-url")).toHaveValue("https://b.pl/img.jpg");
    expect(screen.getByTestId("input-query-tag")).toHaveValue("tagB");

    // Switch back to create mode -> formKey resets inputs to empty
    rerender(
      <ItemFormModal
        modal={{ mode: "create" }}
        isMutating={false}
        errorMessage={null}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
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
