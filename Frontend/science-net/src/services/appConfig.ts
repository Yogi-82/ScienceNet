export const DEFAULT_API_BASE_URL = "http://127.0.0.1:8000";

function stripTrailingSlashes(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

export class AppConfig {
  private static instance: AppConfig | null = null;
  private apiBaseUrl: string;

  private constructor() {
    const envUrl = process.env.NEXT_PUBLIC_API_URL;
    const normalized = envUrl ? stripTrailingSlashes(envUrl) : "";
    this.apiBaseUrl = normalized.length > 0 ? normalized : DEFAULT_API_BASE_URL;
  }

  public static getInstance(): AppConfig {
    if (AppConfig.instance === null) {
      AppConfig.instance = new AppConfig();
    }
    return AppConfig.instance;
  }

  public static resetInstance(): void {
    AppConfig.instance = null;
  }

  public getApiBaseUrl(): string {
    return this.apiBaseUrl;
  }

  public setApiBaseUrl(url: string): void {
    this.apiBaseUrl = stripTrailingSlashes(url);
  }

  public getImageStreamUrl(itemId: number): string {
    return `${this.apiBaseUrl}/api/images/stream/${itemId}`;
  }
}
