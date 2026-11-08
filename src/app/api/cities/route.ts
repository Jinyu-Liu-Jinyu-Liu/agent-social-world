import { searchCities } from "../../../server/services/cities";
export async function GET(request: Request) {
 const query = new URL(request.url).searchParams.get("q") ?? "";
 if (query.trim().length < 2 || query.length > 80) return Response.json({ error: { code: "invalid_action", message: "Enter a city name.", retryable: false } }, { status: 400 });
 try { return Response.json({ cities: await searchCities(query) }, { headers: { "Cache-Control": "no-store" } }); }
 catch { return Response.json({ error: { code: "temporarily_unavailable", message: "City search unavailable.", retryable: true } }, { status: 503 }); }
}
