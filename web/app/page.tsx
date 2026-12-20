import type { paths } from "../lib/api.generated";

export const dynamic = "force-dynamic";

type Health = paths["/health"]["get"]["responses"][200]["content"]["application/json"];

async function isApiReachable() {
  const apiUrl = process.env.API_BASE_URL ?? "http://127.0.0.1:8002";
  try {
    const response = await fetch(new URL("/health", apiUrl), {
      cache: "no-store",
      signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) return false;

    const health: Health = await response.json();
    return health.status === "ok";
  } catch {
    return false;
  }
}

export default async function Home() {
  const apiReachable = await isApiReachable();

  return (
    <main className="shell">
      <h1>Andaaz Se</h1>
      <p>Turn a family cooking video into a recipe you can follow.</p>
      <p className="status">{apiReachable ? "API connected" : "API unavailable"}</p>
    </main>
  );
}
