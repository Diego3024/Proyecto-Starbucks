<?php
/** Read-only integration check. Run with the ERP's PHP/user; first argument is htdocs. */
if (PHP_SAPI !== 'cli') { http_response_code(403); exit; }
define('NOLOGIN',1);define('NOSESSION',1);define('NOCSRFCHECK',1);define('NOTOKENRENEWAL',1);
$_SERVER['REMOTE_ADDR']='127.0.0.1';$_SERVER['HTTP_HOST']='localhost';
$htdocs=rtrim($argv[1] ?? '/var/www/dolibarr/htdocs','/');
require $htdocs.'/main.inc.php';
require_once ($argv[2] ?? __DIR__.'/../../dolibarr/starbuckskpi/lib/portal-datos.php');
class ReportReadOnlyDb {
    private $db; public $queries=0;
    public function __construct($db) { $this->db=$db; }
    public function query($sql) {
        if(!preg_match('/^\s*SELECT\b/i',$sql)) throw new RuntimeException('Only SELECT allowed');
        $this->queries++;return $this->db->query($sql);
    }
    public function __call($name,$args) { return $this->db->$name(...$args); }
}
function verify($ok,$message) { if(!$ok)throw new RuntimeException($message);echo "OK $message\n"; }
$ro=new ReportReadOnlyDb($db);$entity=(int)$conf->entity;$p=MAIN_DB_PREFIX;
$d=sb_portal_dataset($ro,$entity,'direccion');
$native=sb_portal_rows($ro,"SELECT COUNT(*) invoices,SUM(total_ht) net FROM {$p}facture WHERE entity=$entity AND fk_statut IN (1,2) AND type=0")[0];
verify(count(array_unique(array_column($d['payload']['sales'],'id')))==(int)$native['invoices'],'Invoice counts match native Dolibarr');
verify(array_sum(array_column($d['payload']['sales'],'net'))===sb_portal_cents($native['net']),'Sales cents match native invoice totals');
$o=sb_portal_dataset($ro,$entity,'operaciones');$stock=$o['payload']['data']['stock'];$mov=$o['payload']['data']['ledger'];$balance=array();
foreach($mov as $m){$key=$m['warehouse'].'/'.$m['product'];$balance[$key]=($balance[$key]??0)+$m['value'];}
foreach($stock as $s){$key=$s['warehouse'].'/'.$s['product'];if(abs(($balance[$key]??0)-$s['quantity'])>0.00001)throw new RuntimeException('Kardex/stock mismatch: '.$key);}
verify(true,'Kardex reconciles by product and warehouse');
verify(count($o['payload']['data']['sales'])===count($d['payload']['sales']),'Operations has the same invoice lines');
$t=sb_portal_dataset($ro,$entity,'ti');
verify(isset($t['payload']['payments'],$t['payload']['notifications'],$t['payload']['emails'],$t['payload']['audits']),'Technical sources available');
$ticketCount=(int)sb_portal_rows($ro,"SELECT COUNT(*) n FROM {$p}ticket WHERE entity=$entity")[0]['n'];
verify(count($t['payload']['tickets'])===$ticketCount,'Technical tickets match native records');
verify(isset($t['payload']['health'],$t['payload']['availability']),'Native data quality controls and source availability present');
verify(count(array_unique(array_column($t['payload']['audits'],'invoiceId'))) >= (int)$native['invoices'],'Native invoice audits remain available without gateway activity');
echo 'PASS SELECT queries: '.$ro->queries.'; invoices: '.$native['invoices'].'; net: '.$native['net']."\n";
$db->close();
