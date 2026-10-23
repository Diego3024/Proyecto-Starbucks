import { useState } from "react";
import { RefreshCw, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCart } from "@/lib/cart";

export function DolibarrCatalog({ onAdd }: { onAdd: (id: number, title: string) => void }) {
  const { catalog, inventory, stockStatus, refreshStock } = useCart();
  const [query, setQuery] = useState("");
  const normalize = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const extras = catalog.filter((p) => p.id > 10000);
  const shown = extras.filter((p) => normalize(`${p.title} ${p.category}`).includes(normalize(query)));
  return (
    <section id="productos-disponibles" className="bg-mint px-5 py-16 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-primary">Disponibilidad de tienda</p>
            <h2 className="mt-3 font-display text-3xl text-forest">Más productos para tu pedido</h2>
          </div>
          <Button variant="outline" onClick={() => void refreshStock()}><RefreshCw />Actualizar</Button>
        </div>
        <p role="status" className="mt-4 text-sm">
          {stockStatus === "connected"
            ? `${inventory.length} productos conectados al inventario, incluidas las colecciones y favoritos de arriba. Precios con impuestos y existencias actualizados.`
            : stockStatus === "loading" ? "Consultando disponibilidad…"
            : "La tienda está desconectada. Las compras estarán disponibles cuando se restablezca la conexión."}
        </p>
        <label htmlFor="catalog-search" className="mt-6 block text-sm font-medium">Buscar en este catálogo</label>
        <Input id="catalog-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Latte, galleta, café frío…" className="mt-2 max-w-md bg-card" />
        <p className="mt-2 text-xs text-muted-foreground">{shown.length} de {extras.length} productos adicionales · Imágenes referenciales por categoría.</p>
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {shown.map((p) => (
            <article key={p.id} className="overflow-hidden rounded-xl border bg-card">
              <img src={p.image} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
              <div className="p-5">
                <p className="mb-2 text-xs font-semibold text-muted-foreground">{p.category}</p>
                <h3 className="font-display text-xl text-forest">{p.title}</h3>
                <p className="my-3 font-bold">S/ {p.price.toFixed(2)}</p>
                <p className="mb-4 text-sm text-muted-foreground">{p.stock ? `${p.stock} unidades disponibles` : "Agotado"}</p>
                <Button disabled={!p.stock} onClick={() => onAdd(p.id, p.title)}><ShoppingBag />Agregar</Button>
              </div>
            </article>
          ))}
        </div>
        {stockStatus === "connected" && shown.length === 0 && <p className="mt-8">No encontramos productos con ese nombre.</p>}
      </div>
    </section>
  );
}
