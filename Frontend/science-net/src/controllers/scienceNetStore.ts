import {
  normalizeItemPayload,
  validateItemPayload,
  type ScienceItem,
  type ScienceItemCreatePayload,
  type StreamOrigin,
} from "@/src/models/scienceItem";
import { ApiClient } from "@/src/services/apiClient";

export type FormModalState =
  | { mode: "create" }
  | { mode: "edit"; item: ScienceItem }
  | null;

export interface ScienceNetState {
  searchQuery: string;
  items: ScienceItem[];
  searchOrigin: StreamOrigin | null;
  streamTotal: number;
  streamLoaded: number;
  isStreaming: boolean;
  isLoadingInitial: boolean;
  hasSearched: boolean;
  showingSuggested: boolean;
  searchRunId: number;
  errorMessage: string | null;
  selectedItem: ScienceItem | null;
  formModal: FormModalState;
  deletingItem: ScienceItem | null;
  isMutating: boolean;
  translatingIds: number[];
  translatedViewIds: number[];
}

function createInitialState(): ScienceNetState {
  return {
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
  };
}

function extractErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return "Wystąpił nieoczekiwany błąd.";
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export class ScienceNetStore {
  private static instance: ScienceNetStore | null = null;
  private state: ScienceNetState = createInitialState();
  private listeners = new Set<() => void>();
  private activeAbortController: AbortController | null = null;

  private constructor() {}

  public static getInstance(): ScienceNetStore {
    if (ScienceNetStore.instance === null) {
      ScienceNetStore.instance = new ScienceNetStore();
    }
    return ScienceNetStore.instance;
  }

  public static resetInstance(): void {
    if (ScienceNetStore.instance !== null) {
      ScienceNetStore.instance.activeAbortController?.abort();
      ScienceNetStore.instance.listeners.clear();
    }
    ScienceNetStore.instance = null;
  }

  public subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  public getSnapshot = (): ScienceNetState => {
    return this.state;
  };

  private setState(partial: Partial<ScienceNetState>): void {
    this.state = { ...this.state, ...partial };
    for (const listener of this.listeners) {
      listener();
    }
  }

  public setSearchQuery(query: string): void {
    this.setState({ searchQuery: query });
  }

  public clearError(): void {
    this.setState({ errorMessage: null });
  }

  public showSuggestedView(): void {
    this.activeAbortController?.abort();
    this.setState({
      showingSuggested: true,
      isStreaming: false,
      errorMessage: null,
    });
  }

  public async loadInitialItems(): Promise<void> {
    this.setState({ isLoadingInitial: true, errorMessage: null });

    try {
      const items = await ApiClient.getInstance().listItems();
      if (this.state.hasSearched) {
        return;
      }
      this.setState({
        items,
        isLoadingInitial: false,
      });
    } catch (error) {
      this.setState({
        isLoadingInitial: false,
        errorMessage: extractErrorMessage(error),
      });
    }
  }

  public async runSearch(explicitQuery?: string): Promise<void> {
    const rawQuery = explicitQuery ?? this.state.searchQuery;
    const trimmed = rawQuery.trim();
    if (trimmed.length === 0) {
      this.setState({ errorMessage: "Wpisz frazę do wyszukania." });
      return;
    }

    this.activeAbortController?.abort();
    const controller = new AbortController();
    this.activeAbortController = controller;

    this.setState({
      searchQuery: rawQuery,
      items: [],
      searchOrigin: null,
      streamTotal: 0,
      streamLoaded: 0,
      isStreaming: true,
      isLoadingInitial: false,
      hasSearched: true,
      showingSuggested: false,
      searchRunId: this.state.searchRunId + 1,
      translatedViewIds: [],
      errorMessage: null,
    });

    try {
      await ApiClient.getInstance().streamSearch(
        trimmed,
        {
          onMeta: (meta) => {
            if (controller.signal.aborted) {
              return;
            }
            this.setState({
              searchOrigin: meta.origin,
              streamTotal: meta.total,
            });
          },
          onItem: (item) => {
            if (controller.signal.aborted) {
              return;
            }
            const alreadyExists = this.state.items.some(
              (existing) => existing.id === item.id,
            );
            if (alreadyExists) {
              return;
            }
            const nextItems = [...this.state.items, item];
            this.setState({
              items: nextItems,
              streamLoaded: nextItems.length,
            });
          },
          onDone: () => {
            if (controller.signal.aborted) {
              return;
            }
            this.setState({ isStreaming: false });
          },
        },
        { limit: 20, signal: controller.signal },
      );

      if (!controller.signal.aborted && this.state.isStreaming) {
        this.setState({ isStreaming: false });
      }
    } catch (error) {
      if (isAbortError(error)) {
        if (this.activeAbortController === controller) {
          this.setState({ isStreaming: false });
        }
        return;
      }
      this.setState({
        isStreaming: false,
        errorMessage: extractErrorMessage(error),
      });
    }
  }

  public openCreateModal(): void {
    this.setState({
      formModal: { mode: "create" },
      errorMessage: null,
    });
  }

  public openEditModal(item: ScienceItem): void {
    this.setState({
      formModal: { mode: "edit", item },
      errorMessage: null,
    });
  }

  public closeFormModal(): void {
    this.setState({
      formModal: null,
    });
  }

  public openDetailModal(item: ScienceItem): void {
    this.setState({ selectedItem: item });
  }

  public closeDetailModal(): void {
    this.setState({ selectedItem: null });
  }

  public openDeleteModal(item: ScienceItem): void {
    this.setState({ deletingItem: item, errorMessage: null });
  }

  public closeDeleteModal(): void {
    this.setState({ deletingItem: null });
  }

  public async submitItemForm(
    payload: ScienceItemCreatePayload,
  ): Promise<boolean> {
    const modal = this.state.formModal;
    if (modal === null) {
      return false;
    }

    const validation = validateItemPayload(payload);
    if (!validation.valid) {
      this.setState({ errorMessage: validation.error });
      return false;
    }

    const normalized = normalizeItemPayload(payload);
    this.setState({ isMutating: true, errorMessage: null });

    try {
      if (modal.mode === "create") {
        const created = await ApiClient.getInstance().createItem(normalized);
        this.setState({
          items: [created, ...this.state.items],
          showingSuggested: false,
          formModal: null,
          isMutating: false,
        });
        return true;
      }

      const updated = await ApiClient.getInstance().updateItem(
        modal.item.id,
        normalized,
      );
      this.setState({
        items: this.state.items.map((item) =>
          item.id === updated.id ? updated : item,
        ),
        selectedItem:
          this.state.selectedItem?.id === updated.id
            ? updated
            : this.state.selectedItem,
        translatedViewIds: this.state.translatedViewIds.filter(
          (id) => id !== updated.id,
        ),
        translatingIds: this.state.translatingIds.filter(
          (id) => id !== updated.id,
        ),
        formModal: null,
        isMutating: false,
      });
      return true;
    } catch (error) {
      this.setState({
        isMutating: false,
        errorMessage: extractErrorMessage(error),
      });
      return false;
    }
  }

  public async confirmDeleteItem(): Promise<boolean> {
    const target = this.state.deletingItem;
    if (target === null) {
      return false;
    }

    this.setState({ isMutating: true, errorMessage: null });

    try {
      await ApiClient.getInstance().deleteItem(target.id);
      const nextItems = this.state.items.filter(
        (item) => item.id !== target.id,
      );
      this.setState({
        items: nextItems,
        streamLoaded: nextItems.length,
        selectedItem:
          this.state.selectedItem?.id === target.id
            ? null
            : this.state.selectedItem,
        translatedViewIds: this.state.translatedViewIds.filter(
          (id) => id !== target.id,
        ),
        translatingIds: this.state.translatingIds.filter(
          (id) => id !== target.id,
        ),
        deletingItem: null,
        isMutating: false,
      });
      return true;
    } catch (error) {
      this.setState({
        isMutating: false,
        errorMessage: extractErrorMessage(error),
      });
      return false;
    }
  }

  public async translateOrToggleItem(item: ScienceItem): Promise<void> {
    if (this.state.translatingIds.includes(item.id)) {
      return;
    }

    if (this.state.translatedViewIds.includes(item.id)) {
      this.setState({
        translatedViewIds: this.state.translatedViewIds.filter(
          (id) => id !== item.id,
        ),
      });
      return;
    }

    if (item.title_pl !== null) {
      this.setState({
        translatedViewIds: [...this.state.translatedViewIds, item.id],
      });
      return;
    }

    this.setState({
      translatingIds: [...this.state.translatingIds, item.id],
      errorMessage: null,
    });

    try {
      const translated = await ApiClient.getInstance().translateItem(item.id);
      if (!this.state.translatingIds.includes(item.id)) {
        return;
      }
      this.setState({
        items: this.state.items.map((existing) =>
          existing.id === translated.id ? translated : existing,
        ),
        selectedItem:
          this.state.selectedItem?.id === translated.id
            ? translated
            : this.state.selectedItem,
        translatingIds: this.state.translatingIds.filter(
          (id) => id !== item.id,
        ),
        translatedViewIds: [...this.state.translatedViewIds, translated.id],
      });
    } catch (error) {
      this.setState({
        translatingIds: this.state.translatingIds.filter(
          (id) => id !== item.id,
        ),
        errorMessage: extractErrorMessage(error),
      });
    }
  }
}
