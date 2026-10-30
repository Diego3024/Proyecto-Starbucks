export type DolibarrCatalogProduct = { id: number; ref: string; label: string; description: string; price: number; taxRate: number; stock: number };
export type PaymentConfiguration = { publicKey: string; environment: "production"; enabled: boolean; minimum: number; maximum: number };
/** Local de atención (un departamento del Perú). Lo administra Dolibarr en llx_demomp_local. */
export type WebLocal = { code: string; label: string };
export type DolibarrCatalogResponse = { status: "connected" | "not_configured" | "unavailable"; products: DolibarrCatalogProduct[]; payment?: PaymentConfiguration; locales?: WebLocal[] };
export type WebOrderItem = { product_id: number; ref: string; label: string; quantity: number; price_ht: number; tax_rate: number; total_cents: number };
export type WebOrder = {
  checkout: string; status: "pending" | "rejected" | "paid" | "sync_failed" | "expired" | "cancelled";
  orderRef: string; invoiceRef: string | null; amountCents: number; currency: "PEN";
  subtotalCents: number | null; taxCents: number | null; items: WebOrderItem[];
  name: string; email: string; local?: string | null; localLabel?: string | null; paidAt: string | null; paymentId: string | null; expiresAt: number; canPay: boolean; message?: string;
};
