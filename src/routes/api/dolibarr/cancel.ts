import { createFileRoute } from "@tanstack/react-router";
import { storefrontRoute } from "@/lib/dolibarr.server";
export const Route = createFileRoute("/api/dolibarr/cancel")({ server: { handlers: { POST: ({ request }) => storefrontRoute(request, "cancel") } } });
