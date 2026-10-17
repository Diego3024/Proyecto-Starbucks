import type { WebOrder } from "./dolibarr.types";
export async function orderRequest(path: "orders" | "status" | "pay", data: unknown): Promise<WebOrder> {
  const response = await fetch(`/api/dolibarr/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data), cache: "no-store" });
  const body = await response.json();
  if (!body.checkout) throw new Error(body.message || "No se pudo verificar el pedido.");
  return body as WebOrder;
}
