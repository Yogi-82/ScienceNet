export type ItemSource = "nasa_api" | "manual";

export type StreamOrigin = "nasa_api" | "database";

export interface ScienceItem {
  id: number;
  search_query_id: number | null;
  nasa_id: string | null;
  title: string;
  description: string | null;
  title_pl: string | null;
  description_pl: string | null;
  image_url: string | null;
  query_tag: string | null;
  date_created: string | null;
  source: ItemSource;
  created_at: string;
  updated_at: string;
}

export interface ScienceItemCreatePayload {
  title: string;
  description?: string | null;
  image_url?: string | null;
  query_tag?: string | null;
  date_created?: string | null;
}

export type ScienceItemUpdatePayload = Partial<ScienceItemCreatePayload>;

export interface StreamMetaEvent {
  type: "meta";
  origin: StreamOrigin;
  query: string;
  total: number;
}

export interface StreamItemEvent {
  type: "item";
  data: ScienceItem;
}

export interface StreamDoneEvent {
  type: "done";
}

export type StreamEvent = StreamMetaEvent | StreamItemEvent | StreamDoneEvent;

export interface ValidationResult {
  valid: boolean;
  error: string | null;
}

const VALID_URL_PREFIXES = ["http://", "https://", "/"] as const;

const POLISH_DATE_FORMATTER = new Intl.DateTimeFormat("pl-PL", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function toNullableTrimmed(value?: string | null): string | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function validateItemPayload(
  payload: ScienceItemCreatePayload,
): ValidationResult {
  const trimmedTitle = payload.title.trim();
  if (trimmedTitle.length === 0) {
    return { valid: false, error: "Tytuł jest wymagany." };
  }

  const trimmedImageUrl = toNullableTrimmed(payload.image_url);
  if (trimmedImageUrl !== null) {
    const hasValidPrefix = VALID_URL_PREFIXES.some((prefix) =>
      trimmedImageUrl.startsWith(prefix),
    );
    if (!hasValidPrefix) {
      return {
        valid: false,
        error: "Adres URL obrazu musi zaczynać się od http://, https:// lub /.",
      };
    }
  }

  return { valid: true, error: null };
}

export function normalizeItemPayload(
  payload: ScienceItemCreatePayload,
): ScienceItemCreatePayload {
  return {
    title: payload.title.trim(),
    description: toNullableTrimmed(payload.description),
    image_url: toNullableTrimmed(payload.image_url),
    query_tag: toNullableTrimmed(payload.query_tag),
    date_created: toNullableTrimmed(payload.date_created),
  };
}

export function getOriginLabel(origin: StreamOrigin): string {
  return origin === "nasa_api" ? "Źródło: NASA API" : "Źródło: Baza danych";
}

export function formatDisplayDate(isoDate: string | null): string {
  if (!isoDate) {
    return "Brak daty";
  }
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return "Brak daty";
  }
  return POLISH_DATE_FORMATTER.format(parsed);
}

export interface ItemDisplayContent {
  title: string;
  description: string | null;
  isShowingPolish: boolean;
}

export function getItemDisplayContent(
  item: ScienceItem,
  isTranslated: boolean,
): ItemDisplayContent {
  if (isTranslated && item.title_pl !== null) {
    return {
      title: item.title_pl,
      description: item.description_pl ?? item.description,
      isShowingPolish: true,
    };
  }
  return {
    title: item.title,
    description: item.description,
    isShowingPolish: false,
  };
}

export function getTranslateButtonLabel(
  isTranslating: boolean,
  isShowingPolish: boolean,
): string {
  if (isTranslating) {
    return "Tłumaczenie...";
  }
  return isShowingPolish ? "Pokaż oryginał" : "Przetłumacz na PL";
}
