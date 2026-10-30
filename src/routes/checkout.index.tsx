import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Lock, RefreshCw, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCart } from "@/lib/cart";
import { useAuth } from "@/lib/auth";
import { orderRequest } from "@/lib/storefront";
import { yapeToken } from "@/lib/yape";
import type { WebOrder } from "@/lib/dolibarr.types";
export const Route=createFileRoute("/checkout/")({ head:()=>({meta:[{title:"Pagar con Yape · Starbucks"}]}),component:CheckoutPage });
const inputClass="w-full rounded-lg border border-input bg-background px-4 py-3 text-base outline-none focus:border-primary";
function CheckoutPage() {
  const {items,subtotal,payment,stockStatus,refreshStock,locales}=useCart();const {user}=useAuth();const navigate=useNavigate();
  const [name,setName]=useState(user?.name??"");const [email,setEmail]=useState(user?.email??"");const [phone,setPhone]=useState("");const [local,setLocal]=useState(()=>{try{return localStorage.getItem("sbx-local")??"";}catch{return "";}});const [otp,setOtp]=useState("");
  const [quote,setQuote]=useState<WebOrder|null>(null);const [busy,setBusy]=useState(false);const [restoring,setRestoring]=useState(true);const [error,setError]=useState("");const inFlight=useRef(false);
  const request=useRef<{signature:string;key:string}|null>(null);
  useEffect(()=>{if(user){setName((n)=>n||user.name);setEmail((e)=>e||user.email);}},[user]);
  useEffect(()=>{if(local&&locales.length&&!locales.some((l)=>l.code===local))setLocal("");},[local,locales]);
  useEffect(()=>{
    const cap=sessionStorage.getItem("sbx-active-checkout");let mounted=true;
    if(cap)orderRequest("status",{checkout:cap}).then((q)=>{if(mounted)setQuote(q);}).catch(()=>{if(mounted)setError("No se pudo recuperar el pedido. Pulse Consultar pedido antes de pagar de nuevo.");}).finally(()=>{if(mounted)setRestoring(false);});
    else setRestoring(false);
    return()=>{mounted=false;};
  },[]);
  useEffect(()=>{
    if(quote?.status==="paid"){sessionStorage.setItem("sbx-last-receipt",quote.checkout);void navigate({to:"/checkout/exito"});}
    if(!quote || quote.canPay || ["paid","expired","cancelled"].includes(quote.status))return;
    let mounted=true;const timer=window.setInterval(()=>{orderRequest("status",{checkout:quote.checkout}).then((q)=>{if(mounted)setQuote(q);}).catch(()=>{});},5000);
    return()=>{mounted=false;window.clearInterval(timer);};
  },[quote?.status,quote?.canPay,quote?.checkout,navigate]);
  async function prepare(e:React.FormEvent) {
    e.preventDefault();if(inFlight.current)return;inFlight.current=true;setBusy(true);setError("");
    try {
      // El local es opcional para Dolibarr; aquí se exige cuando la tienda ofrece locales.
      const body={name,email,...(local?{local}:{}),items:items.map((i)=>({ref:i.ref,quantity:i.quantity}))};const signature=JSON.stringify(body);
      if(request.current?.signature!==signature){
        const stored=sessionStorage.getItem("sbx-quote-request");let saved;try{saved=stored?JSON.parse(stored):null;}catch{}
        request.current=saved?.signature===signature?saved:{signature,key:crypto.randomUUID()};sessionStorage.setItem("sbx-quote-request",JSON.stringify(request.current));
      }
      const q=await orderRequest("orders",{...body,requestKey:request.current!.key});setQuote(q);sessionStorage.setItem("sbx-active-checkout",q.checkout);
    }catch(e){setError(e instanceof Error?e.message:"No se pudo preparar la compra.");void refreshStock();}
    finally{setBusy(false);inFlight.current=false;}
  }
  async function pay(e:React.FormEvent) {
    e.preventDefault();if(!quote?.canPay||!payment?.enabled||inFlight.current)return;
    inFlight.current=true;setBusy(true);setError("");let sent=false;
    try {
      const token=await yapeToken(payment.publicKey,phone,otp);setOtp("");sent=true;setQuote({...quote,canPay:false});
      const q=await orderRequest("pay",{checkout:quote.checkout,phone,mpToken:token});setQuote(q);if(q.message)setError(q.message);
    }catch(e){setError(sent?"Estamos comprobando el resultado. No vuelva a pagar; consulte el pedido.":(e instanceof Error?e.message:"Verifique su código de Yape."));}
    finally{setOtp("");setBusy(false);inFlight.current=false;}
  }
  async function consult(){const cap=quote?.checkout??sessionStorage.getItem("sbx-active-checkout");if(!cap)return;setBusy(true);try{setQuote(await orderRequest("status",{checkout:cap}));setError("");}catch(e){setError(e instanceof Error?e.message:"No se pudo consultar.");}finally{setBusy(false);}}
  async function discard(){if(!quote || !quote.canPay && !["expired","cancelled"].includes(quote.status))return;setBusy(true);try{
    await fetch("/api/dolibarr/cancel",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({checkout:quote.checkout})}).then(async(r)=>{if(!r.ok)throw new Error("No se pudo liberar el pedido; consulte su estado.");});
    setQuote(null);sessionStorage.removeItem("sbx-active-checkout");sessionStorage.removeItem("sbx-quote-request");request.current=null;void refreshStock();
  }catch(e){setError(e instanceof Error?e.message:"No se pudo cancelar.");}finally{setBusy(false);}}
  const total=quote?quote.amountCents/100:subtotal;
  return <main className="min-h-screen bg-background text-foreground"><header className="border-b"><div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-6"><Link to="/" className="font-display text-2xl text-forest">Starbucks</Link><p className="flex items-center gap-2 text-xs"><Lock className="size-4"/>Pago real · Mercado Pago</p></div></header>
    <div className="mx-auto max-w-5xl px-5 py-10"><Link to="/" className="flex items-center gap-2 text-sm text-primary"><ArrowLeft className="size-4"/>Volver a la tienda</Link><h1 className="my-6 font-display text-4xl text-forest">Completa tu pedido</h1>
    {restoring?<p>Recuperando pedido…</p>:<div className="grid gap-8 lg:grid-cols-[1.2fr_1fr]"><div className="rounded-xl border bg-card p-6">
      {!quote && items.length>0 && <form onSubmit={prepare} className="space-y-5"><h2 className="text-xl font-semibold">Datos del comprador</h2><label className="block">Nombre<input required minLength={2} maxLength={100} autoComplete="name" className={inputClass} value={name} onChange={(e)=>setName(e.target.value)}/></label><label className="block">Correo para el comprobante<input required type="email" autoComplete="email" className={inputClass} value={email} onChange={(e)=>setEmail(e.target.value)}/></label>{locales.length>0&&<label className="block">Local (departamento)<select required className={inputClass} value={local} onChange={(e)=>{setLocal(e.target.value);try{localStorage.setItem("sbx-local",e.target.value);}catch{}}}><option value="" disabled>Elige tu local</option>{locales.map((l)=><option key={l.code} value={l.code}>{l.label}</option>)}</select></label>}<p className="text-sm text-muted-foreground">El local indica el departamento donde se atiende tu pedido. Al continuar confirmamos el precio y reservamos las unidades durante 15 minutos.</p><p className="text-sm">Yape admite compras entre S/ {payment?.minimum.toFixed(2)??"—"} y S/ {payment?.maximum.toFixed(2)??"—"} en esta caja.</p><Button type="submit" disabled={busy||stockStatus!=="connected"||!payment?.enabled}> {busy?"Verificando…":"Preparar pedido con Yape"}</Button></form>}
      {!quote && !items.length && <p>Tu carrito está vacío. Agrega un producto de la tienda.</p>}
      {quote && <><p className="mb-4 font-semibold">Pedido {quote.orderRef}</p><p className="mb-5 text-sm text-muted-foreground">{quote.name} · {quote.email}{quote.localLabel?` · Local: ${quote.localLabel}`:""}</p>
        {quote.canPay?<form onSubmit={pay} className="space-y-5"><h2 className="flex items-center gap-2 text-xl font-semibold"><Smartphone/>Pagar con Yape</h2><label className="block">Celular asociado a Yape<input required inputMode="numeric" autoComplete="tel-national" pattern="9[0-9]{8}" maxLength={9} className={inputClass} value={phone} onChange={(e)=>setPhone(e.target.value.replace(/\D/g,""))}/></label><label className="block">Código de Aprobar compras<input required type="password" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} className={inputClass} value={otp} onChange={(e)=>setOtp(e.target.value.replace(/\D/g,""))}/></label><p className="text-sm text-muted-foreground">Genera el código de compras por internet en Yape. Al pulsar Pagar se cobrará el importe indicado con dinero real.</p><Button type="submit" disabled={busy||!payment?.enabled}>{busy?"Verificando pago…":`Pagar S/ ${total.toFixed(2)} con Yape`}</Button></form>
        :<p role="status" className="rounded-lg bg-mint p-4">{quote.status==="expired"||quote.status==="cancelled"?"El pedido está vencido o cancelado. Prepara otro para continuar.":quote.status==="sync_failed"?"Pago aprobado; estamos sincronizando el inventario y el comprobante. No vuelva a pagar.":quote.status==="paid"?"Pago confirmado. Abriendo comprobante…":"Estamos verificando el pago con Mercado Pago. No vuelva a pagar."}</p>}
        <div className="mt-5 flex flex-wrap gap-3"><Button variant="outline" disabled={busy} onClick={()=>void consult()}><RefreshCw className="size-4"/>Consultar pedido</Button>{(quote.canPay||["expired","cancelled"].includes(quote.status))&&<Button variant="ghost" disabled={busy} onClick={()=>void discard()}>Cambiar carrito</Button>}</div>
      </>}
      {error&&<p role="alert" className="mt-6 rounded-lg border border-amber-400 bg-amber-50 p-4 text-sm text-stone-800">{error}</p>}
      {!quote&&sessionStorageSafeActive()&&<Button className="mt-4" variant="outline" onClick={()=>void consult()}>Consultar pedido anterior</Button>}
    </div><aside className="h-fit rounded-xl border bg-card p-6"><h2 className="mb-5 text-xl font-semibold">Tu compra</h2><div className="space-y-4">{quote?quote.items.map((i)=><p key={i.ref} className="flex justify-between gap-4"><span>{i.quantity} × {i.label}</span><span className="shrink-0">S/ {(i.total_cents/100).toFixed(2)}</span></p>):items.map((i)=><p key={i.id} className="flex justify-between gap-4"><span>{i.quantity} × {i.title}</span><span className="shrink-0">S/ {(i.price*i.quantity).toFixed(2)}</span></p>)}</div><p className="mt-6 flex justify-between border-t pt-5 text-xl font-bold"><span>Total</span><span>S/ {total.toFixed(2)}</span></p><p className="mt-3 text-xs text-muted-foreground">Incluye los impuestos registrados. El importe se verifica en el servidor. Comprobante interno académico.</p></aside></div>}
    </div></main>;
}
function sessionStorageSafeActive(){return typeof window!=="undefined"&&Boolean(sessionStorage.getItem("sbx-active-checkout"));}
