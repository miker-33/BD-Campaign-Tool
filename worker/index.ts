/** Cloudflare Worker entry point for the vinext-starter template. */
import { handleImageOptimization, DEFAULT_DEVICE_SIZES, DEFAULT_IMAGE_SIZES } from "vinext/server/image-optimization";
import handler from "vinext/server/app-router-entry";
import { DEMO_SESSION_SECRET_HEADER } from "../app/demo/demo-session";
import { APP_MODE_HEADER, AUTH_ENABLED_HEADER, DATA_PROVIDER_HEADER, EXTERNAL_WRITES_HEADER, REVIEW_SITE_URL_HEADER } from "../app/lib/runtimeConfig";

interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  DEMO_SESSION_SECRET?: string;
  APP_MODE?: string;
  AUTH_ENABLED?: string;
  DATA_PROVIDER?: string;
  EXTERNAL_WRITES_ENABLED?: string;
  REVIEW_SITE_URL?: string;
  SALESFORCE_CLIENT_SECRET?: string;
  RINGCENTRAL_CLIENT_SECRET?: string;
  ZOOM_CLIENT_SECRET?: string;
  EMAIL_API_KEY?: string;
  WEBHOOK_SECRET?: string;
  IMAGES: {
    input(stream: ReadableStream): {
      transform(options: Record<string, unknown>): {
        output(options: { format: string; quality: number }): Promise<{ response(): Response }>;
      };
    };
  };
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

// Image security config. SVG sources with .svg extension auto-skip the
// optimization endpoint on the client side (served directly, no proxy).
// To route SVGs through the optimizer (with security headers), set
// dangerouslyAllowSVG: true in next.config.js and uncomment below:
// const imageConfig: ImageConfig = { dangerouslyAllowSVG: true };

const worker = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/_vinext/image") {
      const allowedWidths = [...DEFAULT_DEVICE_SIZES, ...DEFAULT_IMAGE_SIZES];
      return handleImageOptimization(request, {
        fetchAsset: (path) => env.ASSETS.fetch(new Request(new URL(path, request.url))),
        transformImage: async (body, { width, format, quality }) => {
          const result = await env.IMAGES.input(body).transform(width > 0 ? { width } : {}).output({ format, quality });
          return result.response();
        },
      }, allowedWidths);
    }

    const internalHeaders = new Headers(request.headers);
    for (const header of [DEMO_SESSION_SECRET_HEADER, APP_MODE_HEADER, AUTH_ENABLED_HEADER, DATA_PROVIDER_HEADER, EXTERNAL_WRITES_HEADER, REVIEW_SITE_URL_HEADER]) internalHeaders.delete(header);
    const appMode = env.APP_MODE === "review" ? "review" : "production";
    if (appMode === "review") {
      const prohibited = [env.DB, env.DEMO_SESSION_SECRET, env.SALESFORCE_CLIENT_SECRET, env.RINGCENTRAL_CLIENT_SECRET, env.ZOOM_CLIENT_SECRET, env.EMAIL_API_KEY, env.WEBHOOK_SECRET].some(Boolean);
      if (prohibited) return new Response("Review configuration contains a prohibited production binding.", { status: 503 });
    }
    if (env.DEMO_SESSION_SECRET) {
      internalHeaders.set(DEMO_SESSION_SECRET_HEADER, env.DEMO_SESSION_SECRET);
    }
    internalHeaders.set(APP_MODE_HEADER, appMode);
    internalHeaders.set(AUTH_ENABLED_HEADER, env.AUTH_ENABLED ?? (appMode === "review" ? "false" : "true"));
    internalHeaders.set(DATA_PROVIDER_HEADER, env.DATA_PROVIDER ?? (appMode === "review" ? "fixtures" : "production"));
    internalHeaders.set(EXTERNAL_WRITES_HEADER, env.EXTERNAL_WRITES_ENABLED ?? (appMode === "review" ? "false" : "true"));
    if (env.REVIEW_SITE_URL) internalHeaders.set(REVIEW_SITE_URL_HEADER, env.REVIEW_SITE_URL);

    return handler.fetch(new Request(request, { headers: internalHeaders }), env, ctx);
  },
};

export default worker;
