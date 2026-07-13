import { cookies } from "next/headers";
import { routeAccessFor } from "../route-access";

export const DEMO_SESSION_COOKIE = "bd_demo_session";
export const DEMO_DASHBOARD_PATH = "/demo/dashboard";

const DEMO_SESSION_MAX_AGE_SECONDS = 4 * 60 * 60;
const DEMO_SESSION_PATTERN = /^demo_[0-9a-f-]{36}$/i;

export type DemoSession = {
  id: string;
  name: "Demo Admin";
  email: "demo@example.com";
  role: "Admin";
  mode: "demo";
};

export function createDemoSessionId(): string {
  return `demo_${crypto.randomUUID()}`;
}

export function readDemoSessionId(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;

  for (const part of cookieHeader.split(";")) {
    const [name, ...valueParts] = part.trim().split("=");
    if (name !== DEMO_SESSION_COOKIE) continue;
    const value = valueParts.join("=");
    return isDemoSessionId(value) ? value : null;
  }

  return null;
}

export async function getDemoSession(pathname: string): Promise<DemoSession | null> {
  if (routeAccessFor(pathname) !== "demo") {
    throw new Error(`Demo sessions cannot authorize the ${pathname} route.`);
  }

  const cookieStore = await cookies();
  const id = cookieStore.get(DEMO_SESSION_COOKIE)?.value;
  if (!id || !isDemoSessionId(id)) return null;

  return {
    id,
    name: "Demo Admin",
    email: "demo@example.com",
    role: "Admin",
    mode: "demo",
  };
}

export function demoSessionCookie(value: string, requestUrl: string): string {
  const secure = new URL(requestUrl).protocol === "https:" ? "; Secure" : "";
  return `${DEMO_SESSION_COOKIE}=${value}; Path=/demo; HttpOnly; SameSite=Lax; Max-Age=${DEMO_SESSION_MAX_AGE_SECONDS}${secure}`;
}

export function clearDemoSessionCookie(requestUrl: string): string {
  const secure = new URL(requestUrl).protocol === "https:" ? "; Secure" : "";
  return `${DEMO_SESSION_COOKIE}=; Path=/demo; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

function isDemoSessionId(value: string): boolean {
  return DEMO_SESSION_PATTERN.test(value);
}
