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
      activeTab: "search",
      searchQuery: "",
      searchItems: [],
      searchOrigin: null,
      streamTotal: 0,
      streamLoaded: 0,
      isStreaming: false,
      hasSearched: false,
      searchRunId: 0,
      databaseItems: [],
      databaseFilter: "",
      isLoadingDatabase: false,
      errorMessage: null,
      selectedItem: null,
      formModal: null,
      deletingItem: null,
      isMutating: false,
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

  it("streams search items progressively, tracks isStreaming & searchRunId, deduplicates IDs, and stops streaming without done", async () => {
    const item1 = makeItem({ id: 1, title: "Apollo 11" });
    const item2 = makeItem({ id: 2, title: "Apollo 12" });
    const gate = deferred();
    let streamingDuringSearch = false;
    let streamingRightAfterDone = true;

    const store = ScienceNetStore.getInstance();
    const mockApi = {
      streamSearch: vi.fn(async (_q, handlers) => {
        streamingDuringSearch = store.getSnapshot().isStreaming;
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
    expect(streamingRightAfterDone).toBe(false);
    const callsBeforeResolve = listener.mock.calls.length;
    gate.resolve();
    await runPromise;

    // Resolving after onDone already set isStreaming:false must not trigger redundant setState
    expect(listener).toHaveBeenCalledTimes(callsBeforeResolve);

    const state = store.getSnapshot();
    expect(state.activeTab).toBe("search");
    expect(state.searchOrigin).toBe("nasa_api");
    expect(state.streamTotal).toBe(2);
    expect(state.streamLoaded).toBe(2);
    expect(state.searchItems).toEqual([item1, item2]);
    expect(state.isStreaming).toBe(false);
    expect(state.hasSearched).toBe(true);
    expect(state.searchRunId).toBe(1);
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
      streamSearch: vi.fn().mockRejectedValue(new ApiError(502, "NASA unavailable")),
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
        // Third case: first stream rejects with AbortError while newer stream is still active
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
    expect(store.getSnapshot().searchItems.map((i) => i.title)).toEqual(["Jupiter"]);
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

  it("loads database items with loading state & error clearing and avoids loading when switching to search tab", async () => {
    const dbItems = [makeItem({ id: 5, title: "Saved Nebula", source: "manual" })];
    const gate = deferred<ScienceItem[]>();
    const mockApi = {
      listItems: vi
        .fn()
        .mockResolvedValueOnce(dbItems)
        .mockReturnValueOnce(gate.promise),
    } as unknown as ApiClient;
    ApiClient.setInstance(mockApi);

    const store = ScienceNetStore.getInstance();
    await store.runSearch("   ");
    expect(store.getSnapshot().errorMessage).toBe("Wpisz frazę do wyszukania.");

    await store.loadDatabaseItems();
    expect(mockApi.listItems).toHaveBeenNthCalledWith(1, { limit: 100, q: undefined });

    store.setDatabaseFilter("  nebula  ");
    await store.runSearch("   "); // seed error to prove loadDatabaseItems clears it
    const switchPromise = store.switchTab("database");
    expect(store.getSnapshot().isLoadingDatabase).toBe(true);
    expect(store.getSnapshot().errorMessage).toBeNull();
    gate.resolve(dbItems);
    await switchPromise;

    expect(mockApi.listItems).toHaveBeenNthCalledWith(2, { limit: 100, q: "nebula" });
    expect(store.getSnapshot().activeTab).toBe("database");
    expect(store.getSnapshot().databaseItems).toEqual(dbItems);
    expect(store.getSnapshot().isLoadingDatabase).toBe(false);

    await store.switchTab("search");
    expect(store.getSnapshot().activeTab).toBe("search");
    expect(mockApi.listItems).toHaveBeenCalledTimes(2);
  });

  it("sets Polish error message if database load fails with non-Error value", async () => {
    const mockApi = {
      listItems: vi.fn().mockRejectedValue("network down"),
    } as unknown as ApiClient;
    ApiClient.setInstance(mockApi);

    const store = ScienceNetStore.getInstance();
    await store.loadDatabaseItems();
    expect(store.getSnapshot().errorMessage).toBe("Wystąpił nieoczekiwany błąd.");
    expect(store.getSnapshot().isLoadingDatabase).toBe(false);

    store.clearError();
    expect(store.getSnapshot().errorMessage).toBeNull();
  });

  it("manages create, edit, detail, and delete modal workflows with mutating flags and multi-item sync", async () => {
    const initial = makeItem({ id: 10, title: "Initial Title", source: "manual" });
    const created = makeItem({ id: 20, title: "Created Item", source: "manual" });
    const updated = makeItem({ id: 20, title: "Edited Item", source: "manual" });
    const updatedInitial = makeItem({ id: 10, title: "Updated Initial", source: "manual" });

    const createGate = deferred<ScienceItem>();
    const deleteGate = deferred<void>();

    const mockApi = {
      listItems: vi.fn().mockResolvedValue([initial]),
      streamSearch: vi.fn(async (_q, handlers) => {
        handlers.onMeta?.({ origin: "database", query: "created", total: 2 });
        handlers.onItem?.(created);
        handlers.onItem?.(initial);
        handlers.onDone?.();
      }),
      createItem: vi.fn().mockReturnValue(createGate.promise),
      updateItem: vi
        .fn()
        .mockResolvedValueOnce(updated)
        .mockResolvedValueOnce(updatedInitial),
      deleteItem: vi
        .fn()
        .mockReturnValueOnce(deleteGate.promise)
        .mockResolvedValueOnce(undefined),
    } as unknown as ApiClient;
    ApiClient.setInstance(mockApi);

    const store = ScienceNetStore.getInstance();
    await store.loadDatabaseItems();

    // Validation failure blocks submission
    store.openCreateModal();
    expect(store.getSnapshot().formModal).toEqual({ mode: "create" });
    expect(await store.submitItemForm({ title: "   " })).toBe(false);
    expect(store.getSnapshot().errorMessage).toBe("Tytuł jest wymagany.");

    // Valid creation clears prior error, sets isMutating=true during flight, then prepends item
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
    expect(store.getSnapshot().databaseItems).toEqual([created, initial]);
    expect(store.getSnapshot().formModal).toBeNull();
    expect(store.getSnapshot().isMutating).toBe(false);

    // Stream both items and open detail on created item
    await store.runSearch("created");
    store.openDetailModal(created);
    expect(store.getSnapshot().selectedItem).toEqual(created);

    // Edit created item -> syncs matching item only in databaseItems, searchItems, selectedItem
    store.openEditModal(created);
    expect(store.getSnapshot().formModal).toEqual({ mode: "edit", item: created });
    expect(await store.submitItemForm({ title: "Edited Item" })).toBe(true);
    expect(store.getSnapshot().databaseItems).toEqual([updated, initial]);
    expect(store.getSnapshot().searchItems).toEqual([updated, initial]);
    expect(store.getSnapshot().selectedItem).toEqual(updated);

    // Edit different item while selectedItem is `updated` -> selectedItem remains `updated`
    store.openEditModal(initial);
    expect(await store.submitItemForm({ title: "Updated Initial" })).toBe(true);
    expect(store.getSnapshot().selectedItem).toEqual(updated);

    // Delete `updatedInitial` tracks isMutating & clears prior error while keeping selectedItem=`updated`
    store.openDeleteModal(updatedInitial);
    await store.runSearch("   "); // seed error
    const deletePromise = store.confirmDeleteItem();
    expect(store.getSnapshot().isMutating).toBe(true);
    expect(store.getSnapshot().errorMessage).toBeNull();
    deleteGate.resolve();
    expect(await deletePromise).toBe(true);
    expect(store.getSnapshot().isMutating).toBe(false);
    expect(store.getSnapshot().selectedItem).toEqual(updated);
    expect(store.getSnapshot().databaseItems).toEqual([updated]);
    expect(store.getSnapshot().searchItems).toEqual([updated]);

    // Delete `updated` -> clears selectedItem and resets isMutating
    store.openDeleteModal(updated);
    expect(await store.confirmDeleteItem()).toBe(true);
    expect(store.getSnapshot().isMutating).toBe(false);
    expect(store.getSnapshot().databaseItems).toEqual([]);
    expect(store.getSnapshot().searchItems).toEqual([]);
    expect(store.getSnapshot().streamLoaded).toBe(0);
    expect(store.getSnapshot().selectedItem).toBeNull();
    expect(store.getSnapshot().deletingItem).toBeNull();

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
