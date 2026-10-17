import { createFileRoute } from "@tanstack/react-router";
import { storefrontRoute } from "@/lib/dolibarr.server";
export const Route = createFileRoute("/api/dolibarr/status")({ server: { handlers: { POST: ({ request }) => storefrontRoute(request, "order") } } });
