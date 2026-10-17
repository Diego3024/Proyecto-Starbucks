import { RefreshCw, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCart } from "@/lib/cart";
export function DolibarrCatalog({ onAdd }: { onAdd: (id:number,title:string)=>void }) {
  const { catalog, stockStatus, refreshStock } = useCart();
  const extras = catalog.filter((p) => p.id > 10000);
  return <section id="productos-disponibles" className="bg-mint px-5 py-16 lg:px-8"><div className="mx-auto max-w-7xl">
    <div className="flex flex-wrap items-center justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-widest text-primary">Disponibilidad de tienda</p><h2 className="mt-3 font-display text-3xl text-forest">Más productos para tu pedido</h2></div><Button variant="outline" onClick={()=>void refreshStock()}><RefreshCw/>Actualizar</Button></div>
    <p role="status" className="mt-4 text-sm">{stockStatus === "connected" ? "Precios con impuestos y existencias actualizados. Recoge tu compra en la tienda piloto." : stockStatus === "loading" ? "Consultando disponibilidad…" : "La tienda está desconectada. Las compras estarán disponibles cuando se restablezca la conexión."}</p>
    <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{extras.map((p)=><article key={p.id} className="overflow-hidden rounded-xl border bg-card"><img src={p.image} alt="" className="aspect-[4/3] w-full object-cover"/><div className="p-5"><h3 className="font-display text-xl text-forest">{p.title}</h3><p className="my-3 font-bold">S/ {p.price.toFixed(2)}</p><p className="mb-4 text-sm text-muted-foreground">{p.stock ? `${p.stock} unidades disponibles` : "Agotado"}</p><Button disabled={!p.stock} onClick={()=>onAdd(p.id,p.title)}><ShoppingBag/>Agregar</Button></div></article>)}</div>
  </div></section>;
}
