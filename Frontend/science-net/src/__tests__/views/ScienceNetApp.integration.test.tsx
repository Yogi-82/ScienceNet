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
    title: "Apollo 11 Księżyc",
    description: "Historyczne lądowanie na Księżycu.",
    image_url: "https://images-assets.nasa.gov/image/PIA00001/PIA00001~thumb.jpg",
    query_tag: "apollo 11",
    date_created: "1969-07-20T00:00:00Z",
    source: "nasa_api",
    created_at: "2024-01-01T00:00:00Z",
    updated_at: "2024-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("ScienceNetApp SPA integration", () => {
  const originalObserver = globalThis.IntersectionObserver;

  afterEach(() => {
    ScienceNetStore.resetInstance();
    ApiClient.resetInstance();
    globalThis.IntersectionObserver = originalObserver;
  });

  it("streams search results, resets lazy batch on new search, and supports detail/edit/delete actions on search cards", async () => {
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
    let searchCount = 0;

    const mockApi = {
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
      listItems: vi.fn().mockResolvedValue(batchItems),
      resolveItemImageUrl: vi.fn((item: ScienceItem) =>
        item.image_url ? `http://127.0.0.1:8000/api/images/stream/${item.id}` : null,
      ),
    } as unknown as ApiClient;
    ApiClient.setInstance(mockApi);

    render(<ScienceNetApp />);

    // Verify initial Polish empty prompt & navigation
    expect(
      screen.getByText(
        "Wpisz hasło naukowe, aby przeszukać archiwum NASA i lokalną bazę danych.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByTestId("nav-tab-search")).toHaveTextContent("Wyszukiwarka");
    expect(screen.getByTestId("nav-tab-database")).toHaveTextContent("Moja baza");
    expect(screen.getByTestId("btn-open-create")).toHaveTextContent("+ Dodaj wpis");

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

    // Open & close detail, edit, and delete modals from Search tab cards
    fireEvent.click(screen.getAllByTestId("btn-item-details")[0]);
    expect(screen.getByTestId("detail-modal")).toHaveTextContent("Apollo 11 #1");
    fireEvent.click(screen.getByTestId("btn-close-detail"));
    expect(screen.queryByTestId("detail-modal")).not.toBeInTheDocument();

    fireEvent.click(screen.getAllByTestId("btn-item-edit")[0]);
    expect(screen.getByTestId("item-form-modal")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("btn-form-cancel"));

    fireEvent.click(screen.getAllByTestId("btn-item-delete")[0]);
    expect(screen.getByTestId("confirm-delete-modal")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("btn-cancel-delete"));

    // Second search -> Database origin and LazyItemGrid remounts back to 6 visible cards via key
    fireEvent.click(screen.getByTestId("btn-search-submit"));
    await waitFor(() => {
      expect(screen.getByTestId("origin-badge")).toHaveTextContent("Źródło: Baza danych");
    });
    expect(screen.getAllByTestId("item-card")).toHaveLength(6);
  });

  it("supports full CRUD lifecycle and detail viewing in database tab", async () => {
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
      listItems: vi.fn().mockResolvedValue([createdItem]),
      createItem: vi.fn().mockResolvedValue(createdItem),
      updateItem: vi.fn().mockResolvedValue(editedItem),
      deleteItem: vi.fn().mockResolvedValue(undefined),
      resolveItemImageUrl: vi.fn((item: ScienceItem) => item.image_url),
    } as unknown as ApiClient;
    ApiClient.setInstance(mockApi);

    render(<ScienceNetApp />);

    // Open create modal and test validation on empty title
    fireEvent.click(screen.getByTestId("btn-open-create"));
    expect(screen.getByTestId("item-form-modal")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("btn-form-submit"));
    expect(screen.getByText("Tytuł jest wymagany.")).toBeInTheDocument();

    // Cancel closes modal
    fireEvent.click(screen.getByTestId("btn-form-cancel"));
    expect(screen.queryByTestId("item-form-modal")).not.toBeInTheDocument();

    // Create valid item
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

    // Switch to Moja baza tab and open details from Database tab card
    fireEvent.click(screen.getByTestId("nav-tab-database"));
    await waitFor(() => {
      expect(screen.getByText("Mgławica Oriona")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId("btn-item-details"));
    expect(screen.getByTestId("detail-modal")).toHaveTextContent("Mgławica Oriona");
    fireEvent.click(screen.getByTestId("btn-close-detail"));

    // Edit item
    fireEvent.click(screen.getByTestId("btn-item-edit"));
    expect(screen.getByTestId("input-title")).toHaveValue("Mgławica Oriona");
    fireEvent.change(screen.getByTestId("input-title"), {
      target: { value: "Mgławica Oriona M42" },
    });
    fireEvent.click(screen.getByTestId("btn-form-submit"));

    await waitFor(() => {
      expect(screen.getByText("Mgławica Oriona M42")).toBeInTheDocument();
    });

    // Delete cancel -> item stays
    fireEvent.click(screen.getByTestId("btn-item-delete"));
    expect(screen.getByTestId("confirm-delete-modal")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("btn-cancel-delete"));
    expect(screen.queryByTestId("confirm-delete-modal")).not.toBeInTheDocument();
    expect(screen.getByText("Mgławica Oriona M42")).toBeInTheDocument();

    // Delete confirm -> item removed
    fireEvent.click(screen.getByTestId("btn-item-delete"));
    fireEvent.click(screen.getByTestId("btn-confirm-delete"));

    await waitFor(() => {
      expect(screen.queryByText("Mgławica Oriona M42")).not.toBeInTheDocument();
    });
    expect(mockApi.deleteItem).toHaveBeenCalledWith(100);
    expect(
      screen.getByText(
        "Twoja baza danych jest pusta. Wyszukaj zasoby NASA lub dodaj własny wpis.",
      ),
    ).toBeInTheDocument();
  });

  it("handles empty search results, error alert dismissal, and database filter form submission", async () => {
    const mockApi = {
      streamSearch: vi.fn(async (_q, handlers) => {
        handlers.onMeta?.({ origin: "nasa_api", query: "xyz", total: 0 });
        handlers.onDone?.();
      }),
      listItems: vi.fn().mockResolvedValue([]),
      resolveItemImageUrl: vi.fn(() => null),
    } as unknown as ApiClient;
    ApiClient.setInstance(mockApi);

    const { container } = render(<ScienceNetApp />);

    // Submitting blank search displays dismissible Polish error banner
    fireEvent.click(screen.getByTestId("btn-search-submit"));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Wpisz frazę do wyszukania.",
    );
    fireEvent.click(screen.getByText("Zamknij"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    // Searching with 0 results shows Polish empty results state
    fireEvent.change(screen.getByTestId("search-input"), {
      target: { value: "xyz" },
    });
    fireEvent.click(screen.getByTestId("btn-search-submit"));

    await waitFor(() => {
      expect(
        screen.getByText("Nie znaleziono wyników dla podanej frazy."),
      ).toBeInTheDocument();
    });

    // Database tab filter form prevents default submit and reloads API with query
    fireEvent.click(screen.getByTestId("nav-tab-database"));
    const filterInput = screen.getByPlaceholderText(
      "Filtruj zapisane zasoby po tytule lub opisie...",
    );
    fireEvent.change(filterInput, { target: { value: "hubble" } });

    const dbForm = container.querySelector("form")!;
    const submitEvent = new Event("submit", { bubbles: true, cancelable: true });
    act(() => {
      dbForm.dispatchEvent(submitEvent);
    });
    expect(submitEvent.defaultPrevented).toBe(true);

    await waitFor(() => {
      expect(mockApi.listItems).toHaveBeenCalledWith({
        limit: 100,
        q: "hubble",
      });
    });
  });
});
