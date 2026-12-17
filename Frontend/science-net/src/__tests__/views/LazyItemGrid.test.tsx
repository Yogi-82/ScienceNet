import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ScienceItem } from "@/src/models/scienceItem";
import { LazyItemGrid } from "@/src/views/LazyItemGrid";

function makeItems(count: number): ScienceItem[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: idx + 1,
    search_query_id: 1,
    nasa_id: `NASA-${idx + 1}`,
    title: `Zasób naukowy ${idx + 1}`,
    description: `Opis elementu ${idx + 1}`,
    title_pl: `Polski tytuł ${idx + 1}`,
    description_pl: `Polski opis ${idx + 1}`,
    image_url: `https://example.com/img-${idx + 1}.jpg`,
    query_tag: "space",
    date_created: "2024-01-01T00:00:00Z",
    source: "nasa_api",
    created_at: "2024-01-01T00:00:00Z",
    updated_at: "2024-01-01T00:00:00Z",
  }));
}

describe("LazyItemGrid", () => {
  const originalObserver = globalThis.IntersectionObserver;

  afterEach(() => {
    globalThis.IntersectionObserver = originalObserver;
  });

  it("renders initial batch of 6, passes translation flags per item, loads batches on intersection, and disconnects", () => {
    let observerCallback: IntersectionObserverCallback | null = null;
    let capturedOptions: IntersectionObserverInit | undefined;
    const observeMock = vi.fn();
    const disconnectMock = vi.fn();

    class MockIntersectionObserver implements IntersectionObserver {
      readonly root = null;
      readonly rootMargin = "160px";
      readonly thresholds = [0];
      constructor(cb: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        observerCallback = cb;
        capturedOptions = options;
      }
      observe = observeMock;
      unobserve = vi.fn();
      disconnect = disconnectMock;
      takeRecords = vi.fn(() => []);
    }

    globalThis.IntersectionObserver =
      MockIntersectionObserver as unknown as typeof IntersectionObserver;

    const { rerender, unmount } = render(
      <LazyItemGrid
        items={makeItems(4)}
        translatingIds={[2]}
        translatedViewIds={[1]}
        onViewDetails={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onTranslate={vi.fn()}
      />,
    );

    // No sentinel and no observer attached when items <= batchSize
    expect(screen.getAllByTestId("item-card")).toHaveLength(4);
    expect(screen.queryByTestId("lazy-load-sentinel")).not.toBeInTheDocument();
    expect(observeMock).not.toHaveBeenCalled();

    // Per-item translation state forwarded accurately
    const translateButtons = screen.getAllByTestId("btn-item-translate");
    expect(translateButtons[0]).toHaveTextContent("Pokaż oryginał");
    expect(translateButtons[1]).toHaveTextContent("Tłumaczenie...");
    expect(translateButtons[1]).toBeDisabled();
    expect(translateButtons[2]).toHaveTextContent("Przetłumacz na PL");

    // Growing items above batchSize dynamically attaches IntersectionObserver
    rerender(
      <LazyItemGrid
        items={makeItems(14)}
        translatingIds={[]}
        translatedViewIds={[]}
        onViewDetails={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onTranslate={vi.fn()}
      />,
    );

    expect(screen.getAllByTestId("item-card")).toHaveLength(6);
    expect(screen.getByTestId("lazy-load-sentinel")).toBeInTheDocument();
    expect(observeMock).toHaveBeenCalledTimes(1);
    expect(capturedOptions).toEqual({ rootMargin: "160px" });

    // Non-intersecting entry does not increase visible items
    act(() => {
      observerCallback?.(
        [{ isIntersecting: false } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    });
    expect(screen.getAllByTestId("item-card")).toHaveLength(6);

    // Mixed entries (one false, one true) still reveal next batch (kills .some -> .every)
    act(() => {
      observerCallback?.(
        [
          { isIntersecting: false } as IntersectionObserverEntry,
          { isIntersecting: true } as IntersectionObserverEntry,
        ],
        {} as IntersectionObserver,
      );
    });
    expect(screen.getAllByTestId("item-card")).toHaveLength(12);
    expect(screen.getByTestId("lazy-load-sentinel")).toBeInTheDocument();

    // Final intersection reveals remaining items, removes sentinel, and disconnects observer
    act(() => {
      observerCallback?.(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    });
    expect(screen.getAllByTestId("item-card")).toHaveLength(14);
    expect(screen.queryByTestId("lazy-load-sentinel")).not.toBeInTheDocument();
    expect(disconnectMock).toHaveBeenCalled();

    unmount();
  });

  it("handles environments where IntersectionObserver is undefined and supports clicking load-more button", () => {
    // @ts-expect-error testing missing browser API fallback
    globalThis.IntersectionObserver = undefined;

    render(
      <LazyItemGrid
        items={makeItems(14)}
        translatingIds={[]}
        translatedViewIds={[]}
        onViewDetails={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onTranslate={vi.fn()}
      />,
    );

    expect(screen.getAllByTestId("item-card")).toHaveLength(6);
    fireEvent.click(
      screen.getByRole("button", {
        name: "Załaduj więcej artykułów (6 / 14)",
      }),
    );
    expect(screen.getAllByTestId("item-card")).toHaveLength(12);
    fireEvent.click(
      screen.getByRole("button", {
        name: "Załaduj więcej artykułów (12 / 14)",
      }),
    );
    expect(screen.getAllByTestId("item-card")).toHaveLength(14);
    expect(screen.queryByTestId("lazy-load-sentinel")).not.toBeInTheDocument();
  });
});
