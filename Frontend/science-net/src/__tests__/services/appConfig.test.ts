import { afterEach, describe, expect, it } from "vitest";
import { AppConfig, DEFAULT_API_BASE_URL } from "@/src/services/appConfig";

describe("AppConfig Singleton", () => {
  const originalEnvUrl = process.env.NEXT_PUBLIC_API_URL;

  afterEach(() => {
    if (originalEnvUrl === undefined) {
      delete process.env.NEXT_PUBLIC_API_URL;
    } else {
      process.env.NEXT_PUBLIC_API_URL = originalEnvUrl;
    }
    AppConfig.resetInstance();
  });

  it("returns the exact same Singleton instance across calls", () => {
    const first = AppConfig.getInstance();
    const second = AppConfig.getInstance();
    expect(first).toBe(second);
  });

  it("creates a fresh instance after resetInstance", () => {
    const first = AppConfig.getInstance();
    AppConfig.resetInstance();
    const second = AppConfig.getInstance();
    expect(second).not.toBe(first);
  });

  it("defaults API base URL to http://127.0.0.1:8000 when env var is unset or blank", () => {
    delete process.env.NEXT_PUBLIC_API_URL;
    AppConfig.resetInstance();
    expect(AppConfig.getInstance().getApiBaseUrl()).toBe(DEFAULT_API_BASE_URL);
    expect(AppConfig.getInstance().getApiBaseUrl()).toBe("http://127.0.0.1:8000");

    process.env.NEXT_PUBLIC_API_URL = "   ";
    AppConfig.resetInstance();
    expect(AppConfig.getInstance().getApiBaseUrl()).toBe("http://127.0.0.1:8000");
  });

  it("reads NEXT_PUBLIC_API_URL and trims trailing slashes", () => {
    process.env.NEXT_PUBLIC_API_URL = "http://localhost:9000///";
    AppConfig.resetInstance();
    expect(AppConfig.getInstance().getApiBaseUrl()).toBe("http://localhost:9000");
  });

  it("updates API base URL via setApiBaseUrl and builds image stream URL", () => {
    const config = AppConfig.getInstance();
    config.setApiBaseUrl("  https://api.sciencenet.local///  ");
    expect(config.getApiBaseUrl()).toBe("https://api.sciencenet.local");
    expect(config.getImageStreamUrl(42)).toBe(
      "https://api.sciencenet.local/api/images/stream/42",
    );
  });
});
