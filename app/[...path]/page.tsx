import AppEntry from "../app-entry";

export const dynamic = "force-dynamic";

export default async function RoutedApplication({
  params,
}: {
  params: Promise<{ path: string[] }>;
}) {
  const { path } = await params;
  return <AppEntry pathname={`/${path.join("/")}`} />;
}
