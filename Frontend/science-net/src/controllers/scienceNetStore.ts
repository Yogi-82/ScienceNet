import {
  normalizeItemPayload,
  validateItemPayload,
  type ActiveTab,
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
  activeTab: ActiveTab;
  searchQuery: string;
  searchItems: ScienceItem[];
  searchOrigin: StreamOrigin | null;
  streamTotal: number;
  streamLoaded: number;
  isStreaming: boolean;
  hasSearched: boolean;
  searchRunId: number;
  databaseItems: ScienceItem[];
  databaseFilter: string;
  isLoadingDatabase: boolean;
  errorMessage: string | null;
  selectedItem: ScienceItem | null;
  formModal: FormModalState;
  deletingItem: ScienceItem | null;
  isMutating: boolean;
}

function createInitialState(): ScienceNetState {
  return {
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

  public setDatabaseFilter(filter: string): void {
    this.setState({ databaseFilter: filter });
  }

  public clearError(): void {
    this.setState({ errorMessage: null });
  }

  public async switchTab(tab: ActiveTab): Promise<void> {
    this.setState({ activeTab: tab, errorMessage: null });
    if (tab === "database") {
      await this.loadDatabaseItems();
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
      activeTab: "search",
      searchQuery: rawQuery,
      searchItems: [],
      searchOrigin: null,
      streamTotal: 0,
      streamLoaded: 0,
      isStreaming: true,
      hasSearched: true,
      searchRunId: this.state.searchRunId + 1,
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
            const alreadyExists = this.state.searchItems.some(
              (existing) => existing.id === item.id,
            );
            if (alreadyExists) {
              return;
            }
            const nextItems = [...this.state.searchItems, item];
            this.setState({
              searchItems: nextItems,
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

  public async loadDatabaseItems(explicitFilter?: string): Promise<void> {
    const filter = (explicitFilter ?? this.state.databaseFilter).trim();
    this.setState({ isLoadingDatabase: true, errorMessage: null });

    try {
      const items = await ApiClient.getInstance().listItems({
        limit: 100,
        q: filter.length > 0 ? filter : undefined,
      });
      this.setState({
        databaseItems: items,
        isLoadingDatabase: false,
      });
    } catch (error) {
      this.setState({
        isLoadingDatabase: false,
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
          databaseItems: [created, ...this.state.databaseItems],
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
        databaseItems: this.state.databaseItems.map((item) =>
          item.id === updated.id ? updated : item,
        ),
        searchItems: this.state.searchItems.map((item) =>
          item.id === updated.id ? updated : item,
        ),
        selectedItem:
          this.state.selectedItem?.id === updated.id
            ? updated
            : this.state.selectedItem,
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
      const nextSearchItems = this.state.searchItems.filter(
        (item) => item.id !== target.id,
      );
      this.setState({
        databaseItems: this.state.databaseItems.filter(
          (item) => item.id !== target.id,
        ),
        searchItems: nextSearchItems,
        streamLoaded: nextSearchItems.length,
        selectedItem:
          this.state.selectedItem?.id === target.id
            ? null
            : this.state.selectedItem,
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
}
