export type RouteAccess = "public" | "production";

const PUBLIC_PATHS = new Set(["/favicon.svg", "/og.png"]);

export function routeAccessFor(pathname: string): RouteAccess {
  if (
    PUBLIC_PATHS.has(pathname) || pathname === "/demo" || pathname.startsWith("/demo/") ||
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/_vinext/")
  ) {
    return "public";
  }

  return "production";
}
