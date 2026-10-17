import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/mercadopago/webhook")({ server: { handlers: { POST: async ({ request }) => {
  const bridge = process.env["DOLIBARR_BRIDGE_URL"];
  if (!bridge) return new Response(null, { status: 503 });
  if (Number(request.headers.get("content-length") ?? 0) > 65536) return new Response(null, { status: 413 });
  const raw = await request.text(); if (raw.length > 65536) return new Response(null, { status: 413 });
  const target = new URL(bridge); target.pathname = target.pathname.replace(/storefront\.php$/, "webhook.php");
  target.search = new URL(request.url).search;
  try {
    const response = await fetch(target, { method: "POST", body: raw, redirect: "error", signal: AbortSignal.timeout(10_000), headers: {
      "Content-Type": "application/json", "X-Signature": request.headers.get("x-signature") ?? "", "X-Request-Id": request.headers.get("x-request-id") ?? "",
    } });
    return new Response(await response.text(), { status: response.status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  } catch { return new Response(null, { status: 503 }); }
} } } });
