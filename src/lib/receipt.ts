import type { Order } from "./cart";
export async function downloadReceipt(order:Order) {
  const {jsPDF}=await import("jspdf");const pdf=new jsPDF({unit:"mm",format:"a4"});
  pdf.setFillColor(0,98,65);pdf.rect(0,0,210,34,"F");
  try{const r=await fetch("/starbucks-logo.png");const blob=await r.blob();const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(blob);});pdf.addImage(data,"PNG",17,6,22,22);}catch{}
  pdf.setTextColor(255,255,255);pdf.setFontSize(16);pdf.text("Starbucks - Proyecto academico",45,16);pdf.setFontSize(10);pdf.text("Comprobante interno de compra",45,25);
  pdf.setTextColor(30,55,45);pdf.setFontSize(10);let y=46;
  const lines=[`Pedido: ${order.number}`,`Factura interna: ${order.receiptNumber}`,`Fecha: ${new Date(order.issuedAt).toLocaleString("es-PE",{timeZone:"America/Lima"})}`,`Cliente: ${order.name}`,`Correo: ${order.email}`,`ID de pago Mercado Pago: ${order.paymentId}`];
  for(const line of lines){const wrapped=pdf.splitTextToSize(line,174) as string[];pdf.text(wrapped,18,y);y+=wrapped.length*5+2;}
  y+=7;pdf.setFont("helvetica","bold");pdf.text("Cant.",18,y);pdf.text("Producto",34,y);pdf.text("Importe",192,y,{align:"right"});y+=9;pdf.setFont("helvetica","normal");
  for(const item of order.items){const label=pdf.splitTextToSize(item.title,105) as string[];const h=Math.max(10,label.length*5+4);if(y+h>250){pdf.addPage();y=22;}pdf.text(String(item.quantity),18,y);pdf.text(label,34,y);pdf.text(`S/ ${(item.price*item.quantity).toFixed(2)}`,192,y,{align:"right"});y+=h;pdf.setDrawColor(215,225,220);pdf.line(18,y-4,192,y-4);}
  if(y>219){pdf.addPage();y=24;}y+=8;
  pdf.text(`Subtotal: S/ ${order.subtotal.toFixed(2)}`,192,y,{align:"right"});y+=7;pdf.text(`IGV registrado: S/ ${order.tax.toFixed(2)}`,192,y,{align:"right"});y+=10;pdf.setFont("helvetica","bold");pdf.setFontSize(14);pdf.text(`TOTAL PAGADO S/ ${order.total.toFixed(2)}`,192,y,{align:"right"});
  y+=16;pdf.setFont("helvetica","normal");pdf.setFontSize(8);pdf.text(pdf.splitTextToSize("Documento interno academico sin validez tributaria. No es una boleta electronica ni fue emitido o validado por SUNAT. Logo usado como referencia academica.",170),18,y);pdf.save(`comprobante-${order.receiptNumber}.pdf`);
}
