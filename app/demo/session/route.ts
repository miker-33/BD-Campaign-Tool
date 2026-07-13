import { demoSessionCookie } from "../demo-session";

export async function GET(request: Request) {
  return new Response(null, {
    status: 303,
    headers: {
      Location: new URL("/demo", request.url).toString(),
      "Set-Cookie": demoSessionCookie(crypto.randomUUID(), request.url),
      "Cache-Control": "no-store",
    },
  });
}
