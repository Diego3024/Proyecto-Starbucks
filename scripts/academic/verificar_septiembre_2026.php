<?php
/** Independent, read-only reconciliation of the September academic cohort. */
if(PHP_SAPI!=='cli'){http_response_code(403);exit;}
$htdocs=realpath($argv[1]??'');$target=$argv[2]??'';
if(!$htdocs||!preg_match('/^[a-zA-Z0-9_]+$/D',$target))exit(2);
define('NOLOGIN',1);define('NOSESSION',1);define('NOCSRFCHECK',1);define('NOTOKENRENEWAL',1);
$_SERVER['REMOTE_ADDR']='127.0.0.1';$_SERVER['HTTP_HOST']='localhost';
require $htdocs.'/main.inc.php';
$credentials=(static function($path){require $path;return [$dolibarr_main_db_type,$dolibarr_main_db_host,$dolibarr_main_db_user,$dolibarr_main_db_pass,$dolibarr_main_db_port??3306];})($htdocs.'/conf/conf.php');
$db=getDoliDBInstance($credentials[0],$credentials[1],$credentials[2],$credentials[3],$target,$credentials[4]);unset($credentials);
function vr($sql){global $db;$res=$db->query($sql);if(!$res)throw new RuntimeException($db->lasterror());$out=[];while($o=$db->fetch_object($res))$out[]=(array)$o;return $out;}
function vo($sql){return vr($sql)[0]??[];}
function checkJan($label,$sql){$r=vo($sql);if((int)($r['n']??-1)!==0)throw new RuntimeException($label.': '.json_encode($r));echo 'PASS '.$label."\n";}
$p=MAIN_DB_PREFIX;$tag="'SBSEP2026V1'";
try{
 if(vo('SELECT DATABASE() n')['n']!==$target)throw new RuntimeException('Base equivocada');
 if((vo('SELECT status FROM sb_academic_load WHERE code='.$tag)['status']??'')!=='complete')throw new RuntimeException('Falta certificado de carga');
 foreach([['facture','facturedet','fk_facture','total_tva'],['commande','commandedet','fk_commande','total_tva'],['commande_fournisseur','commande_fournisseurdet','fk_commande','total_tva'],['facture_fourn','facture_fourn_det','fk_facture_fourn','tva']]as[$h,$d,$fk,$vat]){
  checkJan('Importes '.$h,"SELECT COUNT(*) n FROM {$p}$h h LEFT JOIN (SELECT $fk fk,SUM(total_ht) ht,SUM($vat) vat,SUM(total_ttc) ttc FROM {$p}$d GROUP BY $fk) d ON d.fk=h.rowid WHERE h.import_key=$tag AND (d.fk IS NULL OR ABS(h.total_ht-d.ht)>.005 OR ABS(h.total_tva-d.vat)>.005 OR ABS(h.total_ttc-d.ttc)>.005 OR ABS(h.total_ht+h.total_tva-h.total_ttc)>.005)");
 }
 checkJan('Cobros y estado de factura',"SELECT COUNT(*) n FROM {$p}facture f LEFT JOIN (SELECT fk_facture,SUM(amount) amount FROM {$p}paiement_facture GROUP BY fk_facture) pf ON pf.fk_facture=f.rowid WHERE f.import_key=$tag AND ((f.paye=1 AND ABS(f.total_ttc-COALESCE(pf.amount,0))>.005) OR (f.paye=0 AND COALESCE(pf.amount,0)<>0) OR f.fk_statut<>IF(f.paye=1,2,1))");
 checkJan('Clientes y catálogo existentes',"SELECT COUNT(*) n FROM {$p}facture f JOIN {$p}facturedet d ON d.fk_facture=f.rowid LEFT JOIN {$p}product pr ON pr.rowid=d.fk_product LEFT JOIN {$p}societe s ON s.rowid=f.fk_soc WHERE f.import_key=$tag AND (pr.entity<>f.entity OR s.entity<>f.entity OR pr.rowid IS NULL OR s.rowid IS NULL OR pr.tosell<>1 OR pr.ref='PRUEBA-YAPE-1SOL')");
 checkJan('Recepciones no exceden compras',"SELECT COUNT(*) n FROM {$p}commande_fournisseurdet l JOIN {$p}commande_fournisseur o ON o.rowid=l.fk_commande LEFT JOIN (SELECT fk_elementdet,SUM(qty) qty FROM {$p}receptiondet_batch GROUP BY fk_elementdet) r ON r.fk_elementdet=l.rowid WHERE o.import_key=$tag AND COALESCE(r.qty,0)>l.qty");
 checkJan('Estado de compras y recepción',"SELECT COUNT(*) n FROM {$p}commande_fournisseur o JOIN (SELECT fk_commande,SUM(qty) qty FROM {$p}commande_fournisseurdet GROUP BY fk_commande) l ON l.fk_commande=o.rowid LEFT JOIN (SELECT fk_element,SUM(qty) qty FROM {$p}receptiondet_batch GROUP BY fk_element) r ON r.fk_element=o.rowid WHERE o.import_key=$tag AND o.fk_statut<>CASE WHEN COALESCE(r.qty,0)>=l.qty THEN 5 WHEN COALESCE(r.qty,0)>0 THEN 4 ELSE 3 END");
 checkJan('Expediciones no exceden pedidos',"SELECT COUNT(*) n FROM {$p}commandedet l JOIN {$p}commande o ON o.rowid=l.fk_commande LEFT JOIN (SELECT fk_elementdet,SUM(qty) qty FROM {$p}expeditiondet GROUP BY fk_elementdet) e ON e.fk_elementdet=l.rowid WHERE o.import_key=$tag AND COALESCE(e.qty,0)>l.qty");
 checkJan('Existencias no negativas',"SELECT COUNT(*) n FROM {$p}product_stock WHERE reel<0");
 checkJan('Existencias y kárdex septiembre',"SELECT COUNT(*) n FROM (SELECT fk_product,fk_entrepot,SUM(value) qty FROM {$p}stock_mouvement WHERE (label LIKE 'SBJAN2026V1%' OR label LIKE 'SBFEB2026V1%' OR label LIKE 'SBMAR2026V1%' OR label LIKE 'SBAPR2026V1%' OR label LIKE 'SBMAY2026V1%' OR label LIKE 'SBJUN2026V1%' OR label LIKE 'SBJUL2026V1%' OR label LIKE 'SBAUG2026V1%' OR label LIKE 'SBSEP2026V1%') GROUP BY fk_product,fk_entrepot) m LEFT JOIN {$p}product_stock ps ON ps.fk_product=m.fk_product AND ps.fk_entrepot=m.fk_entrepot WHERE ps.rowid IS NULL OR ABS(ps.reel-m.qty)>.000001");
 checkJan('Saldos acumulados de productos',"SELECT COUNT(*) n FROM {$p}product pr JOIN (SELECT fk_product,SUM(reel) qty FROM {$p}product_stock GROUP BY fk_product) ps ON ps.fk_product=pr.rowid WHERE pr.entity=1 AND ABS(COALESCE(pr.stock,0)-ps.qty)>.000001");
 checkJan('Inventarios regulados',"SELECT COUNT(*) n FROM {$p}inventorydet d JOIN {$p}inventory i ON i.rowid=d.fk_inventory LEFT JOIN {$p}stock_mouvement m ON m.rowid=d.fk_movement WHERE i.import_key=$tag AND (ABS(d.qty_view-d.qty_stock-d.qty_regulated)>.000001 OR (d.qty_regulated<>0 AND (m.rowid IS NULL OR m.value<>d.qty_regulated OR m.fk_product<>d.fk_product OR m.fk_entrepot<>d.fk_warehouse)))");
 checkJan('Último conteo y saldo septiembre',"SELECT COUNT(*) n FROM {$p}inventorydet d JOIN {$p}inventory i ON i.rowid=d.fk_inventory LEFT JOIN {$p}product_stock ps ON ps.fk_product=d.fk_product AND ps.fk_entrepot=d.fk_warehouse WHERE i.import_key=$tag AND DATE(i.date_inventory)='2026-09-30' AND (ps.rowid IS NULL OR ps.reel<>d.qty_view)");
 checkJan('Incidencias y resolución',"SELECT COUNT(*) n FROM {$p}ticket WHERE import_key=$tag AND ((fk_statut=8 AND (date_close IS NULL OR date_close<datec OR date_close>='2026-10-01')) OR (fk_statut<>8 AND date_close IS NOT NULL))");
 foreach(['facture'=>'datef','commande'=>'date_commande','commande_fournisseur'=>'date_creation','reception'=>'date_reception','facture_fourn'=>'datef','inventory'=>'date_inventory','ticket'=>'datec','expedition'=>'date_creation']as$t=>$date)checkJan('Fechas septiembre '.$t,"SELECT COUNT(*) n FROM {$p}$t WHERE import_key=$tag AND ($date<'2026-09-01' OR $date>='2026-10-01' OR $date IS NULL)");
 checkJan('Distribución de ventas 30 días',"SELECT ABS(COUNT(*)-30) n FROM (SELECT DATE(datef) FROM {$p}facture WHERE import_key=$tag GROUP BY DATE(datef)) a");
 checkJan('Mapeo de las seis sedes',"SELECT COUNT(*) n FROM {$p}facture f LEFT JOIN sbpe_venta v ON v.fk_facture=f.rowid LEFT JOIN sbpe_sede s ON s.id=v.sede_id WHERE f.import_key=$tag AND (s.id IS NULL OR s.entity<>f.entity)");
 // Core object readers must recognize the resulting records and their line collections.
 $native=[['compta/facture/class/facture.class.php','Facture','facture'],['commande/class/commande.class.php','Commande','commande'],['fourn/class/fournisseur.commande.class.php','CommandeFournisseur','commande_fournisseur'],['fourn/class/fournisseur.facture.class.php','FactureFournisseur','facture_fourn'],['expedition/class/expedition.class.php','Expedition','expedition'],['reception/class/reception.class.php','Reception','reception'],['product/inventory/class/inventory.class.php','Inventory','inventory'],['ticket/class/ticket.class.php','Ticket','ticket']];
 $samples=[];
 foreach($native as[$path,$class,$table]){require_once $htdocs.'/'.$path;$id=(int)vo("SELECT MIN(rowid) id FROM {$p}$table WHERE import_key=$tag")['id'];$obj=new $class($db);if($obj->fetch($id)<=0)throw new RuntimeException('No se puede abrir '.$class);if(in_array($table,['facture','commande','commande_fournisseur','facture_fourn','expedition','reception'])&&!count($obj->lines))throw new RuntimeException('Sin líneas '.$class);$samples[$table]=['id'=>$id,'ref'=>$obj->ref];echo 'PASS Objeto nativo '.$class."\n";}
 $portal=$argv[3]??($htdocs.'/custom/starbuckskpi/lib/portal-datos.php');
 if(is_file($portal)){
  require_once $portal;$report=sb_portal_dataset($db,1,'direccion');$jan=array_values(array_filter($report['payload']['sales'],fn($s)=>str_starts_with($s['date'],'2026-09-')));
  if(count($jan)!==7000||array_sum(array_column($jan,'net'))!==10381913||count(array_unique(array_column($jan,'id')))!==4617)throw new RuntimeException('Totales del portal no coinciden');
  if(count($report['payload']['sales'])!==54110||count(array_unique(array_column($report['payload']['sales'],'lineId')))!==54110)throw new RuntimeException('Historial de ventas incompleto o duplicado');
  if(!in_array('2026-09',$report['meta']['periods'],true))throw new RuntimeException('Septiembre no está disponible');
  $ops=sb_portal_dataset($db,1,'operaciones');if(count($ops['payload']['data']['inventory'])!==5635)throw new RuntimeException('Inventarios no disponibles en reportes');echo "PASS Portal: ventas, período e inventarios\n";
  $ledger=$ops['payload']['data']['ledger'];
  if(count($ledger)!==62764||count(array_unique(array_column($ledger,'id')))!==62764)throw new RuntimeException('Kárdex incompleto o duplicado');
  $previous='';$balances=[];
  foreach($ledger as$m){$sort=$m['date'].'T'.$m['time'].'/'.$m['id'];if(strcmp($sort,$previous)<0)throw new RuntimeException('Kárdex fuera de orden');$previous=$sort;$key=$m['warehouse'].'/'.$m['product'];$balances[$key]=($balances[$key]??0)+$m['value'];}
  foreach($ops['payload']['data']['stock']as$s)if(abs(($balances[$s['warehouse'].'/'.$s['product']]??0)-$s['quantity'])>.000001)throw new RuntimeException('Kárdex y stock difieren');
  echo "PASS Portal: 62764 movimientos únicos, ordenados y conciliados\n";
 }
 $summary=['database'=>$target,'sales'=>vo("SELECT COUNT(*) n,ROUND(SUM(total_ht),2) net,ROUND(SUM(total_ttc),2) gross,COUNT(DISTINCT fk_soc) customers FROM {$p}facture WHERE import_key=$tag"),'daily'=>vr("SELECT DATE(datef) date,COUNT(*) sales,ROUND(SUM(total_ht),2) net FROM {$p}facture WHERE import_key=$tag GROUP BY DATE(datef) ORDER BY DATE(datef)"),'order_statuses'=>vr("SELECT fk_statut status,COUNT(*) n FROM {$p}commande WHERE import_key=$tag GROUP BY fk_statut"),'purchase_statuses'=>vr("SELECT fk_statut status,COUNT(*) n FROM {$p}commande_fournisseur WHERE import_key=$tag GROUP BY fk_statut"),'ticket_statuses'=>vr("SELECT fk_statut status,COUNT(*) n FROM {$p}ticket WHERE import_key=$tag GROUP BY fk_statut"),'native_samples'=>$samples];
 $summary['peak_memory_bytes']=memory_get_peak_usage(true);
 echo "VERIFICACION_COMPLETA\n".json_encode($summary,JSON_UNESCAPED_UNICODE|JSON_PRETTY_PRINT)."\n";
}catch(Throwable $e){fwrite(STDERR,'VERIFICACION_FALLIDA: '.$e->getMessage()."\n");exit(1);}
