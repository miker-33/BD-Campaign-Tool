export type RouteAccess = "public" | "demo" | "production";

const PUBLIC_PATHS = new Set(["/demo", "/demo/start", "/favicon.svg", "/og.png"]);

export function routeAccessFor(pathname: string): RouteAccess {
  if (
    PUBLIC_PATHS.has(pathname) ||
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/_vinext/")
  ) {
    return "public";
  }

  if (pathname.startsWith("/demo/")) return "demo";

  return "production";
}
