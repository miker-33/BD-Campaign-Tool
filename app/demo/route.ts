import {
  createDemoSessionId,
  DEMO_DASHBOARD_PATH,
  demoSessionCookie,
  readDemoSessionId,
} from "./demo-session";

export function enterDemo(request: Request) {
  const sessionId =
    readDemoSessionId(request.headers.get("cookie")) ?? createDemoSessionId();

  return new Response(null, {
    status: 303,
    headers: {
      Location: new URL(DEMO_DASHBOARD_PATH, request.url).toString(),
      "Set-Cookie": demoSessionCookie(sessionId, request.url),
      "Cache-Control": "no-store",
    },
  });
}

export const GET = enterDemo;
export const HEAD = enterDemo;
