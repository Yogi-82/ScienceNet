import { afterEach, describe, expect, it, vi } from "vitest";
import type { ScienceItem } from "@/src/models/scienceItem";
import { ApiClient, ApiError } from "@/src/services/apiClient";
import { ScienceNetStore } from "@/src/controllers/scienceNetStore";

function makeItem(overrides: Partial<ScienceItem> = {}): ScienceItem {
  return {
    id: 1,
    search_query_id: 10,
    nasa_id: "PIA00001",
    title: "Mars Surface",
    description: "Red planet",
    title_pl: null,
    description_pl: null,
    image_url: "https://images-assets.nasa.gov/image/PIA00001/PIA00001~thumb.jpg",
    query_tag: "mars",
    date_created: "2024-01-15T00:00:00Z",
    source: "nasa_api",
    created_at: "2024-01-15T10:00:00Z",
    updated_at: "2024-01-15T10:00:00Z",
    ...overrides,
  };
}

function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("ScienceNetStore Singleton controller", () => {
  afterEach(() => {
    ScienceNetStore.resetInstance();
    ApiClient.resetInstance();
  });

  it("exposes exact initial state, maintains Singleton identity, and clears listeners/aborts on resetInstance", () => {
    // Resetting before any instance exists is a safe no-op
    expect(() => ScienceNetStore.resetInstance()).not.toThrow();

    const first = ScienceNetStore.getInstance();
    const second = ScienceNetStore.getInstance();
    expect(first).toBe(second);

    expect(first.getSnapshot()).toEqual({
      searchQuery: "",
      items: [],
      searchOrigin: null,
      streamTotal: 0,
      streamLoaded: 0,
      isStreaming: false,
      isLoadingInitial: false,
      hasSearched: false,
      showingSuggested: false,
      searchRunId: 0,
      errorMessage: null,
      selectedItem: null,
      formModal: null,
      deletingItem: null,
      isMutating: false,
      translatingIds: [],
      translatedViewIds: [],
    });

    const listener = vi.fn();
    first.subscribe(listener);
    ScienceNetStore.resetInstance();

    // Listeners on old instance must be cleared by resetInstance
    first.setSearchQuery("stale");
    expect(listener).not.toHaveBeenCalled();
    expect(ScienceNetStore.getInstance()).not.toBe(first);
  });

  it("notifies subscribers on state updates and supports unsubscribe", () => {
    const store = ScienceNetStore.getInstance();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    store.setSearchQuery("apollo");
    expect(store.getSnapshot().searchQuery).toBe("apollo");
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    store.setSearchQuery("mars");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("rejects empty search queries with Polish validation error", async () => {
    const store = ScienceNetStore.getInstance();
    await store.runSearch("   ");

    const state = store.getSnapshot();
    expect(state.errorMessage).toBe("Wpisz frazę do wyszukania.");
    expect(state.isStreaming).toBe(false);
  });

  it("streams search items progressively, resets translatedViewIds, deduplicates IDs, and stops streaming without done", async () => {
    const item1 = makeItem({
      id: 1,
      title: "Apollo 11",
      title_pl: "Apollo 11 PL",
    });
    const item2 = makeItem({ id: 2, title: "Apollo 12" });
    const gate = deferred();
    let streamingDuringSearch = false;
    let loadingInitialDuringSearch = true;
    let streamingRightAfterDone = true;

    const store = ScienceNetStore.getInstance();
    // Seed a translated view ID to ensure runSearch resets it
    await store.translateOrToggleItem(item1);
    expect(store.getSnapshot().translatedViewIds).toEqual([1]);

    const mockApi = {
      streamSearch: vi.fn(async (_q, handlers) => {
        streamingDuringSearch = store.getSnapshot().isStreaming;
        loadingInitialDuringSearch = store.getSnapshot().isLoadingInitial;
        handlers.onMeta?.({ origin: "nasa_api", query: "apollo", total: 2 });
        handlers.onItem?.(item1);
        handlers.onItem?.(item1);
        handlers.onItem?.(item2);
        handlers.onDone?.();
        streamingRightAfterDone = store.getSnapshot().isStreaming;
        await gate.promise;
      }),
    } as unknown as ApiClient;
    ApiClient.setInstance(mockApi);

    const listener = vi.fn();
    store.subscribe(listener);
    store.setSearchQuery("apollo");
    const runPromise = store.runSearch();
    expect(streamingDuringSearch).toBe(true);
    expect(loadingInitialDuringSearch).toBe(false);
    expect(streamingRightAfterDone).toBe(false);
    const callsBeforeResolve = listener.mock.calls.length;
    gate.resolve();
    await runPromise;

    // Resolving after onDone already set isStreaming:false must not trigger redundant setState
    expect(listener).toHaveBeenCalledTimes(callsBeforeResolve);

    const state = store.getSnapshot();
    expect(state.searchOrigin).toBe("nasa_api");
    expect(state.streamTotal).toBe(2);
    expect(state.streamLoaded).toBe(2);
    expect(state.items).toEqual([item1, item2]);
    expect(state.isStreaming).toBe(false);
    expect(state.hasSearched).toBe(true);
    expect(state.searchRunId).toBe(1);
    expect(state.translatedViewIds).toEqual([]);
    expect(state.errorMessage).toBeNull();

    // Stream completing without explicit onDone still ends streaming and increments searchRunId
    const noDoneApi = {
      streamSearch: vi.fn(async (_q, handlers) => {
        handlers.onMeta?.({ origin: "database", query: "apollo", total: 1 });
        handlers.onItem?.(item1);
      }),
    } as unknown as ApiClient;
    ApiClient.setInstance(noDoneApi);

    await store.runSearch("apollo");
    expect(store.getSnapshot().isStreaming).toBe(false);
    expect(store.getSnapshot().searchOrigin).toBe("database");
    expect(store.getSnapshot().searchRunId).toBe(2);
  });

  it("handles stream errors, blank Error messages, and ignores AbortError safely", async () => {
    const abortErr = new Error("Aborted");
    abortErr.name = "AbortError";
    const abortApi = {
      streamSearch: vi.fn().mockRejectedValue(abortErr),
    } as unknown as ApiClient;
    ApiClient.setInstance(abortApi);

    const store = ScienceNetStore.getInstance();
    await store.runSearch("moon");
    expect(store.getSnapshot().errorMessage).toBeNull();
    expect(store.getSnapshot().isStreaming).toBe(false);

    const failingApi = {
      streamSearch: vi
        .fn()
        .mockRejectedValue(new ApiError(502, "NASA unavailable")),
    } as unknown as ApiClient;
    ApiClient.setInstance(failingApi);

    await store.runSearch("moon");
    expect(store.getSnapshot().errorMessage).toBe("NASA unavailable");
    expect(store.getSnapshot().isStreaming).toBe(false);

    const blankErrApi = {
      streamSearch: vi.fn().mockRejectedValue(new Error("   ")),
    } as unknown as ApiClient;
    ApiClient.setInstance(blankErrApi);

    await store.runSearch("moon");
    expect(store.getSnapshot().errorMessage).toBe("Wystąpił nieoczekiwany błąd.");
  });

  it("aborts in-flight stream and ignores late callbacks, late resolution, and late AbortError from superseded search", async () => {
    const firstGate = deferred();
    const secondGate = deferred();
    const captured: { handlers?: Parameters<ApiClient["streamSearch"]>[1] } = {};
    const signals: AbortSignal[] = [];

    const mockApi = {
      streamSearch: vi.fn(async (query, handlers, opts) => {
        if (opts?.signal) {
          signals.push(opts.signal);
        }
        if (query === "mars") {
          captured.handlers = handlers;
          await firstGate.promise;
          return;
        }
        if (query === "jupiter") {
          handlers.onMeta?.({ origin: "database", query: "jupiter", total: 1 });
          handlers.onItem?.(makeItem({ id: 7, title: "Jupiter" }));
          await secondGate.promise;
          handlers.onDone?.();
          return;
        }
        await firstGate.promise;
      }),
    } as unknown as ApiClient;
    ApiClient.setInstance(mockApi);

    const store = ScienceNetStore.getInstance();
    const firstPromise = store.runSearch("mars");
    const secondPromise = store.runSearch("jupiter");

    expect(signals[0]?.aborted).toBe(true);
    expect(signals[1]?.aborted).toBe(false);
    expect(store.getSnapshot().isStreaming).toBe(true);

    // Late callbacks on aborted first search must NOT corrupt active second search
    captured.handlers?.onMeta?.({ origin: "nasa_api", query: "mars", total: 99 });
    captured.handlers?.onItem?.(makeItem({ id: 999, title: "Stale Mars" }));
    captured.handlers?.onDone?.();
    expect(store.getSnapshot().searchOrigin).toBe("database");
    expect(store.getSnapshot().streamTotal).toBe(1);
    expect(store.getSnapshot().items.map((i) => i.title)).toEqual(["Jupiter"]);
    expect(store.getSnapshot().isStreaming).toBe(true);

    // Resolving the aborted first search while second search is still active must keep isStreaming=true
    firstGate.resolve();
    await firstPromise;
    expect(store.getSnapshot().isStreaming).toBe(true);

    secondGate.resolve();
    await secondPromise;
    expect(store.getSnapshot().isStreaming).toBe(false);

    // Now test aborted first search rejecting with AbortError while second search is still streaming
    const rejectFirstGate = deferred();
    const keepSecondGate = deferred();
    const abortRaceApi = {
      streamSearch: vi.fn(async (query) => {
        if (query === "first") {
          await rejectFirstGate.promise;
          const err = new Error("aborted");
          err.name = "AbortError";
          throw err;
        }
        await keepSecondGate.promise;
      }),
    } as unknown as ApiClient;
    ApiClient.setInstance(abortRaceApi);

    const p1 = store.runSearch("first");
    const p2 = store.runSearch("second");
    rejectFirstGate.resolve();
    await p1;
    expect(store.getSnapshot().isStreaming).toBe(true);
    keepSecondGate.resolve();
    await p2;
    expect(store.getSnapshot().isStreaming).toBe(false);
  });

  it("loads initial items from database, clears prior error, and avoids overwriting active search results", async () => {
    const dbItems = [makeItem({ id: 5, title: "Saved Nebula", source: "manual" })];
    const searchItem = makeItem({ id: 9, title: "Searched Comet" });
    const gate = deferred<ScienceItem[]>();
    const raceGate = deferred<ScienceItem[]>();

    const mockApi = {
      listItems: vi
        .fn()
        .mockReturnValueOnce(gate.promise)
        .mockReturnValueOnce(raceGate.promise),
      streamSearch: vi.fn(async (_q, handlers) => {
        handlers.onMeta?.({ origin: "nasa_api", query: "comet", total: 1 });
        handlers.onItem?.(searchItem);
        handlers.onDone?.();
      }),
    } as unknown as ApiClient;
    ApiClient.setInstance(mockApi);

    const store = ScienceNetStore.getInstance();
    await store.runSearch("   ");
    expect(store.getSnapshot().errorMessage).toBe("Wpisz frazę do wyszukania.");

    const loadPromise = store.loadInitialItems();
    expect(store.getSnapshot().isLoadingInitial).toBe(true);
    expect(store.getSnapshot().errorMessage).toBeNull();
    gate.resolve(dbItems);
    await loadPromise;

    expect(mockApi.listItems).toHaveBeenNthCalledWith(1);
    expect(store.getSnapshot().items).toEqual(dbItems);
    expect(store.getSnapshot().isLoadingInitial).toBe(false);

    // If a search runs while loadInitialItems is in flight, late resolution must not overwrite search results
    const raceLoadPromise = store.loadInitialItems();
    expect(store.getSnapshot().isLoadingInitial).toBe(true);
    await store.runSearch("comet");
    expect(store.getSnapshot().isLoadingInitial).toBe(false);
    expect(store.getSnapshot().items).toEqual([searchItem]);

    raceGate.resolve(dbItems);
    await raceLoadPromise;
    expect(store.getSnapshot().items).toEqual([searchItem]);
    expect(store.getSnapshot().isLoadingInitial).toBe(false);
  });

  it("sets Polish error message if initial database load fails with non-Error value", async () => {
    const mockApi = {
      listItems: vi.fn().mockRejectedValue("network down"),
    } as unknown as ApiClient;
    ApiClient.setInstance(mockApi);

    const store = ScienceNetStore.getInstance();
    await store.loadInitialItems();
    expect(store.getSnapshot().errorMessage).toBe("Wystąpił nieoczekiwany błąd.");
    expect(store.getSnapshot().isLoadingInitial).toBe(false);

    store.clearError();
    expect(store.getSnapshot().errorMessage).toBeNull();
  });

  it("switches to suggested view, aborts any active stream, clears error, and resets showingSuggested on search or create", async () => {
    const streamGate = deferred();
    let capturedSignal: AbortSignal | undefined;
    const created = makeItem({ id: 77, title: "Nowa Zorza", source: "manual" });

    const mockApi = {
      streamSearch: vi.fn(async (_q, _handlers, opts) => {
        capturedSignal = opts?.signal;
        await streamGate.promise;
      }),
      createItem: vi.fn().mockResolvedValue(created),
    } as unknown as ApiClient;
    ApiClient.setInstance(mockApi);

    const store = ScienceNetStore.getInstance();
    // Show suggested when no stream is active clears prior error
    await store.runSearch("   ");
    expect(store.getSnapshot().errorMessage).toBe("Wpisz frazę do wyszukania.");
    store.showSuggestedView();
    expect(store.getSnapshot().showingSuggested).toBe(true);
    expect(store.getSnapshot().errorMessage).toBeNull();
    expect(store.getSnapshot().isStreaming).toBe(false);

    // Starting a search resets showingSuggested to false
    const searchPromise = store.runSearch("mars");
    expect(store.getSnapshot().showingSuggested).toBe(false);
    expect(store.getSnapshot().isStreaming).toBe(true);

    // Switching back to suggested aborts active stream and sets isStreaming to false
    store.showSuggestedView();
    expect(capturedSignal?.aborted).toBe(true);
    expect(store.getSnapshot().showingSuggested).toBe(true);
    expect(store.getSnapshot().isStreaming).toBe(false);

    streamGate.resolve();
    await searchPromise;

    // Creating a new item resets showingSuggested to false so the item is immediately visible
    store.openCreateModal();
    expect(await store.submitItemForm({ title: "Nowa Zorza" })).toBe(true);
    expect(store.getSnapshot().showingSuggested).toBe(false);
    expect(store.getSnapshot().items[0]).toEqual(created);
  });

  it("manages create, edit, detail, and delete workflows in unified items list and cleans up translation IDs", async () => {
    const initial = makeItem({
      id: 10,
      title: "Initial Title",
      title_pl: "Początkowy tytuł",
      source: "manual",
    });
    const created = makeItem({
      id: 20,
      title: "Created Item",
      title_pl: "Utworzony wpis",
      source: "manual",
    });
    const updated = makeItem({
      id: 20,
      title: "Edited Item",
      title_pl: null,
      source: "manual",
    });
    const updatedInitial = makeItem({
      id: 10,
      title: "Updated Initial",
      title_pl: null,
      source: "manual",
    });

    const createGate = deferred<ScienceItem>();
    const deleteGate = deferred<void>();
    const translateGate10 = deferred<ScienceItem>();
    const translateGate20 = deferred<ScienceItem>();

    const mockApi = {
      listItems: vi.fn().mockResolvedValue([initial]),
      createItem: vi.fn().mockReturnValue(createGate.promise),
      updateItem: vi
        .fn()
        .mockResolvedValueOnce(updated)
        .mockResolvedValueOnce(updatedInitial),
      deleteItem: vi
        .fn()
        .mockReturnValueOnce(deleteGate.promise)
        .mockResolvedValueOnce(undefined),
      translateItem: vi.fn((id: number) =>
        id === 10 ? translateGate10.promise : translateGate20.promise,
      ),
    } as unknown as ApiClient;
    ApiClient.setInstance(mockApi);

    const store = ScienceNetStore.getInstance();
    await store.loadInitialItems();

    // Validation failure blocks submission
    store.openCreateModal();
    expect(store.getSnapshot().formModal).toEqual({ mode: "create" });
    expect(await store.submitItemForm({ title: "   " })).toBe(false);
    expect(store.getSnapshot().errorMessage).toBe("Tytuł jest wymagany.");

    // Valid creation clears prior error, sets isMutating=true during flight, then prepends to unified items
    const createPromise = store.submitItemForm({
      title: "  Created Item ",
      description: " Desc ",
    });
    expect(store.getSnapshot().isMutating).toBe(true);
    expect(store.getSnapshot().errorMessage).toBeNull();
    createGate.resolve(created);
    expect(await createPromise).toBe(true);

    expect(mockApi.createItem).toHaveBeenCalledWith({
      title: "Created Item",
      description: "Desc",
      image_url: null,
      query_tag: null,
      date_created: null,
    });
    expect(store.getSnapshot().items).toEqual([created, initial]);
    expect(store.getSnapshot().formModal).toBeNull();
    expect(store.getSnapshot().isMutating).toBe(false);

    // Mark both items translated in view and open detail on created item
    await store.translateOrToggleItem(created);
    await store.translateOrToggleItem(initial);
    expect(store.getSnapshot().translatedViewIds).toEqual([20, 10]);

    // Also start in-flight translations for uncached copies of id=20 and id=10 so translatingIds has [20, 10]
    await store.translateOrToggleItem(created); // toggle 20 off
    await store.translateOrToggleItem(initial); // toggle 10 off
    const inflight20 = store.translateOrToggleItem({ ...created, title_pl: null });
    const inflight10 = store.translateOrToggleItem({ ...initial, title_pl: null });
    expect(store.getSnapshot().translatingIds).toEqual([20, 10]);

    // Edit created item (id=20) -> cleans ONLY id=20 from translatingIds and translatedViewIds
    store.openDetailModal(created);
    expect(store.getSnapshot().selectedItem).toEqual(created);
    store.openEditModal(created);
    expect(store.getSnapshot().formModal).toEqual({ mode: "edit", item: created });
    expect(await store.submitItemForm({ title: "Edited Item" })).toBe(true);
    expect(store.getSnapshot().items).toEqual([updated, initial]);
    expect(store.getSnapshot().selectedItem).toEqual(updated);
    expect(store.getSnapshot().translatingIds).toEqual([10]);

    // Finish inflight translations: stale response for edited id=20 is ignored; id=10 succeeds
    translateGate20.resolve(created);
    translateGate10.resolve(initial);
    await inflight20;
    await inflight10;

    // Re-add cached id=20 view so translatedViewIds contains [10, 20], then edit id=10 -> removes ONLY 10 while keeping 20 and selectedItem=updated
    await store.translateOrToggleItem({ ...updated, title_pl: "Edytowany PL" });
    expect(store.getSnapshot().translatedViewIds).toEqual([10, 20]);
    store.openEditModal(initial);
    expect(await store.submitItemForm({ title: "Updated Initial" })).toBe(true);
    expect(store.getSnapshot().selectedItem).toEqual(updated);
    expect(store.getSnapshot().translatedViewIds).toEqual([20]);

    // Seed translatingIds with [10, 20] again via uncached items to verify delete cleans ONLY deleted id
    const delGate10 = deferred<ScienceItem>();
    const delGate20 = deferred<ScienceItem>();
    mockApi.translateItem = vi.fn((id: number) =>
      id === 10 ? delGate10.promise : delGate20.promise,
    );
    await store.translateOrToggleItem(updated); // toggle 20 off
    const t10 = store.translateOrToggleItem({ ...updatedInitial, title_pl: null });
    const t20 = store.translateOrToggleItem({ ...updated, title_pl: null });
    expect(store.getSnapshot().translatingIds).toEqual([10, 20]);

    // Delete updatedInitial (id=10) while keeping selectedItem=updated (id=20) and translatingIds=[20]
    store.openDeleteModal(updatedInitial);
    await store.runSearch("   "); // seed error
    const deletePromise = store.confirmDeleteItem();
    expect(store.getSnapshot().isMutating).toBe(true);
    expect(store.getSnapshot().errorMessage).toBeNull();
    deleteGate.resolve();
    expect(await deletePromise).toBe(true);
    expect(store.getSnapshot().isMutating).toBe(false);
    expect(store.getSnapshot().selectedItem).toEqual(updated);
    expect(store.getSnapshot().items).toEqual([updated]);
    expect(store.getSnapshot().translatingIds).toEqual([20]);

    // Stale translation for deleted id=10 is ignored; id=20 succeeds
    delGate10.resolve(updatedInitial);
    delGate20.resolve({ ...updated, title_pl: "Edytowany PL" });
    await t10;
    await t20;
    await store.translateOrToggleItem({ ...initial, title_pl: "Inny PL" });
    expect(store.getSnapshot().translatedViewIds).toEqual([20, 10]);

    // Delete updated (id=20) -> cleans ONLY id=20 from translatedViewIds, clears selectedItem and items
    store.openDeleteModal(updated);
    expect(await store.confirmDeleteItem()).toBe(true);
    expect(store.getSnapshot().isMutating).toBe(false);
    expect(store.getSnapshot().items).toEqual([]);
    expect(store.getSnapshot().streamLoaded).toBe(0);
    expect(store.getSnapshot().selectedItem).toBeNull();
    expect(store.getSnapshot().deletingItem).toBeNull();
    expect(store.getSnapshot().translatedViewIds).toEqual([10]);

    // Confirm delete when nothing selected returns false with no error
    expect(await store.confirmDeleteItem()).toBe(false);
    expect(store.getSnapshot().errorMessage).toBeNull();

    // Close helpers
    store.openDetailModal(initial);
    store.closeDetailModal();
    expect(store.getSnapshot().selectedItem).toBeNull();

    store.openCreateModal();
    store.closeFormModal();
    expect(store.getSnapshot().formModal).toBeNull();

    store.openDeleteModal(initial);
    store.closeDeleteModal();
    expect(store.getSnapshot().deletingItem).toBeNull();
  });

  it("translates items via API, prevents duplicate in-flight requests, toggles cached translations, and handles errors", async () => {
    const itemA = makeItem({ id: 1, title: "Mars", title_pl: null });
    const itemB = makeItem({ id: 2, title: "Venus", title_pl: null });
    const translatedA = makeItem({
      id: 1,
      title: "Mars",
      title_pl: "Mars PL",
      description_pl: "Opis Marsa PL",
    });
    const translatedB = makeItem({
      id: 2,
      title: "Venus",
      title_pl: "Wenus PL",
      description_pl: "Opis Wenus PL",
    });

    const gateA = deferred<ScienceItem>();
    const gateB = deferred<ScienceItem>();
    const mockApi = {
      listItems: vi.fn().mockResolvedValue([itemA, itemB]),
      translateItem: vi
        .fn()
        .mockReturnValueOnce(gateA.promise)
        .mockReturnValueOnce(gateB.promise)
        .mockRejectedValueOnce(new ApiError(502, "Błąd tłumaczenia")),
    } as unknown as ApiClient;
    ApiClient.setInstance(mockApi);

    const store = ScienceNetStore.getInstance();
    await store.loadInitialItems();
    store.openDetailModal(itemA);
    await store.runSearch("   "); // seed error to confirm translate clears it

    // Start translating itemA and itemB concurrently
    const promiseA = store.translateOrToggleItem(itemA);
    // Duplicate call while itemA is already translating is ignored
    await store.translateOrToggleItem(itemA);
    const promiseB = store.translateOrToggleItem(itemB);

    expect(mockApi.translateItem).toHaveBeenCalledTimes(2);
    expect(store.getSnapshot().translatingIds).toEqual([1, 2]);
    expect(store.getSnapshot().errorMessage).toBeNull();

    // Resolve itemA -> updates itemA in items & selectedItem, removes ONLY 1 from translatingIds
    gateA.resolve(translatedA);
    await promiseA;
    expect(store.getSnapshot().items).toEqual([translatedA, itemB]);
    expect(store.getSnapshot().selectedItem).toEqual(translatedA);
    expect(store.getSnapshot().translatingIds).toEqual([2]);
    expect(store.getSnapshot().translatedViewIds).toEqual([1]);

    // Resolve itemB while selectedItem is itemA -> selectedItem stays translatedA
    gateB.resolve(translatedB);
    await promiseB;
    expect(store.getSnapshot().items).toEqual([translatedA, translatedB]);
    expect(store.getSnapshot().selectedItem).toEqual(translatedA);
    expect(store.getSnapshot().translatingIds).toEqual([]);
    expect(store.getSnapshot().translatedViewIds).toEqual([1, 2]);

    // Toggle itemA OFF -> removes ONLY 1 from translatedViewIds
    await store.translateOrToggleItem(translatedA);
    expect(store.getSnapshot().translatedViewIds).toEqual([2]);
    expect(mockApi.translateItem).toHaveBeenCalledTimes(2);

    // Toggle itemA ON again -> uses cached title_pl with zero API calls
    await store.translateOrToggleItem(translatedA);
    expect(store.getSnapshot().translatedViewIds).toEqual([2, 1]);
    expect(mockApi.translateItem).toHaveBeenCalledTimes(2);

    // Error while translating removes failed ID from translatingIds while preserving others and sets errorMessage
    const itemC = makeItem({ id: 3, title: "Saturn", title_pl: null });
    const itemD = makeItem({ id: 4, title: "Uranus", title_pl: null });
    const gateD = deferred<ScienceItem>();
    mockApi.translateItem = vi
      .fn()
      .mockReturnValueOnce(gateD.promise)
      .mockRejectedValueOnce(new ApiError(502, "Błąd tłumaczenia"));

    // Close detail modal so selectedItem is null while itemD resolves (kills optional chaining mutant)
    store.closeDetailModal();
    const promiseD = store.translateOrToggleItem(itemD);
    await store.translateOrToggleItem(itemC);
    expect(store.getSnapshot().translatingIds).toEqual([4]);
    expect(store.getSnapshot().errorMessage).toBe("Błąd tłumaczenia");

    gateD.resolve({ ...itemD, title_pl: "Uran PL" });
    await promiseD;
    expect(store.getSnapshot().translatingIds).toEqual([]);
    expect(store.getSnapshot().selectedItem).toBeNull();
    expect(store.getSnapshot().translatedViewIds).toEqual([2, 1, 4]);
    expect(store.getSnapshot().errorMessage).toBe("Błąd tłumaczenia");
  });

  it("handles API failure and closed-modal guards without false errors", async () => {
    const item = makeItem({ id: 55 });
    const mockApi = {
      createItem: vi.fn().mockRejectedValue(new ApiError(500, "Create failed")),
      deleteItem: vi.fn().mockRejectedValue(new ApiError(500, "Delete failed")),
    } as unknown as ApiClient;
    ApiClient.setInstance(mockApi);

    const store = ScienceNetStore.getInstance();

    // Submitting when modal is closed returns false cleanly with no error or API calls
    expect(await store.submitItemForm({ title: "No mode" })).toBe(false);
    expect(store.getSnapshot().errorMessage).toBeNull();
    expect(mockApi.createItem).not.toHaveBeenCalled();

    store.openCreateModal();
    expect(await store.submitItemForm({ title: "Fail" })).toBe(false);
    expect(store.getSnapshot().errorMessage).toBe("Create failed");
    expect(store.getSnapshot().isMutating).toBe(false);

    store.openDeleteModal(item);
    expect(await store.confirmDeleteItem()).toBe(false);
    expect(store.getSnapshot().errorMessage).toBe("Delete failed");
    expect(store.getSnapshot().isMutating).toBe(false);
  });
});
