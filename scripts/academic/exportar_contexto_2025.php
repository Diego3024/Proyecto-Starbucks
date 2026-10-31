<?php
if(PHP_SAPI!=='cli'){http_response_code(403);exit;}
$htdocs=realpath($argv[1]??'');$output=$argv[2]??'';
if(!$htdocs||!$output||file_exists($output)||!realpath(dirname($output))||str_starts_with(realpath(dirname($output)),$htdocs))throw new RuntimeException('Indique htdocs y un archivo nuevo fuera de la web');
define('NOLOGIN',1);define('NOSESSION',1);define('NOCSRFCHECK',1);define('NOTOKENRENEWAL',1);
$_SERVER['REMOTE_ADDR']='127.0.0.1';$_SERVER['HTTP_HOST']='localhost';require $htdocs.'/main.inc.php';
function fr($sql){global$db;$r=$db->query($sql);if(!$r)throw new RuntimeException($db->lasterror());$a=[];while($o=$db->fetch_object($r))$a[]=(array)$o;return$a;}
$p=MAIN_DB_PREFIX;
$data=['products'=>fr("SELECT rowid,ref,label,price,tva_tx,tosell,tobatch,pmp FROM {$p}product WHERE entity=1 ORDER BY rowid"),'stock'=>fr("SELECT ps.fk_product,ps.fk_entrepot,ps.reel FROM {$p}product_stock ps JOIN {$p}product pr ON pr.rowid=ps.fk_product WHERE pr.entity=1 AND pr.tosell=1 AND pr.ref<>'PRUEBA-YAPE-1SOL'"),'customers'=>fr("SELECT rowid,import_key,client FROM {$p}societe WHERE entity=1 AND client>0"),'suppliers'=>fr("SELECT rowid FROM {$p}societe WHERE entity=1 AND fournisseur=1"),'sedes'=>fr('SELECT id,fk_entrepot FROM sbpe_sede WHERE entity=1 ORDER BY id'),'names_in_use'=>array_column(fr("SELECT DISTINCT nom FROM {$p}societe WHERE entity=1"),'nom')];
$handle=fopen($output,'x');if(!$handle)throw new RuntimeException('No se pudo crear el contexto');chmod($output,0600);fwrite($handle,json_encode($data,JSON_THROW_ON_ERROR));fclose($handle);
echo json_encode(['invoices_2025'=>fr("SELECT COUNT(*) n FROM {$p}facture WHERE datef>='2025-01-01' AND datef<'2026-01-01' AND entity=1"),'existing_2025'=>fr("SELECT import_key,COUNT(*) n,ROUND(SUM(total_ht)*100) net FROM {$p}facture WHERE entity=1 AND datef>='2025-01-01' AND datef<'2026-01-01' GROUP BY import_key"),'opening'=>array_sum(array_column($data['stock'],'reel')),'pending_jan_orders'=>fr("SELECT fk_statut,COUNT(*) n FROM {$p}commande WHERE import_key='SBJAN2026V1' AND fk_statut<3 GROUP BY fk_statut")]);
