import { clearDemoSessionCookie } from "../demo-session";

export function exitDemo(request: Request) {
  return new Response(null, {
    status: 303,
    headers: {
      Location: new URL("/", request.url).toString(),
      "Set-Cookie": clearDemoSessionCookie(request.url),
      "Cache-Control": "no-store",
    },
  });
}

export const GET = exitDemo;
export const POST = exitDemo;
