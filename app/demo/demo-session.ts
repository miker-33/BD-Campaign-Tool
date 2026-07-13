export const DEMO_SESSION_COOKIE = "bd_demo_session";

export function demoSessionCookie(value: string, requestUrl: string) {
  const secure = new URL(requestUrl).protocol === "https:" ? "; Secure" : "";
  return `${DEMO_SESSION_COOKIE}=${value}; Path=/demo; HttpOnly; SameSite=Lax; Max-Age=14400${secure}`;
}

export function clearDemoSessionCookie(requestUrl: string) {
  const secure = new URL(requestUrl).protocol === "https:" ? "; Secure" : "";
  return `${DEMO_SESSION_COOKIE}=; Path=/demo; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}
