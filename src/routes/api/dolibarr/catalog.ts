import { createFileRoute } from "@tanstack/react-router";
import { dolibarrRequest } from "@/lib/dolibarr.server";
export const Route = createFileRoute("/api/dolibarr/catalog")({ server: { handlers: { GET: async () => {
  try { const result = await dolibarrRequest("catalog"); return Response.json(result.data, { status: result.status, headers: { "Cache-Control": "no-store" } }); }
  catch { return Response.json({ status: "unavailable", products: [] }, { status: 503, headers: { "Cache-Control": "no-store" } }); }
} } } });
