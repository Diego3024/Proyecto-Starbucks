<?php
require_once DOL_DOCUMENT_ROOT.'/commande/class/commande.class.php';
require_once DOL_DOCUMENT_ROOT.'/product/class/product.class.php';
require_once DOL_DOCUMENT_ROOT.'/product/stock/class/mouvementstock.class.php';
require_once DOL_DOCUMENT_ROOT.'/core/lib/files.lib.php';
require_once DOL_DOCUMENT_ROOT.'/core/lib/security.lib.php';

function mp_h($value)
{
    return htmlspecialchars((string) $value, ENT_QUOTES, 'UTF-8');
}

function mp_sale($db, $id)
{
    $sql = 'SELECT s.*, c.ref AS order_ref, p.ref AS product_ref, p.label AS product_label, '
        .'e.ref AS warehouse_ref, t.nom AS customer_name, f.ref AS invoice_ref, f.total_ht AS invoice_subtotal, f.total_tva AS invoice_tax, f.total_ttc AS invoice_total '
        .'FROM '.MAIN_DB_PREFIX.'demomercadopago_sale s '
        .'JOIN '.MAIN_DB_PREFIX.'commande c ON c.rowid=s.fk_commande '
        .'JOIN '.MAIN_DB_PREFIX.'product p ON p.rowid=s.fk_product '
        .'JOIN '.MAIN_DB_PREFIX.'entrepot e ON e.rowid=s.fk_entrepot '
        .'JOIN '.MAIN_DB_PREFIX.'societe t ON t.rowid=s.fk_soc '
        .'LEFT JOIN '.MAIN_DB_PREFIX.'facture f ON f.rowid=s.fk_facture AND f.entity=s.entity '
        .'WHERE s.rowid='.(int) $id.' AND s.entity='.(int) $GLOBALS['conf']->entity;
    $res = $db->query($sql);
    return $res ? $db->fetch_object($res) : null;
}

function mp_stock($db, $productId, $warehouseId, $lock = false)
{
    $sql = 'SELECT reel FROM '.MAIN_DB_PREFIX.'product_stock WHERE fk_product='.(int) $productId
        .' AND fk_entrepot='.(int) $warehouseId.($lock ? ' FOR UPDATE' : '');
    $res = $db->query($sql);
    if (!$res) {
        throw new RuntimeException($db->lasterror());
    }
    $row = $db->fetch_object($res);
    return $row ? (float) $row->reel : 0.0;
}

function mp_create_sale($db, $user, $productId, $warehouseId, $customerId, $qty)
{
    $qty = (int) $qty;
    if ($qty < 1 || $qty > 10) {
        throw new RuntimeException('La cantidad debe estar entre 1 y 10.');
    }
    $product = new Product($db);
    if ($product->fetch((int) $productId) <= 0 || (int)$product->entity !== (int)$GLOBALS['conf']->entity || (int) $product->status !== 1 || (int) $product->type !== 0) {
        throw new RuntimeException('Seleccione un producto físico en venta.');
    }
    $available = mp_stock($db, $productId, $warehouseId);
    if ($available < $qty) {
        throw new RuntimeException('Stock insuficiente: '.$available.' disponibles.');
    }
    $customerSql = 'SELECT rowid FROM '.MAIN_DB_PREFIX.'societe WHERE rowid='.(int) $customerId
        .' AND entity='.(int) $GLOBALS['conf']->entity.' AND client IN (1,3)';
    $customerResult = $db->query($customerSql);
    if (!$customerResult || !$db->fetch_object($customerResult)) {
        throw new RuntimeException('Seleccione un cliente válido.');
    }
    $price = (float) $product->price;
    $amountCents = (int) round($price * $qty * 100);
    if ($amountCents < 100 || $amountCents > 200000) {
        throw new RuntimeException('Monto fuera del rango de demostración.');
    }
    mp_valid_warehouse($db, $warehouseId);
    if (!empty($product->status_batch)) throw new RuntimeException('Esta caja acepta productos sin gestión por lotes.');
    $db->begin();
    try {
        $order = new Commande($db);
        $order->socid = (int) $customerId;
        $order->date = dol_now();
        $order->date_commande = dol_now();
        $order->source = 0;
        $order->note_private = 'Pedido académico de prueba: Mercado Pago/Yape. Documento final sin validez tributaria.';
        $orderId = $order->create($user);
        if ($orderId <= 0) {
            throw new RuntimeException('No se creó el pedido: '.$order->error);
        }
        $lineId = $order->addline($product->label, $price, $qty, (float) $product->tva_tx, 0, 0, (int) $productId);
        if ($lineId <= 0) {
            throw new RuntimeException('No se añadió el producto: '.$order->error);
        }
        $order->fetch($orderId);
        $amountCents = (int) round($order->total_ttc * 100);
        $sql = 'INSERT INTO '.MAIN_DB_PREFIX.'demomercadopago_sale '
            .'(entity,fk_commande,fk_product,fk_entrepot,fk_soc,qty,amount_cents,status,datec) VALUES ('
            .(int) $GLOBALS['conf']->entity.','.(int) $orderId.','.(int) $productId.','.(int) $warehouseId.','
            .(int) $customerId.','.$qty.','.$amountCents.',\'pending\',\''.$db->idate(dol_now()).'\')';
        if (!$db->query($sql)) {
            throw new RuntimeException($db->lasterror());
        }
        $saleId = (int) $db->last_insert_id(MAIN_DB_PREFIX.'demomercadopago_sale');
        $db->commit();
        return $saleId;
    } catch (Throwable $e) {
        $db->rollback();
        throw $e;
    }
}

function mp_make_pdf($sale, $receiptPath)
{
    require_once DOL_DOCUMENT_ROOT.'/includes/tecnickcom/tcpdf/tcpdf.php';
    $pdf = new TCPDF('P', 'mm', 'A4', true, 'UTF-8', false);
    $pdf->SetCreator('Dolibarr - Proyecto academico');
    $pdf->SetAuthor('Cafeteria Demo');
    $pdf->SetTitle('Comprobante interno '.$sale->order_ref);
    $pdf->setPrintHeader(false);
    $pdf->setPrintFooter(false);
    $pdf->SetMargins(16, 14, 16);
    $pdf->SetAutoPageBreak(false);
    $pdf->AddPage();

    $green = [0, 98, 65];
    $deepGreen = [0, 62, 43];
    $ink = [37, 61, 52];
    $muted = [103, 121, 112];
    $lightGreen = [241, 246, 243];
    $line = [210, 222, 215];
    $left = 16;
    $right = 194;
    $contentWidth = $right - $left;

    $pdf->SetTextColor($ink[0], $ink[1], $ink[2]);
    $pdf->SetDrawColor($line[0], $line[1], $line[2]);
    $pdf->SetLineWidth(0.25);
    $pdf->SetFillColor($green[0], $green[1], $green[2]);
    $pdf->Rect(0, 0, 210, 2.5, 'F');

    $logoPath = dirname(__DIR__).'/img/starbucks-logo.png';
    if (is_readable($logoPath)) {
        $pdf->Image($logoPath, 16, 17, 26, 25, 'PNG');
    } else {
        $pdf->SetFillColor($deepGreen[0], $deepGreen[1], $deepGreen[2]);
        $pdf->Circle(29, 29.5, 12, 0, 360, 'F');
        $pdf->SetTextColor(255, 255, 255);
        $pdf->SetFont('dejavusans', 'B', 13);
        $pdf->SetXY(17, 23.5);
        $pdf->Cell(24, 10, 'S', 0, 0, 'C');
    }

    $pdf->SetTextColor($green[0], $green[1], $green[2]);
    $pdf->SetFont('dejavusans', 'B', 7);
    $pdf->SetXY(45, 16);
    $pdf->Cell(66, 5, 'CAFÉ · COMUNIDAD · EXPERIENCIA', 0, 1);
    $pdf->SetTextColor($ink[0], $ink[1], $ink[2]);
    $pdf->SetFont('dejavusans', 'B', 17);
    $pdf->SetXY(45, 21);
    $pdf->Cell(68, 9, 'CAFETERÍA DEMO', 0, 1);
    $pdf->SetTextColor($muted[0], $muted[1], $muted[2]);
    $pdf->SetFont('dejavusans', '', 8);
    $pdf->SetXY(45, 31);
    $pdf->MultiCell(66, 4.5, "Proyecto académico universitario\nVenta de productos y bebidas", 0, 'L');

    $boxX = 116;
    $boxY = 15;
    $boxW = 78;
    $pdf->SetDrawColor($green[0], $green[1], $green[2]);
    $pdf->Rect($boxX, $boxY, $boxW, 29);
    $pdf->SetFillColor($green[0], $green[1], $green[2]);
    $pdf->Rect($boxX, $boxY, $boxW, 8, 'F');
    $pdf->SetTextColor(255, 255, 255);
    $pdf->SetFont('dejavusans', 'B', 8);
    $pdf->SetXY($boxX + 2, $boxY + 1.5);
    $pdf->Cell($boxW - 4, 5, 'COMPROBANTE DE PAGO', 0, 0, 'C');
    $pdf->SetTextColor($muted[0], $muted[1], $muted[2]);
    $pdf->SetFont('dejavusans', '', 7);
    $pdf->SetXY($boxX + 2, $boxY + 10);
    $pdf->Cell($boxW - 4, 4, 'INTERNO ACADÉMICO', 0, 0, 'C');
    $pdf->SetTextColor($ink[0], $ink[1], $ink[2]);
    $pdf->SetFont('dejavusans', 'B', 11);
    $pdf->SetXY($boxX + 2, $boxY + 16);
    $pdf->Cell($boxW - 4, 7, 'CI01-'.str_pad((string) $sale->rowid, 8, '0', STR_PAD_LEFT), 0, 0, 'C');

    $pdf->SetDrawColor($green[0], $green[1], $green[2]);
    $pdf->SetLineWidth(0.55);
    $pdf->Line($left, 49, $right, 49);
    $pdf->SetLineWidth(0.25);

    $paidAtTimestamp = $GLOBALS['db']->jdate($sale->date_paid);
    if (!$paidAtTimestamp) {
        $paidAtTimestamp = strtotime((string) $sale->date_paid);
    }
    $paidAt = (new DateTimeImmutable('@'.(int) $paidAtTimestamp))
        ->setTimezone(new DateTimeZone('America/Lima'))
        ->format('d/m/Y · H:i');
    $meta = [
        ['FECHA DE EMISIÓN', $paidAt.' (Lima)', 56],
        ['PEDIDO', (string) $sale->order_ref, 45],
        ['MONEDA', 'Soles (PEN)', 36],
        ['CONDICIÓN', 'Contado', 41],
    ];
    $metaX = $left;
    foreach ($meta as $item) {
        $pdf->SetTextColor($muted[0], $muted[1], $muted[2]);
        $pdf->SetFont('dejavusans', '', 6.5);
        $pdf->SetXY($metaX, 53);
        $pdf->Cell($item[2], 4, $item[0], 0, 0, 'L');
        $pdf->SetTextColor($ink[0], $ink[1], $ink[2]);
        $pdf->SetFont('dejavusans', 'B', 8);
        $pdf->SetXY($metaX, 59);
        $pdf->Cell($item[2], 5, $item[1], 0, 0, 'L');
        $metaX += $item[2];
    }

    $customer = html_entity_decode((string) $sale->customer_name, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    if ($customer === '') {
        $customer = 'Cliente no especificado';
    }
    $pdf->SetFillColor($lightGreen[0], $lightGreen[1], $lightGreen[2]);
    $pdf->Rect($left, 72, $contentWidth, 25, 'F');
    $pdf->SetFillColor($green[0], $green[1], $green[2]);
    $pdf->Rect($left, 72, 1.2, 25, 'F');
    $pdf->SetTextColor($green[0], $green[1], $green[2]);
    $pdf->SetFont('dejavusans', 'B', 7);
    $pdf->SetXY($left + 6, 75);
    $pdf->Cell($contentWidth - 10, 4, 'DATOS DEL CLIENTE', 0, 1);
    $pdf->SetTextColor($ink[0], $ink[1], $ink[2]);
    $pdf->SetFont('dejavusans', 'B', 10);
    $pdf->SetXY($left + 6, 81);
    $pdf->Cell($contentWidth - 10, 5, $customer, 0, 1);
    if (!empty($sale->buyer_email)) {
        $pdf->SetTextColor($muted[0], $muted[1], $muted[2]);
        $pdf->SetFont('dejavusans', '', 8);
        $pdf->SetXY($left + 6, 88);
        $pdf->Cell($contentWidth - 10, 4, (string) $sale->buyer_email, 0, 1);
    }

    $pdf->SetFillColor($green[0], $green[1], $green[2]);
    $pdf->Circle($left + 4, 109, 4.2, 0, 360, 'F');
    $pdf->SetTextColor(255, 255, 255);
    $pdf->SetFont('dejavusans', 'B', 6.5);
    $pdf->SetXY($left, 106.4);
    $pdf->Cell(8, 5, '01', 0, 0, 'C');
    $pdf->SetTextColor($ink[0], $ink[1], $ink[2]);
    $pdf->SetFont('dejavusans', 'B', 12);
    $pdf->SetXY($left + 10, 104.2);
    $pdf->Cell(100, 9, 'Detalle del consumo', 0, 1);

    $tableX = $left;
    $tableY = 117;
    $qtyW = 22;
    $descW = 84;
    $unitW = 36;
    $amountW = $contentWidth - $qtyW - $descW - $unitW;
    $headerH = 10;
    $pdf->SetFillColor($green[0], $green[1], $green[2]);
    $pdf->SetDrawColor(255, 255, 255);
    $pdf->SetTextColor(255, 255, 255);
    $pdf->SetFont('dejavusans', 'B', 7);
    $pdf->SetXY($tableX, $tableY);
    $pdf->Cell($qtyW, $headerH, 'CANT.', 1, 0, 'C', true);
    $pdf->Cell($descW, $headerH, 'PRODUCTO / DESCRIPCIÓN', 1, 0, 'L', true);
    $pdf->Cell($unitW, $headerH, 'P. UNITARIO', 1, 0, 'R', true);
    $pdf->Cell($amountW, $headerH, 'IMPORTE', 1, 1, 'R', true);

    $productLabel = html_entity_decode((string) $sale->product_label, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $productRef = trim((string) $sale->product_ref);
    $qty = (float) $sale->qty;
    $total = (float) $sale->amount_cents / 100;
    $unit = $qty > 0 ? $total / $qty : $total;
    $descLines = max(1, $pdf->getNumLines($productLabel, $descW - 8));
    $rowH = max(20, 10 + ($descLines * 5));
    $rowY = $tableY + $headerH;
    $pdf->SetFillColor(255, 255, 255);
    $pdf->SetDrawColor($line[0], $line[1], $line[2]);
    $pdf->Rect($tableX, $rowY, $contentWidth, $rowH, 'F');
    $pdf->Line($tableX, $rowY + $rowH, $right, $rowY + $rowH);
    $pdf->Line($tableX + $qtyW, $rowY, $tableX + $qtyW, $rowY + $rowH);
    $pdf->Line($tableX + $qtyW + $descW, $rowY, $tableX + $qtyW + $descW, $rowY + $rowH);
    $pdf->Line($tableX + $qtyW + $descW + $unitW, $rowY, $tableX + $qtyW + $descW + $unitW, $rowY + $rowH);
    $pdf->SetTextColor($ink[0], $ink[1], $ink[2]);
    $pdf->SetFont('dejavusans', '', 9);
    $pdf->SetXY($tableX, $rowY + 4);
    $pdf->Cell($qtyW, 6, rtrim(rtrim(number_format($qty, 2, '.', ''), '0'), '.'), 0, 0, 'C');
    $pdf->SetXY($tableX + $qtyW + 4, $rowY + 2.5);
    $pdf->MultiCell($descW - 8, 5, $productLabel, 0, 'L', false, 1);
    if ($productRef !== '') {
        $pdf->SetTextColor($muted[0], $muted[1], $muted[2]);
        $pdf->SetFont('dejavusans', '', 6.5);
        $pdf->SetXY($tableX + $qtyW + 4, $rowY + 5 + ($descLines * 5));
        $pdf->Cell($descW - 8, 4, 'Código: '.$productRef, 0, 0, 'L');
    }
    $pdf->SetTextColor($ink[0], $ink[1], $ink[2]);
    $pdf->SetFont('dejavusans', '', 9);
    $pdf->SetXY($tableX + $qtyW + $descW, $rowY + 4);
    $pdf->Cell($unitW, 6, 'S/ '.number_format($unit, 2), 0, 0, 'R');
    $pdf->SetXY($tableX + $qtyW + $descW + $unitW, $rowY + 4);
    $pdf->Cell($amountW - 3, 6, 'S/ '.number_format($total, 2), 0, 0, 'R');

    $contentEnd = $rowY + $rowH;
    $pdf->SetTextColor($muted[0], $muted[1], $muted[2]);
    $pdf->SetFont('dejavusans', '', 7);
    $pdf->SetXY($left, $contentEnd + 4);
    $pdf->Cell($contentWidth, 4, 'Los precios unitarios e importes incluyen los impuestos registrados en Dolibarr.', 0, 1);

    $live = isset($sale->environment) && $sale->environment === 'production';
    $simulated = strpos((string) $sale->charge_id, 'SIM-') === 0;
    $paymentMethod = $simulated ? 'Simulación local' : ($live ? 'Yape · Mercado Pago' : 'Yape · Mercado Pago TEST');
    $paymentStatus = $simulated ? 'Simulado, sin dinero real' : ($live ? 'Pagado y confirmado por API' : 'Prueba, sin dinero real');
    $paymentY = max(166, $contentEnd + 17);

    $pdf->SetTextColor($green[0], $green[1], $green[2]);
    $pdf->SetFont('dejavusans', 'B', 7);
    $pdf->SetXY($left, $paymentY);
    $pdf->Cell(82, 4, 'FORMA DE PAGO', 0, 1);
    $pdf->SetTextColor($ink[0], $ink[1], $ink[2]);
    $pdf->SetFont('dejavusans', 'B', 11);
    $pdf->SetXY($left, $paymentY + 7);
    $pdf->Cell(82, 7, $paymentMethod, 0, 1);
    $pdf->SetFillColor($live ? 230 : 245, $live ? 243 : 241, $live ? 236 : 231);
    $pdf->SetTextColor($live ? $green[0] : $muted[0], $live ? $green[1] : $muted[1], $live ? $green[2] : $muted[2]);
    $pdf->SetFont('dejavusans', 'B', 7);
    $pdf->SetXY($left, $paymentY + 16);
    $pdf->Cell(70, 7, $paymentStatus, 0, 0, 'C', true);
    $pdf->SetTextColor($muted[0], $muted[1], $muted[2]);
    $pdf->SetFont('dejavusans', 'B', 6.5);
    $pdf->SetXY($left, $paymentY + 27);
    $pdf->Cell(82, 4, 'N.º DE OPERACIÓN', 0, 1);
    $pdf->SetTextColor($ink[0], $ink[1], $ink[2]);
    $pdf->SetFont('dejavusans', '', 7);
    $pdf->SetXY($left, $paymentY + 32);
    $pdf->MultiCell(82, 4, (string) ($sale->charge_id ?: 'Sin referencia'), 0, 'L');

    $summaryX = 108;
    $summaryW = $right - $summaryX;
    $hasBreakdown = isset($sale->invoice_subtotal, $sale->invoice_tax, $sale->invoice_total)
        && abs((float) $sale->invoice_total - $total) < 0.005
        && abs((float) $sale->invoice_subtotal + (float) $sale->invoice_tax - $total) < 0.005;
    $summaryY = $paymentY + 1;
    if ($hasBreakdown) {
        foreach ([['Subtotal', (float) $sale->invoice_subtotal], ['IGV registrado', (float) $sale->invoice_tax]] as $index => $row) {
            $pdf->SetTextColor($ink[0], $ink[1], $ink[2]);
            $pdf->SetFont('dejavusans', '', 9);
            $pdf->SetXY($summaryX + 3, $summaryY + ($index * 9));
            $pdf->Cell(48, 7, $row[0], 0, 0, 'L');
            $pdf->SetFont('dejavusans', 'B', 9);
            $pdf->SetXY($summaryX + 51, $summaryY + ($index * 9));
            $pdf->Cell($summaryW - 54, 7, 'S/ '.number_format($row[1], 2), 0, 0, 'R');
            $pdf->SetDrawColor($line[0], $line[1], $line[2]);
            $pdf->Line($summaryX + 3, $summaryY + 8 + ($index * 9), $right, $summaryY + 8 + ($index * 9));
        }
    } else {
        $pdf->SetTextColor($ink[0], $ink[1], $ink[2]);
        $pdf->SetFont('dejavusans', '', 9);
        $pdf->SetXY($summaryX + 3, $summaryY + 2);
        $pdf->Cell(48, 7, 'Importe', 0, 0, 'L');
        $pdf->SetFont('dejavusans', 'B', 9);
        $pdf->SetXY($summaryX + 51, $summaryY + 2);
        $pdf->Cell($summaryW - 54, 7, 'S/ '.number_format($total, 2), 0, 0, 'R');
    }
    $totalBoxY = $summaryY + ($hasBreakdown ? 20 : 13);
    $pdf->SetFillColor($deepGreen[0], $deepGreen[1], $deepGreen[2]);
    $pdf->RoundedRect($summaryX, $totalBoxY, $summaryW, 16, 1.5, '1111', 'F');
    $pdf->SetTextColor(255, 255, 255);
    $pdf->SetFont('dejavusans', 'B', 8);
    $pdf->SetXY($summaryX + 4, $totalBoxY + 4);
    $pdf->Cell(37, 8, 'TOTAL PAGADO', 0, 0, 'L');
    $pdf->SetFont('dejavusans', 'B', 15);
    $pdf->SetXY($summaryX + 40, $totalBoxY + 3);
    $pdf->Cell($summaryW - 44, 10, 'S/ '.number_format($total, 2), 0, 0, 'R');

    $footerY = max(228, $paymentY + 44, $totalBoxY + 24);
    $pdf->SetDrawColor($line[0], $line[1], $line[2]);
    $pdf->Line($left, $footerY, $right, $footerY);
    $pdf->SetTextColor($green[0], $green[1], $green[2]);
    $pdf->SetFont('dejavusans', 'B', 14);
    $pdf->SetXY($left, $footerY + 8);
    $pdf->Cell($contentWidth, 8, 'Gracias por su compra', 0, 0, 'C');
    $pdf->SetTextColor($muted[0], $muted[1], $muted[2]);
    $pdf->SetFont('dejavusans', '', 8);
    $pdf->SetXY($left, $footerY + 18);
    $pdf->Cell($contentWidth, 5, 'Un buen café siempre es un buen comienzo.', 0, 0, 'C');

    $disclaimerY = 260;
    $pdf->SetDrawColor($line[0], $line[1], $line[2]);
    $pdf->Line($left, $disclaimerY - 5, $right, $disclaimerY - 5);
    $pdf->SetTextColor($muted[0], $muted[1], $muted[2]);
    $pdf->SetFont('dejavusans', 'B', 6.5);
    $pdf->SetXY($left, $disclaimerY);
    $pdf->Cell($contentWidth, 4, 'DOCUMENTO INTERNO ACADÉMICO', 0, 1, 'C');
    $pdf->SetFont('dejavusans', '', 7);
    $pdf->SetXY($left + 10, $disclaimerY + 6);
    $pdf->MultiCell($contentWidth - 20, 4, 'No es una boleta de venta electrónica. Sin validez tributaria; no emitido ni validado por SUNAT. El logo Starbucks se usa solo como referencia académica.', 0, 'C');
    $pdf->SetDrawColor($line[0], $line[1], $line[2]);
    $pdf->Line($left, 281, $right, 281);
    $pdf->SetTextColor($muted[0], $muted[1], $muted[2]);
    $pdf->SetFont('dejavusans', '', 6);
    $pdf->SetXY($left, 284);
    $pdf->Cell($contentWidth - 20, 4, 'CAFETERÍA DEMO · PROYECTO UNIVERSITARIO', 0, 0, 'L');
    $pdf->SetXY($right - 20, 284);
    $pdf->Cell(20, 4, $pdf->PageNo().' / 1', 0, 0, 'R');
    $pdf->Output($receiptPath,'F');
}
