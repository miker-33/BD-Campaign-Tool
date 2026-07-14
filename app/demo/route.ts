import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { APP_MODE_HEADER, REVIEW_SITE_URL_HEADER } from "../lib/runtimeConfig";

export async function redirectLegacyDemo() {
  const requestHeaders = await headers();
  if (requestHeaders.get(APP_MODE_HEADER) === "review") redirect("/");
  redirect(requestHeaders.get(REVIEW_SITE_URL_HEADER) ?? "/");
}

export const GET = redirectLegacyDemo;
export const HEAD = redirectLegacyDemo;
export const POST = redirectLegacyDemo;
