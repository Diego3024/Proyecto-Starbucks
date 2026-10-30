import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { products, memberships, storeProducts, productRefs, type Product } from "./products";
import { useAuth } from "./auth";
import type { DolibarrCatalogProduct, DolibarrCatalogResponse, PaymentConfiguration, WebLocal, WebOrder } from "./dolibarr.types";
import fallbackImage from "@/assets/products/coffee-reserve.jpg";
import { catalogPresentation } from "./catalog-presentation";

export type CartItem = Product & { quantity: number };
export type Order = {
  number: string; receiptNumber: string; issuedAt: string; items: CartItem[]; total: number; method: string;
  verified: true; checkout: string; subtotal: number; tax: number; paymentId: string; name: string; email: string;
};
type CartState = {
  ids: number[]; items: CartItem[]; subtotal: number; lastOrder: Order | null; orders: Order[];
  catalog: Product[]; inventory: DolibarrCatalogProduct[]; locales: WebLocal[]; stockStatus: "loading" | "connected" | "unavailable"; payment: PaymentConfiguration | undefined;
  refreshStock: () => Promise<void>; resolveProduct: (p: Product) => Product;
  add: (id: number) => boolean; removeOne: (id: number) => void; removeAll: (id: number) => void; clear: () => void;
  confirmOrder: (snapshot: WebOrder) => Order; setMembership: (id: number) => void; viewOrder: (order: Order) => void;
};
const CartContext = createContext<CartState | null>(null);
const ordersKey = (email: string) => `sbx-orders:${email.toLowerCase()}`;
const siteCatalog = [...products, ...memberships, ...storeProducts];
export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [ids, setIds] = useState<number[]>([]);
  const [cartReady, setCartReady] = useState(false);
  const [lastOrder, setLastOrder] = useState<Order | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [inventory, setInventory] = useState<DolibarrCatalogProduct[]>([]);
  const [stockStatus, setStockStatus] = useState<CartState["stockStatus"]>("loading");
  const [payment, setPayment] = useState<PaymentConfiguration>();
  const [locales, setLocales] = useState<WebLocal[]>([]);
  useEffect(() => { try { const saved: unknown = JSON.parse(localStorage.getItem("sbx-cart-v2") || "[]"); if (Array.isArray(saved)) setIds(saved.filter((v) => Number.isInteger(v) && v > 0).slice(0,200)); } catch {} setCartReady(true); }, []);
  useEffect(() => { if (cartReady) localStorage.setItem("sbx-cart-v2", JSON.stringify(ids)); }, [ids, cartReady]);
  useEffect(() => {
    if (!user) { setOrders([]); return; }
    try { const saved: unknown = JSON.parse(localStorage.getItem(ordersKey(user.email)) || "[]"); setOrders(Array.isArray(saved) ? saved.filter((o) => o?.verified === true && typeof o.checkout === "string") : []); } catch { setOrders([]); }
  }, [user?.email]);
  const refreshStock = useCallback(async () => {
    try {
      const r = await fetch("/api/dolibarr/catalog", { cache: "no-store", signal: AbortSignal.timeout(12_000) });
      const d = await r.json() as DolibarrCatalogResponse;
      if (!r.ok || d.status !== "connected" || !Array.isArray(d.products)) throw new Error();
      setInventory(d.products); setPayment(d.payment); setLocales(Array.isArray(d.locales) ? d.locales.filter((l) => typeof l?.code === "string" && typeof l?.label === "string") : []); setStockStatus("connected");
    } catch { setInventory([]); setPayment(undefined); setStockStatus("unavailable"); }
  }, []);
  useEffect(() => {
    void refreshStock(); const refresh = () => { if (document.visibilityState === "visible") void refreshStock(); };
    window.addEventListener("focus", refresh); const timer = window.setInterval(refresh, 30_000);
    return () => { window.removeEventListener("focus", refresh); window.clearInterval(timer); };
  }, [refreshStock]);
  const resolveProduct = useCallback((p: Product): Product => {
    const ref = productRefs[p.id]; const native = inventory.find((i) => i.ref === ref);
    return native ? { ...p, title: native.label, price: native.price, ref: native.ref, stock: native.stock, taxRate: native.taxRate }
      : { ...p, ...(ref ? { ref } : {}), stock: 0 };
  }, [inventory]);
  const catalog = useMemo(() => [
    ...siteCatalog.map(resolveProduct),
    ...inventory.filter((p) => !Object.values(productRefs).includes(p.ref)).map((p): Product => ({ id: 10000 + p.id, ref: p.ref, title: p.label, price: p.price, stock: p.stock, taxRate: p.taxRate, description: p.description, ...catalogPresentation(p.ref), collection: "En tienda", exclusive: false })),
  ], [inventory, resolveProduct]);
  const items = useMemo(() => catalog.map((p) => ({ ...p, quantity: ids.filter((id) => id === p.id).length })).filter((p) => p.quantity > 0), [catalog, ids]);
  const subtotal = Math.round(items.reduce((sum,p) => sum + p.price * p.quantity,0) * 100) / 100;
  function add(id: number): boolean {
    const p = catalog.find((p) => p.id === id);
    const count = ids.filter((i) => i === id).length;
    if (stockStatus !== "connected" || !p?.ref) { toast.error("La compra requiere conexión con el inventario de la tienda."); return false; }
    if (count >= Math.min(10,p.stock ?? 0)) { toast.error("No hay más unidades disponibles de este producto."); return false; }
    setIds((c) => [...c,id]); return true;
  }
  const confirmOrder = useCallback((s: WebOrder): Order => {
    if (s.status !== "paid" || !s.paymentId || !s.invoiceRef || !s.paidAt || s.currency !== "PEN" || s.items.reduce((n,i) => n + i.total_cents,0) !== s.amountCents) throw new Error("El servidor todavía no confirmó la compra completa.");
    const order: Order = { number: s.orderRef, receiptNumber: s.invoiceRef, issuedAt: s.paidAt,
      items: s.items.map((i) => { const p = siteCatalog.find((p) => productRefs[p.id] === i.ref); return { ...(p ?? { id:10000+i.product_id,category:"Tienda",collection:"En tienda",exclusive:false,image:fallbackImage }), title:i.label,ref:i.ref,price:i.total_cents/100/i.quantity,quantity:i.quantity }; }),
      total:s.amountCents/100,subtotal:(s.subtotalCents ?? s.amountCents)/100,tax:(s.taxCents ?? 0)/100,method:"Yape · Mercado Pago",verified:true,checkout:s.checkout,paymentId:s.paymentId,name:s.name,email:s.email };
    setLastOrder(order); setIds([]);
    if (user) setOrders((current) => { const next=[order,...current.filter((o) => o.number !== order.number)];localStorage.setItem(ordersKey(user.email),JSON.stringify(next));return next; });
    void refreshStock(); return order;
  }, [user?.email, refreshStock]);
  const value: CartState = { ids,items,subtotal,lastOrder,orders,catalog,inventory,locales,stockStatus,payment,refreshStock,resolveProduct,add,confirmOrder,
    removeOne:(id) => setIds((c) => { const i=c.lastIndexOf(id);return i<0?c:c.filter((_,idx)=>idx!==i); }),
    removeAll:(id)=>setIds((c)=>c.filter((i)=>i!==id)),clear:()=>setIds([]),viewOrder:setLastOrder,
    setMembership:()=>toast.info("Las membresías son una propuesta académica y todavía no están habilitadas para cobro.") };
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
export function useCart() { const ctx=useContext(CartContext); if(!ctx)throw new Error("useCart must be used within CartProvider"); return ctx; }
export function activeMembership(orders: Order[]) { for(const o of orders) { const m=o.items.find((i)=>i.collection === "Membresía");if(m)return m; }return null; }
