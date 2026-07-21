import AppEntry from "../app-entry";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function RoutedApplication({
  params,
}: {
  params: Promise<{ path: string[] }>;
}) {
  const { path } = await params;
  if (path[0] === "accounts" || path[0] === "contacts") redirect("/campaigns");
  return <AppEntry pathname={`/${path.join("/")}`} />;
}
