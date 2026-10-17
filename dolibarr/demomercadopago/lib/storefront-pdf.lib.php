<?php
function mp_web_pdf($db,$sale,string $path): void {
    require_once DOL_DOCUMENT_ROOT.'/includes/tecnickcom/tcpdf/tcpdf.php';
    $pdf=new TCPDF('P','mm','A4',true,'UTF-8',false);$pdf->setPrintHeader(false);$pdf->setPrintFooter(false);
    $pdf->SetMargins(18,18,18);$pdf->SetAutoPageBreak(true,20);$pdf->AddPage();
    $pdf->SetFillColor(0,98,65);$pdf->Rect(0,0,210,35,'F');$pdf->Image(__DIR__.'/../img/starbucks-logo.png',18,6,23,23);
    $pdf->SetTextColor(255,255,255);$pdf->SetFont('dejavusans','B',17);$pdf->SetXY(48,9);$pdf->Cell(140,9,'Starbucks · Proyecto académico');
    $pdf->SetFont('dejavusans','',9);$pdf->SetXY(48,21);$pdf->Cell(140,6,'Comprobante interno de compra web');$pdf->SetY(45);
    $web=mp_web_cart($db,(int)$sale->rowid);$pdf->SetTextColor(30,55,45);$pdf->SetFont('dejavusans','',10);
    $pdf->MultiCell(174,6,'Pedido: '.$sale->order_ref.'   |   Factura interna: '.$sale->invoice_ref."\nCliente: ".$web->buyer_name."\nCorreo: ".$sale->buyer_email."\nPago Yape verificado: ".$sale->charge_id,0,'L');$pdf->Ln(8);
    $html='<table cellpadding="7" border="1"><thead><tr style="background-color:#006241;color:#ffffff"><th width="12%">Cant.</th><th width="48%">Producto</th><th width="20%">P. unit.</th><th width="20%">Importe</th></tr></thead><tbody>';
    foreach(mp_sale_items($db,$sale) as $item)$html.='<tr><td>'.$item['quantity'].'</td><td>'.mp_h($item['label']).'<br><small>'.mp_h($item['ref']).'</small></td><td>S/ '.number_format($item['total_cents']/100/$item['quantity'],2).'</td><td>S/ '.number_format($item['total_cents']/100,2).'</td></tr>';
    $html.='</tbody></table>';$pdf->writeHTML($html);$pdf->Ln(7);
    $pdf->MultiCell(174,7,'Subtotal: S/ '.number_format($sale->invoice_subtotal,2)."\nIGV registrado: S/ ".number_format($sale->invoice_tax,2),0,'R');
    $pdf->SetFont('dejavusans','B',16);$pdf->SetTextColor(0,98,65);$pdf->Cell(174,12,'TOTAL PAGADO S/ '.number_format($sale->amount_cents/100,2),0,1,'R');$pdf->Ln(12);
    $pdf->SetFont('dejavusans','',9);$pdf->MultiCell(174,6,'Gracias por su compra. Documento interno académico sin validez tributaria. No es una boleta electrónica; no se ha emitido ni validado ante SUNAT. Logo usado como referencia académica.',0,'C');
    $pdf->Output($path,'F');
}
