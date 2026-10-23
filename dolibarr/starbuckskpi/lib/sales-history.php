<?php
/** Read-only sales history. Synthetic documents are explicitly separated. */
function sb_render_sales_history($db, $entity, $year)
{
    $year = max(2000, min(2100, (int) $year));
    $prefix = MAIN_DB_PREFIX;
    $entity = (int) $entity;
    $start = $year.'-01-01';
    $end = ($year + 1).'-01-01';
    $where = "f.entity=".$entity." AND f.type=0 AND f.fk_statut>0 AND f.datef>='".$start."' AND f.datef<'".$end."'";
    $rows = sb_rows($db, "SELECT MONTH(f.datef) AS month_number, COUNT(*) AS all_count, SUM(f.total_ttc) AS all_amount, SUM(CASE WHEN f.import_key LIKE 'SBDEMO%' THEN 1 ELSE 0 END) AS synthetic_count, SUM(CASE WHEN f.import_key LIKE 'SBDEMO%' THEN f.total_ttc ELSE 0 END) AS synthetic_amount FROM ".$prefix."facture f WHERE ".$where." GROUP BY MONTH(f.datef)");
    if ($rows === null) {
        print '<p class="sb-warning">No se pudo consultar el historial de ventas.</p>';
        return;
    }
    $months = array('Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre');
    $series = array_fill(1, 12, array('all_count'=>0,'all_amount'=>0,'synthetic_count'=>0,'synthetic_amount'=>0));
    foreach ($rows as $row) $series[(int) $row->month_number] = (array) $row;
    $count = array_sum(array_column($series, 'synthetic_count'));
    $amount = array_sum(array_column($series, 'synthetic_amount'));
    $max = max(1, max(array_column($series, 'synthetic_count')));
    $top = sb_rows($db, "SELECT p.ref,p.label,SUM(d.qty) AS units,SUM(d.total_ttc) AS amount FROM ".$prefix."facturedet d JOIN ".$prefix."facture f ON f.rowid=d.fk_facture JOIN ".$prefix."product p ON p.rowid=d.fk_product WHERE ".$where." AND f.import_key LIKE 'SBDEMO%' GROUP BY p.rowid,p.ref,p.label ORDER BY units DESC,p.ref LIMIT 5");
    print '<section class="sb-card" style="margin-bottom:24px" aria-labelledby="sb-history-title">';
    print '<h3 id="sb-history-title">Ventas por mes · '.$year.'</h3>';
    print '<p class="sb-intro">Datos académicos guardados en Dolibarr. La serie SIM corresponde a compras generadas por script; no representa dinero recibido ni ventas reales de Starbucks. Las demás facturas pueden incluir otras pruebas.</p>';
    print '<form method="get" style="margin:12px 0"><input type="hidden" name="dashboard" value="2"><label>Año <input type="number" name="year" min="2000" max="2100" value="'.$year.'" style="width:90px"></label> <button type="submit" class="button">Consultar</button></form>';
    print '<style>.sb-history-summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:16px;padding:20px 0}.sb-history-summary strong{display:block;white-space:nowrap;color:#08754f;font-size:24px}.sb-history-summary span{display:block;margin-top:5px;color:#64756e;font-size:12px}</style><div class="sb-history-summary"><div><strong>'.(int) $count.'</strong><span>Compras SIM</span></div><div><strong>S/ '.number_format($amount,2).'</strong><span>Importe SIM</span></div><div><strong>S/ '.number_format($count ? $amount/$count : 0,2).'</strong><span>Ticket promedio SIM</span></div></div>';
    print '<div class="sb-chart"><strong>Compras simuladas por mes</strong>';
    foreach ($series as $number=>$row) {
        $width = round(100 * (int) $row['synthetic_count'] / $max,1);
        print '<div class="sb-bar-row"><div class="sb-bar-meta"><span>'.$months[$number-1].'</span><strong>'.(int) $row['synthetic_count'].' compras</strong></div><div class="sb-track"><span style="width:'.$width.'%"></span></div></div>';
    }
    print '</div><div style="overflow-x:auto;margin-top:16px"><table class="noborder centpercent"><caption style="text-align:left;padding:8px">Facturas validadas por fecha de documento · PEN</caption><thead><tr class="liste_titre"><th>Mes</th><th>Compras SIM</th><th>Importe SIM</th><th>Otras facturas</th><th>Importe otras</th></tr></thead><tbody>';
    foreach ($series as $number=>$row) {
        print '<tr class="oddeven"><td>'.$months[$number-1].'</td><td>'.(int) $row['synthetic_count'].'</td><td>S/ '.number_format((float) $row['synthetic_amount'],2).'</td><td>'.((int) $row['all_count']-(int) $row['synthetic_count']).'</td><td>S/ '.number_format((float) $row['all_amount']-(float) $row['synthetic_amount'],2).'</td></tr>';
    }
    print '</tbody></table></div>';
    print '<div class="sb-chart" style="margin-top:20px"><strong>Productos más vendidos · solo compras SIM</strong>';
    if ($top) foreach ($top as $row) {
        print '<div class="sb-bar-meta" style="margin-top:12px"><span>'.starbuckskpi_h($row->label).' <small>('.starbuckskpi_h($row->ref).')</small></span><strong>'.(int) $row->units.' u · S/ '.number_format((float) $row->amount,2).'</strong></div>';
    }
    print '</div><p class="sb-metric-source">Fuente: facturas y líneas nativas de Dolibarr. Lote SIM identificado por import_key SBDEMO*. No se suman pedidos, facturas y pagos como compras distintas.</p></section>';
}
