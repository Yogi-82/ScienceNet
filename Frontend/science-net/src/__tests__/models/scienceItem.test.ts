import { describe, expect, it } from "vitest";
import {
  formatDisplayDate,
  getOriginLabel,
  getSourceLabel,
  normalizeItemPayload,
  validateItemPayload,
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
});
