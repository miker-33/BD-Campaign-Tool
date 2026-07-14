import { clearDemoSessionCookie, demoRecoveryCookie } from "../demo-session";

export function exitDemo(request: Request) {
  const headers = new Headers({
    Location: new URL("/", request.url).toString(),
    "Cache-Control": "no-store",
  });
  headers.append("Set-Cookie", clearDemoSessionCookie(request.url));
  headers.append("Set-Cookie", demoRecoveryCookie(false, request.url));

  return new Response(null, {
    status: 303,
    headers,
  });
}

export const GET = exitDemo;
export const POST = exitDemo;
