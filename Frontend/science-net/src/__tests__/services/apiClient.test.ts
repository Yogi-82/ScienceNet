import { afterEach, describe, expect, it, vi } from "vitest";
import type { ScienceItem } from "@/src/models/scienceItem";
import { ApiClient, ApiError } from "@/src/services/apiClient";
import { AppConfig } from "@/src/services/appConfig";

function makeItem(overrides: Partial<ScienceItem> = {}): ScienceItem {
  return {
    id: 1,
    search_query_id: 10,
    nasa_id: "PIA00001",
    title: "Mars Rover",
    description: "Photo from Mars",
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

function createNdjsonStream(chunks: Array<string | Uint8Array>): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(typeof chunk === "string" ? encoder.encode(chunk) : chunk);
      }
      controller.close();
    },
  });
}

describe("ApiClient Singleton", () => {
  afterEach(() => {
    ApiClient.resetInstance();
    AppConfig.resetInstance();
    vi.restoreAllMocks();
  });

  it("returns the same Singleton instance, uses globalThis.fetch by default, and supports setInstance/resetInstance", async () => {
    const first = ApiClient.getInstance();
    const second = ApiClient.getInstance();
    expect(first).toBe(second);

    const globalFetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify([]), { status: 200 }));
    await expect(first.listItems()).resolves.toEqual([]);
    expect(globalFetchSpy).toHaveBeenCalledWith(
      "http://127.0.0.1:8000/api/items",
      expect.objectContaining({ method: "GET" }),
    );

    const custom = new ApiClient(vi.fn<typeof fetch>());
    ApiClient.setInstance(custom);
    expect(ApiClient.getInstance()).toBe(custom);

    ApiClient.resetInstance();
    expect(ApiClient.getInstance()).not.toBe(custom);
  });

  it("lists items with optional query parameters", async () => {
    const items = [makeItem()];
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify(items), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const client = new ApiClient(fetchMock);

    const result = await client.listItems({ skip: 5, limit: 25, q: "mars", source: "manual" });

    expect(result).toEqual(items);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:8000/api/items?skip=5&limit=25&q=mars&source=manual",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("lists items without query string when no params are provided and preserves zero values", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify([]), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([]), { status: 200 }));
    const client = new ApiClient(fetchMock);

    expect(await client.listItems()).toEqual([]);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "http://127.0.0.1:8000/api/items",
      expect.objectContaining({ method: "GET" }),
    );

    await client.listItems({ skip: 0, limit: 0 });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "http://127.0.0.1:8000/api/items?skip=0&limit=0",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("creates, updates, and deletes items via REST endpoints", async () => {
    const created = makeItem({ id: 7, source: "manual", nasa_id: null });
    const updated = makeItem({ id: 7, title: "Updated Mars", source: "manual" });
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify(created), { status: 201 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(updated), { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const client = new ApiClient(fetchMock);

    expect(await client.createItem({ title: "Mars Rover" })).toEqual(created);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "http://127.0.0.1:8000/api/items",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Mars Rover" }),
      }),
    );

    expect(await client.updateItem(7, { title: "Updated Mars" })).toEqual(updated);
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "http://127.0.0.1:8000/api/items/7",
      expect.objectContaining({
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Updated Mars" }),
      }),
    );

    await expect(client.deleteItem(7)).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      "http://127.0.0.1:8000/api/items/7",
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("translates an item via POST /api/items/{id}/translate and propagates HTTP errors", async () => {
    const translated = makeItem({
      id: 7,
      title_pl: "Łazik marsjański",
      description_pl: "Zdjęcie z Marsa",
    });
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify(translated), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ detail: "Translation failed" }), {
          status: 502,
        }),
      );
    const client = new ApiClient(fetchMock);

    expect(await client.translateItem(7)).toEqual(translated);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "http://127.0.0.1:8000/api/items/7/translate",
      expect.objectContaining({ method: "POST" }),
    );

    await expect(client.translateItem(7)).rejects.toMatchObject({
      status: 502,
      message: "Translation failed",
    });
  });

  it("throws ApiError with detail from JSON error body or HTTP status fallback", async () => {
    const jsonErrClient = new ApiClient(
      vi.fn<typeof fetch>().mockResolvedValue(
        new Response(JSON.stringify({ detail: "Item not found" }), { status: 404 }),
      ),
    );
    await expect(jsonErrClient.deleteItem(999)).rejects.toMatchObject({
      name: "ApiError",
      status: 404,
      message: "Item not found",
    });

    const textErrClient = new ApiClient(
      vi.fn<typeof fetch>().mockResolvedValue(new Response("Internal failure", { status: 500 })),
    );
    await expect(textErrClient.listItems()).rejects.toBeInstanceOf(ApiError);
    await expect(textErrClient.listItems()).rejects.toMatchObject({
      status: 500,
      message: "Błąd serwera (HTTP 500).",
    });

    const blankDetailClient = new ApiClient(
      vi.fn<typeof fetch>().mockResolvedValue(
        new Response(JSON.stringify({ detail: "   " }), { status: 422 }),
      ),
    );
    await expect(blankDetailClient.listItems()).rejects.toMatchObject({
      status: 422,
      message: "Błąd serwera (HTTP 422).",
    });

    const nonStringDetailClient = new ApiClient(
      vi.fn<typeof fetch>().mockResolvedValue(
        new Response(JSON.stringify({ detail: ["invalid"] }), { status: 400 }),
      ),
    );
    await expect(nonStringDetailClient.listItems()).rejects.toMatchObject({
      status: 400,
      message: "Błąd serwera (HTTP 400).",
    });
  });

  it("consumes NDJSON stream across split UTF-8 bytes, ignores whitespace/unknown lines, and releases reader lock", async () => {
    const item1 = makeItem({ id: 1, title: "Apollo 11 — Księżyc łódź" });
    const item2 = makeItem({ id: 2, title: "Apollo 12" });
    const metaLine = JSON.stringify({
      type: "meta",
      origin: "nasa_api",
      query: "apollo",
      total: 2,
    });
    const item1Line = JSON.stringify({ type: "item", data: item1 });
    const item2Line = JSON.stringify({ type: "item", data: item2 });
    const unknownLine = JSON.stringify({ type: "heartbeat" });
    const doneLine = JSON.stringify({ type: "done" });

    // Split right in the middle of the 2-byte UTF-8 sequence for "ł" (0xc5, 0x82)
    const item1Bytes = new TextEncoder().encode(`${metaLine}\n${item1Line}`);
    const multiByteIdx = item1Bytes.findIndex(
      (byte, idx) => byte === 0xc5 && item1Bytes[idx + 1] === 0x82,
    );
    expect(multiByteIdx).toBeGreaterThan(-1);

    const stream = createNdjsonStream([
      item1Bytes.slice(0, multiByteIdx + 1),
      item1Bytes.slice(multiByteIdx + 1),
      `\n   \n${unknownLine}\n${item2Line}\n${doneLine}`,
    ]);

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(stream, {
        status: 200,
        headers: { "Content-Type": "application/x-ndjson" },
      }),
    );

    const eventOrder: string[] = [];
    const onMeta = vi.fn(() => eventOrder.push("meta"));
    const onItem = vi.fn((item: ScienceItem) => eventOrder.push(`item:${item.id}`));
    const onDone = vi.fn(() => eventOrder.push("done"));
    const abortController = new AbortController();

    const client = new ApiClient(fetchMock);
    await client.streamSearch(
      "apollo 11",
      { onMeta, onItem, onDone },
      { limit: 15, signal: abortController.signal },
    );

    expect(stream.locked).toBe(false);
    expect(eventOrder).toEqual(["meta", "item:1", "item:2", "done"]);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:8000/api/search/stream?q=apollo+11&limit=15",
      expect.objectContaining({
        method: "GET",
        signal: abortController.signal,
      }),
    );
    expect(onMeta).toHaveBeenCalledWith({
      origin: "nasa_api",
      query: "apollo",
      total: 2,
    });
    expect(onItem).toHaveBeenNthCalledWith(1, item1);
    expect(onItem).toHaveBeenNthCalledWith(2, item2);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("handles omitted stream handlers, default limit=20, and releases reader lock on callback error", async () => {
    const item = makeItem({ id: 3 });
    const stream = createNdjsonStream([
      `${JSON.stringify({ type: "meta", origin: "database", query: "mars", total: 1 })}\n`,
      `${JSON.stringify({ type: "item", data: item })}\n`,
      `${JSON.stringify({ type: "done" })}\n`,
    ]);

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(stream, { status: 200 }),
    );
    const client = new ApiClient(fetchMock);

    await expect(client.streamSearch("mars", {})).resolves.toBeUndefined();
    expect(stream.locked).toBe(false);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:8000/api/search/stream?q=mars&limit=20",
      expect.objectContaining({ method: "GET" }),
    );

    const errStream = createNdjsonStream([
      `${JSON.stringify({ type: "item", data: item })}\n`,
    ]);
    const errClient = new ApiClient(
      vi.fn<typeof fetch>().mockResolvedValue(new Response(errStream, { status: 200 })),
    );
    await expect(
      errClient.streamSearch("mars", {
        onItem: () => {
          throw new Error("boom");
        },
      }),
    ).rejects.toThrow("boom");
    expect(errStream.locked).toBe(false);
  });

  it("throws ApiError if stream response is not ok or body is missing", async () => {
    const errorFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ detail: "Bad query" }), { status: 400 }),
    );
    await expect(new ApiClient(errorFetch).streamSearch("bad", {})).rejects.toMatchObject({
      status: 400,
      message: "Bad query",
    });

    const nullBodyFetch = vi.fn<typeof fetch>().mockResolvedValue({
      ok: true,
      status: 200,
      body: null,
    } as Response);
    await expect(new ApiClient(nullBodyFetch).streamSearch("mars", {})).rejects.toMatchObject({
      status: 500,
      message: "Brak strumienia odpowiedzi z serwera.",
    });
  });

  it("resolves NASA item image URLs to backend stream endpoint and manual URLs directly", () => {
    const client = ApiClient.getInstance();

    expect(
      client.resolveItemImageUrl(
        makeItem({ id: 12, source: "nasa_api", image_url: "https://nasa.gov/a.jpg" }),
      ),
    ).toBe("http://127.0.0.1:8000/api/images/stream/12");

    expect(
      client.resolveItemImageUrl(
        makeItem({ id: 13, source: "manual", image_url: "https://example.com/pic.png" }),
      ),
    ).toBe("https://example.com/pic.png");

    expect(
      client.resolveItemImageUrl(makeItem({ id: 14, source: "nasa_api", image_url: null })),
    ).toBeNull();

    expect(
      client.resolveItemImageUrl(makeItem({ id: 15, source: "manual", image_url: "   " })),
    ).toBeNull();
  });
});
