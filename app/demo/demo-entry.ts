import {
  createDemoSessionId,
  DEMO_DASHBOARD_PATH,
  demoSessionCookie,
  readDemoSessionId,
} from "./demo-session";

export function enterDemo(request: Request) {
  return createDemoEntryResponse(request);
}

export function createDemoEntryResponse(
  request: Request,
  createSessionId: () => string = createDemoSessionId,
) {
  try {
    const sessionId =
      readDemoSessionId(request.headers.get("cookie")) ?? createSessionId();

    return new Response(null, {
      status: 303,
      headers: {
        Location: new URL(DEMO_DASHBOARD_PATH, request.url).toString(),
        "Set-Cookie": demoSessionCookie(sessionId, request.url),
        "Cache-Control": "no-store, max-age=0",
        Vary: "Cookie",
      },
    });
  } catch (error) {
    console.error("Demo session creation failed", error);
    return demoStartErrorResponse();
  }
}

function demoStartErrorResponse() {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Demo unavailable</title></head><body><main><h1>Demo could not be started. Please try again.</h1><form method="post" action="/demo/start"><button type="submit">Retry</button></form></main></body></html>`,
    {
      status: 503,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store, max-age=0",
      },
    },
  );
}
