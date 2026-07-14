import { cookies, headers } from "next/headers";
import { routeAccessFor } from "../route-access";

export const DEMO_SESSION_COOKIE = "bd_demo_session";
export const DEMO_RECOVERY_COOKIE = "bd_demo_recovery";
export const DEMO_SESSION_SECRET_HEADER = "x-bd-internal-demo-session-secret";
export const DEMO_DASHBOARD_PATH = "/demo/dashboard";
export const DEMO_USER_ID = "demo-user-owner";
export const DEMO_TENANT_ID = "bd-campaign-demo";

const DEMO_SESSION_MAX_AGE_SECONDS = 4 * 60 * 60;
const DEMO_SESSION_VERSION = 1;
const MINIMUM_SECRET_LENGTH = 32;
const SESSION_ID_PATTERN = /^[0-9a-f-]{36}$/i;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

type DemoSessionClaims = {
  version: 1;
  sessionId: string;
  userId: typeof DEMO_USER_ID;
  tenantId: typeof DEMO_TENANT_ID;
  issuedAt: number;
  expiresAt: number;
};

export type DemoSession = {
  id: string;
  userId: typeof DEMO_USER_ID;
  tenantId: typeof DEMO_TENANT_ID;
  name: "Demo Admin";
  email: "demo@example.com";
  role: "Admin";
  mode: "demo";
  expiresAt: number;
};

export type DemoSessionRejectionReason =
  | "missing_cookie"
  | "missing_secret"
  | "invalid_format"
  | "invalid_signature"
  | "invalid_claims"
  | "expired";

export type DemoSessionValidation =
  | { valid: true; session: DemoSession; reason: null }
  | { valid: false; session: null; reason: DemoSessionRejectionReason };

export type DemoRequestSessionValidation = DemoSessionValidation & {
  recoveryAttempted: boolean;
};

export function readDemoSessionToken(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;

  for (const part of cookieHeader.split(";")) {
    const [name, ...valueParts] = part.trim().split("=");
    if (name === DEMO_SESSION_COOKIE) return valueParts.join("=") || null;
  }

  return null;
}

export async function createDemoSessionToken(
  secretValue: string | null | undefined,
  now = Date.now(),
  sessionId = crypto.randomUUID(),
): Promise<{ token: string; session: DemoSession }> {
  const secret = requireDemoSessionSecret(secretValue);
  const issuedAt = Math.floor(now / 1000);
  const claims: DemoSessionClaims = {
    version: DEMO_SESSION_VERSION,
    sessionId,
    userId: DEMO_USER_ID,
    tenantId: DEMO_TENANT_ID,
    issuedAt,
    expiresAt: issuedAt + DEMO_SESSION_MAX_AGE_SECONDS,
  };
  const payload = encodeBase64Url(encoder.encode(JSON.stringify(claims)));
  const signature = await signPayload(payload, secret);

  return { token: `${payload}.${signature}`, session: sessionFromClaims(claims) };
}

export async function validateDemoSessionToken(
  token: string | null,
  secretValue: string | null | undefined,
  now = Date.now(),
): Promise<DemoSessionValidation> {
  if (!token) return rejected("missing_cookie");

  let secret: string;
  try {
    secret = requireDemoSessionSecret(secretValue);
  } catch {
    return rejected("missing_secret");
  }

  if (token.length > 2048) return rejected("invalid_format");
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return rejected("invalid_format");

  const [payload, signature] = parts;
  if (!(await verifyPayload(payload, signature, secret))) {
    return rejected("invalid_signature");
  }

  let claims: unknown;
  try {
    claims = JSON.parse(decoder.decode(decodeBase64Url(payload)));
  } catch {
    return rejected("invalid_format");
  }

  if (!isDemoSessionClaims(claims)) return rejected("invalid_claims");
  if (claims.expiresAt <= Math.floor(now / 1000)) return rejected("expired");

  return { valid: true, session: sessionFromClaims(claims), reason: null };
}

export async function getDemoSessionValidation(
  pathname: string,
): Promise<DemoRequestSessionValidation> {
  if (routeAccessFor(pathname) !== "demo") {
    throw new Error(`Demo sessions cannot authorize the ${pathname} route.`);
  }

  const [cookieStore, requestHeaders] = await Promise.all([cookies(), headers()]);
  const token = cookieStore.get(DEMO_SESSION_COOKIE)?.value ?? null;
  const validation = await validateDemoSessionToken(
    token,
    requestHeaders.get(DEMO_SESSION_SECRET_HEADER),
  );

  logDemoSessionEvent("validate", {
    path: pathname,
    cookieReceived: Boolean(token),
    cookieCreated: false,
    cookieName: DEMO_SESSION_COOKIE,
    cookiePath: "/",
    validationPassed: validation.valid,
    sessionFound: validation.valid,
    demoUserFound: validation.valid && validation.session.userId === DEMO_USER_ID,
    demoTenantFound: validation.valid && validation.session.tenantId === DEMO_TENANT_ID,
    redirectDestination: null,
    rejectionReason: validation.reason,
  });

  return {
    ...validation,
    recoveryAttempted: cookieStore.get(DEMO_RECOVERY_COOKIE)?.value === "1",
  };
}

export function demoSessionCookie(value: string, requestUrl: string): string {
  const secure = new URL(requestUrl).protocol === "https:" ? "; Secure" : "";
  return `${DEMO_SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DEMO_SESSION_MAX_AGE_SECONDS}${secure}`;
}

export function clearDemoSessionCookie(requestUrl: string): string {
  const secure = new URL(requestUrl).protocol === "https:" ? "; Secure" : "";
  return `${DEMO_SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

export function demoRecoveryCookie(attempted: boolean, requestUrl: string): string {
  const secure = new URL(requestUrl).protocol === "https:" ? "; Secure" : "";
  const maxAge = attempted ? 60 : 0;
  return `${DEMO_RECOVERY_COOKIE}=${attempted ? "1" : ""}; Path=/demo; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export function requireDemoSessionSecret(value: string | null | undefined): string {
  if (!value || value.length < MINIMUM_SECRET_LENGTH) {
    throw new Error(
      "DEMO_SESSION_SECRET is missing or shorter than 32 characters. Configure a stable hosted secret before enabling the public demo.",
    );
  }
  return value;
}

export function logDemoSessionEvent(
  event: "entry" | "validate" | "recovery" | "error",
  details: {
    path: string;
    cookieReceived: boolean;
    cookieCreated: boolean;
    cookieName: string;
    cookiePath: string;
    validationPassed: boolean;
    sessionFound: boolean;
    demoUserFound: boolean;
    demoTenantFound: boolean;
    redirectDestination: string | null;
    rejectionReason: DemoSessionRejectionReason | "session_creation_failed" | null;
  },
) {
  console.info("[demo-session]", { event, ...details });
}

function rejected(reason: DemoSessionRejectionReason): DemoSessionValidation {
  return { valid: false, session: null, reason };
}

function sessionFromClaims(claims: DemoSessionClaims): DemoSession {
  return {
    id: claims.sessionId,
    userId: claims.userId,
    tenantId: claims.tenantId,
    name: "Demo Admin",
    email: "demo@example.com",
    role: "Admin",
    mode: "demo",
    expiresAt: claims.expiresAt,
  };
}

function isDemoSessionClaims(value: unknown): value is DemoSessionClaims {
  if (!value || typeof value !== "object") return false;
  const claims = value as Partial<DemoSessionClaims>;
  return (
    claims.version === DEMO_SESSION_VERSION &&
    typeof claims.sessionId === "string" &&
    SESSION_ID_PATTERN.test(claims.sessionId) &&
    claims.userId === DEMO_USER_ID &&
    claims.tenantId === DEMO_TENANT_ID &&
    Number.isInteger(claims.issuedAt) &&
    Number.isInteger(claims.expiresAt) &&
    Number(claims.expiresAt) > Number(claims.issuedAt)
  );
}

async function signPayload(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return encodeBase64Url(
    new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(payload))),
  );
}

async function verifyPayload(payload: string, signature: string, secret: string): Promise<boolean> {
  try {
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    return await crypto.subtle.verify(
      "HMAC",
      key,
      decodeBase64Url(signature),
      encoder.encode(payload),
    );
  } catch {
    return false;
  }
}

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
}

function decodeBase64Url(value: string): Uint8Array {
  const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}
