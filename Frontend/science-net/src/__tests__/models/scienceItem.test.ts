import { describe, expect, it } from "vitest";
import {
  formatDisplayDate,
  getItemDisplayContent,
  getOriginLabel,
  getSourceLabel,
  getTranslateButtonLabel,
  normalizeItemPayload,
  validateItemPayload,
  type ScienceItem,
} from "@/src/models/scienceItem";

describe("scienceItem model helpers", () => {
  describe("validateItemPayload", () => {
    it("rejects empty or whitespace-only titles", () => {
      expect(validateItemPayload({ title: "" })).toEqual({
        valid: false,
        error: "Tytuł jest wymagany.",
      });
      expect(validateItemPayload({ title: "   " })).toEqual({
        valid: false,
        error: "Tytuł jest wymagany.",
      });
    });

    it("accepts a valid title with empty or omitted optional fields", () => {
      expect(validateItemPayload({ title: "Misja Apollo 11" })).toEqual({
        valid: true,
        error: null,
      });
      expect(
        validateItemPayload({
          title: "Misja Apollo 11",
          image_url: "   ",
        }),
      ).toEqual({
        valid: true,
        error: null,
      });
    });

    it("accepts valid http, https, and relative image URLs", () => {
      expect(
        validateItemPayload({
          title: "Mars",
          image_url: "http://example.com/mars.jpg",
        }),
      ).toEqual({ valid: true, error: null });
      expect(
        validateItemPayload({
          title: "Mars",
          image_url: "https://example.com/mars.jpg",
        }),
      ).toEqual({ valid: true, error: null });
      expect(
        validateItemPayload({
          title: "Mars",
          image_url: "/api/images/stream/1",
        }),
      ).toEqual({ valid: true, error: null });
    });

    it("rejects invalid image URL schemes", () => {
      expect(
        validateItemPayload({
          title: "Mars",
          image_url: "ftp://example.com/mars.jpg",
        }),
      ).toEqual({
        valid: false,
        error: "Adres URL obrazu musi zaczynać się od http://, https:// lub /.",
      });
      expect(
        validateItemPayload({
          title: "Mars",
          image_url: "javascript:alert(1)",
        }),
      ).toEqual({
        valid: false,
        error: "Adres URL obrazu musi zaczynać się od http://, https:// lub /.",
      });
    });
  });

  describe("normalizeItemPayload", () => {
    it("trims non-empty fields and normalizes blank optional fields to null", () => {
      expect(
        normalizeItemPayload({
          title: "  Teleskop Hubble  ",
          description: "  Opis mgławicy  ",
          image_url: "  ",
          query_tag: "",
          date_created: "  2024-05-01  ",
        }),
      ).toEqual({
        title: "Teleskop Hubble",
        description: "Opis mgławicy",
        image_url: null,
        query_tag: null,
        date_created: "2024-05-01",
      });
    });

    it("handles null and undefined optional fields cleanly", () => {
      expect(
        normalizeItemPayload({
          title: "Saturn",
          description: null,
          image_url: undefined,
          query_tag: "  saturn ",
          date_created: null,
        }),
      ).toEqual({
        title: "Saturn",
        description: null,
        image_url: null,
        query_tag: "saturn",
        date_created: null,
      });
    });
  });

  describe("label helpers", () => {
    it("returns Polish origin labels for NASA API and database", () => {
      expect(getOriginLabel("nasa_api")).toBe("Źródło: NASA API");
      expect(getOriginLabel("database")).toBe("Źródło: Baza danych");
    });

    it("returns Polish source labels for items", () => {
      expect(getSourceLabel("nasa_api")).toBe("NASA API");
      expect(getSourceLabel("manual")).toBe("Własny wpis");
    });
  });

  describe("formatDisplayDate", () => {
    it("returns fallback text when date is null, empty, or invalid", () => {
      expect(formatDisplayDate(null)).toBe("Brak daty");
      expect(formatDisplayDate("")).toBe("Brak daty");
      expect(formatDisplayDate("not-a-date")).toBe("Brak daty");
    });

    it("formats valid ISO dates as YYYY-MM-DD", () => {
      expect(formatDisplayDate("2024-07-20T12:30:00Z")).toBe("2024-07-20");
      expect(formatDisplayDate("1969-07-20")).toBe("1969-07-20");
    });
  });

  describe("translation display helpers", () => {
    const baseItem: ScienceItem = {
      id: 1,
      search_query_id: 2,
      nasa_id: "PIA1",
      title: "Mars Surface",
      description: "Red planet photo",
      title_pl: "Powierzchnia Marsa",
      description_pl: "Zdjęcie czerwonej planety",
      image_url: null,
      query_tag: "mars",
      date_created: "2024-01-01T00:00:00Z",
      source: "nasa_api",
      created_at: "2024-01-01T00:00:00Z",
      updated_at: "2024-01-01T00:00:00Z",
    };

    it("returns Polish title and description when translated and title_pl is present", () => {
      expect(getItemDisplayContent(baseItem, true)).toEqual({
        title: "Powierzchnia Marsa",
        description: "Zdjęcie czerwonej planety",
        isShowingPolish: true,
      });
    });

    it("falls back to original description when title_pl exists but description_pl is null", () => {
      expect(
        getItemDisplayContent({ ...baseItem, description_pl: null }, true),
      ).toEqual({
        title: "Powierzchnia Marsa",
        description: "Red planet photo",
        isShowingPolish: true,
      });
    });

    it("returns original content when isTranslated is false or title_pl is null", () => {
      expect(getItemDisplayContent(baseItem, false)).toEqual({
        title: "Mars Surface",
        description: "Red planet photo",
        isShowingPolish: false,
      });

      expect(
        getItemDisplayContent(
          { ...baseItem, title_pl: null, description_pl: null },
          true,
        ),
      ).toEqual({
        title: "Mars Surface",
        description: "Red planet photo",
        isShowingPolish: false,
      });
    });

    it("returns Polish translate button labels for translating, translated, and original states", () => {
      expect(getTranslateButtonLabel(true, false)).toBe("Tłumaczenie...");
      expect(getTranslateButtonLabel(true, true)).toBe("Tłumaczenie...");
      expect(getTranslateButtonLabel(false, true)).toBe("Pokaż oryginał");
      expect(getTranslateButtonLabel(false, false)).toBe("Przetłumacz na PL");
    });
  });
});
