import type {
  ScienceItem,
  ScienceItemCreatePayload,
  ScienceItemUpdatePayload,
  StreamEvent,
  StreamOrigin,
} from "@/src/models/scienceItem";
import { AppConfig } from "@/src/services/appConfig";

export interface ListItemsParams {
  skip?: number;
  limit?: number;
  q?: string;
  source?: string;
}

export interface StreamSearchHandlers {
  onMeta?: (meta: { origin: StreamOrigin; query: string; total: number }) => void;
  onItem?: (item: ScienceItem) => void;
  onDone?: () => void;
}

export interface StreamSearchOptions {
  limit?: number;
  signal?: AbortSignal;
}

export class ApiError extends Error {
  public readonly status: number;

  public constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export class ApiClient {
  private static instance: ApiClient | null = null;
  private readonly fetchImpl: typeof fetch;

  public constructor(fetchImpl?: typeof fetch) {
    this.fetchImpl = fetchImpl ?? ((...args) => globalThis.fetch(...args));
  }

  public static getInstance(): ApiClient {
    if (ApiClient.instance === null) {
      ApiClient.instance = new ApiClient();
    }
    return ApiClient.instance;
  }

  public static setInstance(client: ApiClient): void {
    ApiClient.instance = client;
  }

  public static resetInstance(): void {
    ApiClient.instance = null;
  }

  private get baseUrl(): string {
    return AppConfig.getInstance().getApiBaseUrl();
  }

  private async ensureOk(response: Response): Promise<void> {
    if (response.ok) {
      return;
    }

    let detail: unknown;
    try {
      const body = (await response.json()) as { detail?: unknown };
      detail = body.detail;
    } catch {
      // Non-JSON error body; keep HTTP status fallback message.
    }

    const message =
      typeof detail === "string" && detail.trim().length > 0
        ? detail
        : `Błąd serwera (HTTP ${response.status}).`;

    throw new ApiError(response.status, message);
  }

  public async listItems(params?: ListItemsParams): Promise<ScienceItem[]> {
    const queryParams = new URLSearchParams();
    if (params?.skip !== undefined) {
      queryParams.set("skip", String(params.skip));
    }
    if (params?.limit !== undefined) {
      queryParams.set("limit", String(params.limit));
    }
    if (params?.q) {
      queryParams.set("q", params.q);
    }
    if (params?.source) {
      queryParams.set("source", params.source);
    }

    const queryString = queryParams.toString();
    const url =
      queryString.length > 0
        ? `${this.baseUrl}/api/items?${queryString}`
        : `${this.baseUrl}/api/items`;

    const response = await this.fetchImpl(url, { method: "GET" });
    await this.ensureOk(response);
    return (await response.json()) as ScienceItem[];
  }

  public async createItem(
    payload: ScienceItemCreatePayload,
  ): Promise<ScienceItem> {
    const response = await this.fetchImpl(`${this.baseUrl}/api/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    await this.ensureOk(response);
    return (await response.json()) as ScienceItem;
  }

  public async updateItem(
    id: number,
    payload: ScienceItemUpdatePayload,
  ): Promise<ScienceItem> {
    const response = await this.fetchImpl(`${this.baseUrl}/api/items/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    await this.ensureOk(response);
    return (await response.json()) as ScienceItem;
  }

  public async deleteItem(id: number): Promise<void> {
    const response = await this.fetchImpl(`${this.baseUrl}/api/items/${id}`, {
      method: "DELETE",
    });
    await this.ensureOk(response);
  }

  public async translateItem(id: number): Promise<ScienceItem> {
    const response = await this.fetchImpl(
      `${this.baseUrl}/api/items/${id}/translate`,
      {
        method: "POST",
      },
    );
    await this.ensureOk(response);
    return (await response.json()) as ScienceItem;
  }

  public async streamSearch(
    query: string,
    handlers: StreamSearchHandlers,
    options?: StreamSearchOptions,
  ): Promise<void> {
    const searchParams = new URLSearchParams({
      q: query,
      limit: String(options?.limit ?? 20),
    });

    const response = await this.fetchImpl(
      `${this.baseUrl}/api/search/stream?${searchParams.toString()}`,
      {
        method: "GET",
        signal: options?.signal,
      },
    );
    await this.ensureOk(response);

    if (!response.body) {
      throw new ApiError(500, "Brak strumienia odpowiedzi z serwera.");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";

    const dispatchLine = (rawLine: string): void => {
      const trimmed = rawLine.trim();
      if (trimmed.length === 0) {
        return;
      }
      const event = JSON.parse(trimmed) as StreamEvent;
      if (event.type === "meta") {
        handlers.onMeta?.({
          origin: event.origin,
          query: event.query,
          total: event.total,
        });
      } else if (event.type === "item") {
        handlers.onItem?.(event.data);
      } else if (event.type === "done") {
        handlers.onDone?.();
      }
    };

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) {
          break;
        }
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        const lastIndex = lines.length - 1;
        buffer = lines[lastIndex];
        for (let i = 0; i < lastIndex; i += 1) {
          dispatchLine(lines[i]);
        }
      }

      buffer += decoder.decode();
      dispatchLine(buffer);
    } finally {
      reader.releaseLock();
    }
  }

  public resolveItemImageUrl(item: ScienceItem): string | null {
    if (!item.image_url || item.image_url.trim().length === 0) {
      return null;
    }
    if (item.source === "nasa_api") {
      return AppConfig.getInstance().getImageStreamUrl(item.id);
    }
    return item.image_url;
  }
}
