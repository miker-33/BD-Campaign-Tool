function exitDemo(request: Request) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return new Response(null, {
    status: 303,
    headers: {
      Location: new URL("/", request.url).toString(),
      "Set-Cookie": `bd_demo_session=; Path=/demo; HttpOnly; SameSite=Lax; Max-Age=0${secure}`,
      "Cache-Control": "no-store",
    },
  });
}

export const GET = exitDemo;
export const POST = exitDemo;
