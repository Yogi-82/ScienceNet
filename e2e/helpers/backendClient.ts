import type { APIRequestContext } from '@playwright/test';
import { TestConfig } from './testConfig';

interface RawItem {
  id: number | string;
}

const ITEMS_ENDPOINT_CANDIDATES = ['/api/items', '/items'] as const;

export class BackendClient {
  private readonly request: APIRequestContext;
  private readonly baseUrl: string;
  private resolvedItemsEndpoint: string | null = null;

  public constructor(request: APIRequestContext, baseUrl?: string) {
    this.request = request;
    this.baseUrl = (baseUrl ?? TestConfig.getInstance().backendUrl).replace(/\/$/, '');
  }

  private async resolveItemsEndpoint(): Promise<string> {
    if (this.resolvedItemsEndpoint !== null) {
      return this.resolvedItemsEndpoint;
    }

    for (const candidate of ITEMS_ENDPOINT_CANDIDATES) {
      const response = await this.request.get(`${this.baseUrl}${candidate}?skip=0&limit=1`);
      if (response.ok()) {
        this.resolvedItemsEndpoint = candidate;
        return candidate;
      }
    }

    throw new Error(
      `Could not locate Backend items endpoint at ${this.baseUrl} (tried ${ITEMS_ENDPOINT_CANDIDATES.join(', ')}).`
    );
  }

  private extractItems(payload: unknown): RawItem[] {
    if (Array.isArray(payload)) {
      return payload.filter(
        (entry): entry is RawItem =>
          typeof entry === 'object' && entry !== null && 'id' in entry
      );
    }

    if (typeof payload === 'object' && payload !== null) {
      const record = payload as Record<string, unknown>;
      const list = record.items ?? record.data ?? record.results;
      if (Array.isArray(list)) {
        return list.filter(
          (entry): entry is RawItem =>
            typeof entry === 'object' && entry !== null && 'id' in entry
        );
      }
    }

    return [];
  }

  public async clearAllItems(): Promise<number> {
    const endpoint = await this.resolveItemsEndpoint();
    let deletedCount = 0;

    for (let guard = 0; guard < 50; guard += 1) {
      const response = await this.request.get(`${this.baseUrl}${endpoint}?skip=0&limit=100`);
      if (!response.ok()) {
        throw new Error(`Failed to list items from ${endpoint}: HTTP ${response.status()}`);
      }

      const items = this.extractItems(await response.json());
      if (items.length === 0) {
        break;
      }

      for (const item of items) {
        const delResponse = await this.request.delete(`${this.baseUrl}${endpoint}/${item.id}`);
        if (!delResponse.ok() && delResponse.status() !== 404) {
          throw new Error(
            `Failed to delete item ${item.id} from ${endpoint}: HTTP ${delResponse.status()}`
          );
        }
        deletedCount += 1;
      }
    }

    return deletedCount;
  }

  public async countItems(): Promise<number> {
    const endpoint = await this.resolveItemsEndpoint();
    let total = 0;
    let skip = 0;
    const pageSize = 100;

    for (let guard = 0; guard < 50; guard += 1) {
      const response = await this.request.get(
        `${this.baseUrl}${endpoint}?skip=${skip}&limit=${pageSize}`
      );
      if (!response.ok()) {
        throw new Error(`Failed to count items from ${endpoint}: HTTP ${response.status()}`);
      }

      const payload = await response.json();
      if (
        typeof payload === 'object' &&
        payload !== null &&
        typeof (payload as Record<string, unknown>).total === 'number'
      ) {
        return (payload as Record<string, number>).total;
      }

      const items = this.extractItems(payload);
      total += items.length;
      if (items.length < pageSize) {
        break;
      }
      skip += pageSize;
    }

    return total;
  }
}
