type YapeSdk = { yape: (data: { phoneNumber: string; otp: string }) => { create: () => Promise<{ id?: string }> } };
declare global { interface Window { MercadoPago?: new (key: string, options: { locale: string }) => YapeSdk } }
let loading: Promise<void> | undefined;
export async function yapeToken(publicKey: string, phone: string, otp: string) {
  if (!window.MercadoPago) {
    loading ??= new Promise<void>((resolve, reject) => {
      const script = document.createElement("script"); script.src="https://sdk.mercadopago.com/js/v2";script.async=true;
      script.onload=()=>resolve();script.onerror=()=>{ loading=undefined;script.remove();reject(new Error("No se pudo cargar Mercado Pago.")); };document.head.appendChild(script);
    });
    await loading;
  }
  if (!window.MercadoPago) throw new Error("Mercado Pago no está disponible.");
  const token=await new window.MercadoPago(publicKey,{locale:"es-PE"}).yape({phoneNumber:phone,otp}).create();
  if (!token.id) throw new Error("Yape no pudo autorizar el código. Genere uno nuevo en Aprobar compras.");
  return token.id;
}
