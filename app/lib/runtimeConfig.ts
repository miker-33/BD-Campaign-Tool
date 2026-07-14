export type AppMode = "production" | "review";
export type DataProvider = "production" | "fixtures";

export const APP_MODE_HEADER = "x-bd-internal-app-mode";
export const AUTH_ENABLED_HEADER = "x-bd-internal-auth-enabled";
export const DATA_PROVIDER_HEADER = "x-bd-internal-data-provider";
export const EXTERNAL_WRITES_HEADER = "x-bd-internal-external-writes";
export const REVIEW_SITE_URL_HEADER = "x-bd-internal-review-site-url";

export type RuntimeConfig = {
  mode: AppMode;
  authEnabled: boolean;
  dataProvider: DataProvider;
  externalWritesEnabled: boolean;
  reviewSiteUrl: string | null;
};

export function runtimeConfigFromHeaders(headers: Pick<Headers, "get">): RuntimeConfig {
  const mode = headers.get(APP_MODE_HEADER) === "review" ? "review" : "production";
  return {
    mode,
    authEnabled: headers.get(AUTH_ENABLED_HEADER) !== "false",
    dataProvider: headers.get(DATA_PROVIDER_HEADER) === "fixtures" ? "fixtures" : "production",
    externalWritesEnabled: headers.get(EXTERNAL_WRITES_HEADER) !== "false",
    reviewSiteUrl: safePublicUrl(headers.get(REVIEW_SITE_URL_HEADER)),
  };
}

export function validateRuntimeConfig(config: RuntimeConfig): string | null {
  if (config.mode === "review") {
    if (config.authEnabled) return "Review mode cannot enable authentication.";
    if (config.dataProvider !== "fixtures") return "Review mode requires fixture data.";
    if (config.externalWritesEnabled) return "Review mode cannot enable external writes.";
    return null;
  }
  if (!config.authEnabled) return "Production authentication cannot be disabled.";
  if (config.dataProvider !== "production") return "Production cannot use review fixtures.";
  return null;
}

function safePublicUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.origin : null;
  } catch {
    return null;
  }
}
