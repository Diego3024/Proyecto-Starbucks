import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Check, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCart, type Order } from "@/lib/cart";
import { orderRequest } from "@/lib/storefront";
export const Route=createFileRoute("/checkout/exito")({head:()=>({meta:[{title:"Comprobante de compra · Starbucks"}]}),component:SuccessPage});
const money=(n:number)=>`S/ ${n.toFixed(2)}`;
// Solo «paid» (factura, pago y stock registrados) muestra el comprobante; los demás estados nunca se presentan como compra exitosa.
function pendingMessage(status:string){
  if(status==="sync_failed")return "Mercado Pago aprobó el pago y Dolibarr está registrando el comprobante. No vuelvas a pagar; consulta tu pedido en unos minutos.";
  if(status==="rejected")return "Mercado Pago rechazó el pago; no se realizó el cobro. Puedes intentarlo de nuevo desde tu pedido.";
  if(status==="expired"||status==="cancelled")return "El pedido venció o se canceló sin un pago aprobado.";
  return "Mercado Pago todavía no confirma el pago. No vuelvas a pagar; consulta tu pedido en unos minutos.";
}
function SuccessPage(){
  const {lastOrder,confirmOrder}=useCart();const [confirmed,setConfirmed]=useState<Order|null>(null);const [error,setError]=useState("");
  useEffect(()=>{let mounted=true;const cap=lastOrder?.checkout??sessionStorage.getItem("sbx-last-receipt")??sessionStorage.getItem("sbx-active-checkout");
    if(!cap){setError("No hay un pago confirmado para mostrar.");return;}
    orderRequest("status",{checkout:cap}).then((snapshot)=>{if(!mounted)return;if(snapshot.status!=="paid")throw new Error(pendingMessage(snapshot.status));setConfirmed(confirmOrder(snapshot));sessionStorage.setItem("sbx-last-receipt",cap);sessionStorage.removeItem("sbx-active-checkout");sessionStorage.removeItem("sbx-quote-request");}).catch((e)=>{if(mounted)setError(e instanceof Error?e.message:"No se pudo verificar el comprobante.");});
    return()=>{mounted=false;};
  },[lastOrder?.checkout,confirmOrder]);
  async function download(){if(!confirmed)return;const {downloadReceipt}=await import("@/lib/receipt");await downloadReceipt(confirmed);}
  return <main className="min-h-screen bg-background px-5 py-12"><div className="mx-auto max-w-3xl">{confirmed?<><div className="mx-auto grid size-16 place-items-center rounded-full bg-primary text-white"><Check/></div><h1 className="my-6 text-center font-display text-4xl text-forest">¡Gracias por tu compra!</h1><p className="text-center text-sm text-muted-foreground">Mercado Pago confirmó el pago. El pedido y el inventario están sincronizados.</p><article className="my-8 overflow-hidden rounded-xl border bg-card"><header className="flex items-center gap-4 bg-forest p-6 text-white"><img src="/starbucks-logo.png" alt="" className="size-16"/><div><h2 className="font-display text-2xl">Starbucks · Proyecto académico</h2><p>Comprobante interno {confirmed.receiptNumber}</p></div></header><div className="space-y-3 p-6 text-sm"><p>Pedido: <strong>{confirmed.number}</strong></p><p>Comprador: {confirmed.name}</p><p>Correo: {confirmed.email}</p><p>Fecha: {new Date(confirmed.issuedAt).toLocaleString("es-PE",{timeZone:"America/Lima"})}</p><p className="break-all">ID de pago Mercado Pago: {confirmed.paymentId}</p><div className="overflow-x-auto"><table className="my-6 w-full text-left"><thead><tr className="border-y"><th className="py-3">Cant.</th><th>Producto</th><th className="text-right">Importe</th></tr></thead><tbody>{confirmed.items.map((i)=><tr key={i.ref} className="border-b"><td className="py-3">{i.quantity}</td><td>{i.title}</td><td className="text-right">{money(i.price*i.quantity)}</td></tr>)}</tbody></table></div><p className="text-right">Subtotal: {money(confirmed.subtotal)}</p><p className="text-right">IGV registrado: {money(confirmed.tax)}</p><p className="text-right text-xl font-bold text-forest">Total pagado: {money(confirmed.total)}</p><p className="pt-4 text-xs text-muted-foreground">Documento interno académico sin validez tributaria; no emitido ni validado por SUNAT.</p></div></article><p className="mb-4 text-center text-sm text-muted-foreground">Descarga aquí tu comprobante; el envío por correo puede demorar o no llegar.</p><div className="flex flex-wrap justify-center gap-4"><Button onClick={()=>void download()}><Download/>Descargar comprobante PDF</Button><Button variant="outline" asChild><Link to="/">Volver a la tienda</Link></Button></div></>:<div className="py-20 text-center"><p role="status">{error||"Verificando el pago en Dolibarr…"}</p><Button className="mt-6" variant="outline" asChild><Link to="/checkout">Consultar mi pedido</Link></Button></div>}</div></main>;
}
