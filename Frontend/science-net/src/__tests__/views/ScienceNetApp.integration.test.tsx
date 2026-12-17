import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ScienceItem } from "@/src/models/scienceItem";
import { ApiClient } from "@/src/services/apiClient";
import { ScienceNetStore } from "@/src/controllers/scienceNetStore";
import { ScienceNetApp } from "@/src/views/ScienceNetApp";

function makeItem(overrides: Partial<ScienceItem> = {}): ScienceItem {
  return {
    id: 1,
    search_query_id: 10,
    nasa_id: "PIA00001",
    title: "Apollo 11 Moon",
    description: "Historic landing on the Moon.",
    title_pl: null,
    description_pl: null,
    image_url: "https://images-assets.nasa.gov/image/PIA00001/PIA00001~thumb.jpg",
    query_tag: "apollo 11",
    date_created: "1969-07-20T00:00:00Z",
    source: "nasa_api",
    created_at: "2024-01-01T00:00:00Z",
    updated_at: "2024-01-01T00:00:00Z",
    ...overrides,
  };
}

function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe("ScienceNetApp unified SPA integration", () => {
  const originalObserver = globalThis.IntersectionObserver;

  afterEach(() => {
    ScienceNetStore.resetInstance();
    ApiClient.resetInstance();
    globalThis.IntersectionObserver = originalObserver;
  });

  it("loads initial empty state without tabs, streams search results, resets lazy batch on new search, and supports card/detail translation", async () => {
    let observerCallback: IntersectionObserverCallback | null = null;
    class MockIntersectionObserver implements IntersectionObserver {
      readonly root = null;
      readonly rootMargin = "160px";
      readonly thresholds = [0];
      constructor(cb: IntersectionObserverCallback) {
        observerCallback = cb;
      }
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
      takeRecords = vi.fn(() => []);
    }
    globalThis.IntersectionObserver =
      MockIntersectionObserver as unknown as typeof IntersectionObserver;

    const batchItems = Array.from({ length: 8 }, (_, idx) =>
      makeItem({ id: idx + 1, title: `Apollo 11 #${idx + 1}` }),
    );
    const translatedFirst: ScienceItem = {
      ...batchItems[0],
      title_pl: "Apollo 11 po polsku #1",
      description_pl: "Polski opis lądowania na Księżycu.",
    };
    const initialLoadGate = deferred<ScienceItem[]>();
    const translateGate = deferred<ScienceItem>();
    let searchCount = 0;

    const mockApi = {
      listItems: vi.fn().mockReturnValue(initialLoadGate.promise),
      streamSearch: vi.fn(async (_q, handlers) => {
        searchCount += 1;
        handlers.onMeta?.({
          origin: searchCount === 1 ? "nasa_api" : "database",
          query: "apollo 11",
          total: batchItems.length,
        });
        for (const item of batchItems) {
          handlers.onItem?.(item);
        }
        handlers.onDone?.();
      }),
      translateItem: vi.fn().mockReturnValue(translateGate.promise),
      resolveItemImageUrl: vi.fn((item: ScienceItem) =>
        item.image_url ? `http://127.0.0.1:8000/api/images/stream/${item.id}` : null,
      ),
    } as unknown as ApiClient;
    ApiClient.setInstance(mockApi);

    render(<ScienceNetApp />);

    // No navigation tabs exist in unified SPA
    expect(screen.queryByTestId("nav-tab-search")).not.toBeInTheDocument();
    expect(screen.queryByTestId("nav-tab-database")).not.toBeInTheDocument();
    expect(screen.getByTestId("btn-open-create")).toHaveTextContent("+ Dodaj wpis");

    // Shows loading indicator while initial DB fetch is in flight
    expect(screen.getByText("Ładowanie zapisanych zasobów...")).toBeInTheDocument();

    // Resolve empty initial DB load -> shows clean Polish initial prompt
    initialLoadGate.resolve([]);
    await waitFor(() => {
      expect(
        screen.getByText(
          "Wpisz frazę, aby przeszukać zasoby NASA lub dodaj własny wpis.",
        ),
      ).toBeInTheDocument();
    });

    // First search -> NASA API origin, initial batch of 6 cards
    fireEvent.change(screen.getByTestId("search-input"), {
      target: { value: "apollo 11" },
    });
    fireEvent.click(screen.getByTestId("btn-search-submit"));

    await waitFor(() => {
      expect(screen.getByTestId("origin-badge")).toHaveTextContent("Źródło: NASA API");
    });
    expect(screen.getByTestId("stream-progress")).toHaveTextContent("Załadowano 8 / 8");
    expect(screen.getAllByTestId("item-card")).toHaveLength(6);

    // Trigger lazy load to reveal all 8 cards
    act(() => {
      observerCallback?.(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    });
    expect(screen.getAllByTestId("item-card")).toHaveLength(8);

    // Open detail modal -> start translation inside detail modal (verifies isTranslating & isTranslated forwarding)
    fireEvent.click(screen.getAllByTestId("btn-item-details")[0]);
    expect(screen.getByTestId("detail-modal")).toHaveTextContent("Apollo 11 #1");
    expect(screen.getByTestId("btn-detail-translate")).not.toBeDisabled();
    expect(screen.getByTestId("btn-detail-translate")).toHaveTextContent("Przetłumacz na PL");

    fireEvent.click(screen.getByTestId("btn-detail-translate"));
    expect(screen.getByTestId("btn-detail-translate")).toBeDisabled();
    expect(screen.getByTestId("btn-detail-translate")).toHaveTextContent("Tłumaczenie...");

    translateGate.resolve(translatedFirst);
    await waitFor(() => {
      expect(screen.getByTestId("detail-modal")).toHaveTextContent("Apollo 11 po polsku #1");
    });
    expect(screen.getByTestId("btn-detail-translate")).toHaveTextContent("Pokaż oryginał");
    expect(screen.getAllByTestId("translation-badge")).toHaveLength(2);

    fireEvent.click(screen.getByTestId("btn-close-detail"));
    expect(screen.queryByTestId("detail-modal")).not.toBeInTheDocument();

    // Toggle translation OFF directly from the card
    fireEvent.click(screen.getAllByTestId("btn-item-translate")[0]);
    expect(screen.getAllByTestId("item-card")[0]).toHaveTextContent("Apollo 11 #1");
    expect(screen.queryByTestId("translation-badge")).not.toBeInTheDocument();

    // Re-open detail modal on cached-translation item while toggled OFF -> must show original text, not Polish
    fireEvent.click(screen.getAllByTestId("btn-item-details")[0]);
    expect(screen.getByTestId("detail-modal")).toHaveTextContent("Apollo 11 #1");
    expect(screen.getByTestId("btn-detail-translate")).toHaveTextContent("Przetłumacz na PL");
    expect(screen.queryByTestId("translation-badge")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("btn-close-detail"));

    // Second search -> Database origin and LazyItemGrid remounts back to 6 visible cards via key
    fireEvent.click(screen.getByTestId("btn-search-submit"));
    await waitFor(() => {
      expect(screen.getByTestId("origin-badge")).toHaveTextContent("Źródło: Baza danych");
    });
    expect(screen.getAllByTestId("item-card")).toHaveLength(6);
  });

  it("displays persisted database items immediately on mount and supports full CRUD in the unified grid", async () => {
    const existingItem = makeItem({
      id: 50,
      nasa_id: null,
      title: "Zapisana Galaktyka",
      description: "Wpis w bazie danych.",
      source: "manual",
    });
    const createdItem = makeItem({
      id: 100,
      nasa_id: null,
      title: "Mgławica Oriona",
      description: "Obserwacja amatorska.",
      image_url: "https://example.com/orion.jpg",
      query_tag: "orion",
      source: "manual",
    });
    const editedItem = {
      ...createdItem,
      title: "Mgławica Oriona M42",
    };

    const mockApi = {
      listItems: vi.fn().mockResolvedValue([existingItem]),
      createItem: vi.fn().mockResolvedValue(createdItem),
      updateItem: vi.fn().mockResolvedValue(editedItem),
      deleteItem: vi.fn().mockResolvedValue(undefined),
      resolveItemImageUrl: vi.fn((item: ScienceItem) => item.image_url),
    } as unknown as ApiClient;
    ApiClient.setInstance(mockApi);

    render(<ScienceNetApp />);

    // Existing DB item appears immediately in the unified grid
    await waitFor(() => {
      expect(screen.getByText("Zapisana Galaktyka")).toBeInTheDocument();
    });

    // Open create modal and test validation on empty title
    fireEvent.click(screen.getByTestId("btn-open-create"));
    expect(screen.getByTestId("item-form-modal")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("btn-form-submit"));
    expect(screen.getByText("Tytuł jest wymagany.")).toBeInTheDocument();

    // Cancel closes modal
    fireEvent.click(screen.getByTestId("btn-form-cancel"));
    expect(screen.queryByTestId("item-form-modal")).not.toBeInTheDocument();

    // Create valid item -> immediately prepended to unified grid
    fireEvent.click(screen.getByTestId("btn-open-create"));
    fireEvent.change(screen.getByTestId("input-title"), {
      target: { value: "Mgławica Oriona" },
    });
    fireEvent.change(screen.getByTestId("input-description"), {
      target: { value: "Obserwacja amatorska." },
    });
    fireEvent.change(screen.getByTestId("input-image-url"), {
      target: { value: "https://example.com/orion.jpg" },
    });
    fireEvent.change(screen.getByTestId("input-query-tag"), {
      target: { value: "orion" },
    });
    fireEvent.click(screen.getByTestId("btn-form-submit"));

    await waitFor(() => {
      expect(screen.queryByTestId("item-form-modal")).not.toBeInTheDocument();
    });
    expect(screen.getAllByTestId("item-card")).toHaveLength(2);
    expect(screen.getAllByTestId("item-card")[0]).toHaveTextContent("Mgławica Oriona");

    // Edit prepended item
    fireEvent.click(screen.getAllByTestId("btn-item-edit")[0]);
    expect(screen.getByTestId("input-title")).toHaveValue("Mgławica Oriona");
    fireEvent.change(screen.getByTestId("input-title"), {
      target: { value: "Mgławica Oriona M42" },
    });
    fireEvent.click(screen.getByTestId("btn-form-submit"));

    await waitFor(() => {
      expect(screen.getByText("Mgławica Oriona M42")).toBeInTheDocument();
    });

    // Delete cancel -> item stays
    fireEvent.click(screen.getAllByTestId("btn-item-delete")[0]);
    expect(screen.getByTestId("confirm-delete-modal")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("btn-cancel-delete"));
    expect(screen.queryByTestId("confirm-delete-modal")).not.toBeInTheDocument();
    expect(screen.getByText("Mgławica Oriona M42")).toBeInTheDocument();

    // Delete confirm -> item removed
    fireEvent.click(screen.getAllByTestId("btn-item-delete")[0]);
    fireEvent.click(screen.getByTestId("btn-confirm-delete"));

    await waitFor(() => {
      expect(screen.queryByText("Mgławica Oriona M42")).not.toBeInTheDocument();
    });
    expect(mockApi.deleteItem).toHaveBeenCalledWith(100);
    expect(screen.getAllByTestId("item-card")).toHaveLength(1);
  });

  it("handles empty search results and dismissible error alert banner", async () => {
    const streamGate = deferred();
    const mockApi = {
      streamSearch: vi.fn(async (_q, handlers) => {
        handlers.onMeta?.({ origin: "nasa_api", query: "xyz", total: 0 });
        await streamGate.promise;
        handlers.onDone?.();
      }),
      listItems: vi.fn().mockResolvedValue([]),
      resolveItemImageUrl: vi.fn(() => null),
    } as unknown as ApiClient;
    ApiClient.setInstance(mockApi);

    const { rerender } = render(<ScienceNetApp />);

    await waitFor(() => {
      expect(
        screen.getByText(
          "Wpisz frazę, aby przeszukać zasoby NASA lub dodaj własny wpis.",
        ),
      ).toBeInTheDocument();
    });
    expect(mockApi.listItems).toHaveBeenCalledTimes(1);

    // Replacing the controller singleton re-triggers initial item loading via useEffect([controller])
    ScienceNetStore.resetInstance();
    rerender(<ScienceNetApp />);
    await waitFor(() => {
      expect(mockApi.listItems).toHaveBeenCalledTimes(2);
    });

    // Submitting blank search displays dismissible Polish error banner
    fireEvent.click(screen.getByTestId("btn-search-submit"));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Wpisz frazę do wyszukania.",
    );
    fireEvent.click(screen.getByText("Zamknij"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    // Searching with 0 results hides empty prompt while streaming, then shows empty search result message
    fireEvent.change(screen.getByTestId("search-input"), {
      target: { value: "xyz" },
    });
    fireEvent.click(screen.getByTestId("btn-search-submit"));

    expect(
      screen.queryByText("Nie znaleziono wyników dla podanej frazy."),
    ).not.toBeInTheDocument();

    streamGate.resolve();
    await waitFor(() => {
      expect(
        screen.getByText("Nie znaleziono wyników dla podanej frazy."),
      ).toBeInTheDocument();
    });
  });
});
