<?php
/** Isolated adapter fixtures. No Dolibarr connection, credentials or writes. */
define('MAIN_DB_PREFIX','llx_');
require __DIR__.'/../../dolibarr/starbuckskpi/lib/portal-datos.php';
function expectPortal($ok,$label) {if(!$ok)throw new RuntimeException($label);echo "OK $label\n";}
class PortalFixtureRows {public $rows;public $index=0;public function __construct($rows){$this->rows=$rows;}}
class PortalFixtureDb {
    public $sales;public $events;public $queries=array();
    public function query($sql){
        expectPortal(preg_match('/^SELECT\b/',trim($sql))===1,'Adapter uses SELECT only');$this->queries[]=$sql;
        if(strpos($sql,'information_schema.tables')!==false)return new PortalFixtureRows(array(array('TABLE_NAME'=>'exists')));
        if(strpos($sql,'FROM llx_demomercadopago_sale s')!==false){
            expectPortal(strpos($sql,'WHERE s.entity=3')!==false,'Payment query filters active entity');
            return new PortalFixtureRows($this->sales);
        }
        if(strpos($sql,'FROM llx_demomp_webhook_inbox')!==false)return new PortalFixtureRows($this->events);
        throw new RuntimeException('Unexpected fixture query');
    }
    public function fetch_array($r){return $r->rows[$r->index++]??false;}
    public function free($r){}
    public function escape($v){return addslashes($v);}
    public function lasterror(){return 'fixture';}
}
$base=array('rowid'=>1,'amount_cents'=>1180,'status'=>'paid','provider_id'=>'provider-1','provider_status'=>'approved','charge_id'=>'charge-1',
    'fk_facture'=>1,'fk_paiement'=>1,'datec'=>'2026-06-30 12:00:00','date_paid'=>'2026-06-30 12:01:00','environment'=>'production',
    'buyer_email'=>'ana@example.invalid','mail_status'=>'sent','mail_attempts'=>1,'mail_next_try'=>null,'mail_sent_at'=>'2026-07-01 12:00:00',
    'error_message'=>null,'mail_error'=>null,'order_ref'=>'CO1','invoice_ref'=>'F1','invoice_total'=>'11.80','invoice_status'=>2,'assigned_amount'=>'11.80');
$db=new PortalFixtureDb();
$db->sales=array($base,array_merge($base,array('rowid'=>2,'status'=>'pending','provider_id'=>'duplicate','environment'=>'test')),
    array_merge($base,array('rowid'=>3,'status'=>'sync_failed','provider_id'=>'duplicate','invoice_ref'=>null,'invoice_status'=>null,'error_message'=>'private provider response')),
    array_merge($base,array('rowid'=>4,'provider_id'=>'provider-4','assigned_amount'=>'1.00','mail_status'=>'failed','mail_error'=>'private smtp response')));
$db->events=array(array('rowid'=>1,'event_key'=>'long-event-key','provider_id'=>'provider-1','datec'=>'2026-07-01 12:00:00','status'=>'done','next_try'=>null,'error_message'=>null),
    array('rowid'=>2,'event_key'=>'ambiguous-event','provider_id'=>'duplicate','datec'=>'2026-07-01 12:00:00','status'=>'retry','next_try'=>'2026-07-02 12:00:00','error_message'=>null));
$data=sb_portal_tecnica($db,3);
expectPortal(count($data['payments'])===4,'All payment lifecycle records remain visible');
expectPortal(count($data['audits'])===3,'Pending payments are excluded from integrity audits');
expectPortal($data['audits'][0]['status']==='ok','Exact assigned payment reconciles');
expectPortal($data['audits'][1]['status']==='missing_invoice','Sync failure without invoice is flagged once');
expectPortal($data['audits'][2]['status']==='amount_mismatch','Partial assigned amount is not considered consistent');
expectPortal($data['payments'][2]['status']==='failed','Sync failures count as errors rather than ordinary pending payments');
expectPortal(count($data['emails'])===2 && $data['emails'][0]['period']==='2026-07','Sent email timeline uses the recorded send date');
expectPortal($data['emails'][0]['recipient']==='a***@example.invalid','Email local part is masked');
expectPortal(sb_portal_mask_email('private free text')==='No registrado','Malformed email is never returned as unmasked free text');
expectPortal(strpos(json_encode($data),'private ')===false,'Provider and SMTP responses are not disclosed');
expectPortal($data['notifications'][0]['environment']==='production','Unique provider reference links event environment');
expectPortal($data['notifications'][1]['environment']==='unknown','Ambiguous provider reference does not attribute another environment');
echo "PASS technical adapter fixtures\n";
expectPortal(sb_portal_product_photo('DEMO-CAP')['image']!==null,'Academic product has a local reference photo');
expectPortal(sb_portal_product_photo('SB-COLD-LATTE')['image']==='img/products/latte-helado.png','Iced latte uses its own iced product photo');
expectPortal(sb_portal_product_photo('../../conf')['image']===null,'Unknown reference cannot resolve an arbitrary photo path');
