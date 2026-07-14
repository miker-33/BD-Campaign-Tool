import {
  createDemoSessionToken,
  DEMO_DASHBOARD_PATH,
  DEMO_SESSION_COOKIE,
  DEMO_SESSION_SECRET_HEADER,
  DEMO_TENANT_ID,
  DEMO_USER_ID,
  demoRecoveryCookie,
  demoSessionCookie,
  logDemoSessionEvent,
  readDemoSessionToken,
  validateDemoSessionToken,
} from "./demo-session";

export function enterDemo(request: Request) {
  return createDemoEntryResponse(
    request,
    request.headers.get(DEMO_SESSION_SECRET_HEADER),
  );
}

export async function createDemoEntryResponse(
  request: Request,
  secret: string | null | undefined,
) {
  const url = new URL(request.url);
  const restartRequested = url.searchParams.get("restart") === "1";
  const existingToken = readDemoSessionToken(request.headers.get("cookie"));
  const existingValidation = await validateDemoSessionToken(existingToken, secret);
  const redirectPath = restartRequested
    ? `${DEMO_DASHBOARD_PATH}?recovered=1`
    : DEMO_DASHBOARD_PATH;

  try {
    const created = restartRequested || !existingValidation.valid;
    const token = created
      ? (await createDemoSessionToken(secret)).token
      : existingToken!;
    const headers = new Headers({
      Location: new URL(redirectPath, request.url).toString(),
      "Cache-Control": "no-store, max-age=0",
      Vary: "Cookie",
    });
    headers.append("Set-Cookie", demoSessionCookie(token, request.url));
    headers.append("Set-Cookie", demoRecoveryCookie(restartRequested, request.url));

    logDemoSessionEvent(restartRequested ? "recovery" : "entry", {
      path: url.pathname,
      cookieReceived: Boolean(existingToken),
      cookieCreated: created,
      cookieName: DEMO_SESSION_COOKIE,
      cookiePath: "/",
      validationPassed: existingValidation.valid,
      sessionFound: true,
      demoUserFound: true,
      demoTenantFound: true,
      redirectDestination: redirectPath,
      rejectionReason: existingValidation.reason,
    });

    return new Response(null, { status: 303, headers });
  } catch (error) {
    console.error("Demo session creation failed", error);
    logDemoSessionEvent("error", {
      path: url.pathname,
      cookieReceived: Boolean(existingToken),
      cookieCreated: false,
      cookieName: DEMO_SESSION_COOKIE,
      cookiePath: "/",
      validationPassed: false,
      sessionFound: false,
      demoUserFound: DEMO_USER_ID === "demo-user-owner",
      demoTenantFound: DEMO_TENANT_ID === "bd-campaign-demo",
      redirectDestination: null,
      rejectionReason: "session_creation_failed",
    });
    return demoStartErrorResponse();
  }
}

function demoStartErrorResponse() {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Demo unavailable</title></head><body><main><h1>Demo could not be started. Please try again.</h1><p>The demo session service is temporarily unavailable.</p><form id="demo-start" method="post" action="/demo/start?restart=1"><button id="demo-start-button" type="submit">Retry</button></form><script>document.getElementById("demo-start").addEventListener("submit",function(){var b=document.getElementById("demo-start-button");b.disabled=true;b.textContent="Starting Demoâ€¦";});</script></main></body></html>`,
    {
      status: 503,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store, max-age=0",
      },
    },
  );
}
