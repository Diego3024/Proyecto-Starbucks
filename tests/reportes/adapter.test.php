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
class MovementPagesFixtureDb extends PortalFixtureDb {
    public $freed=0;public $failAfter=null;
    public $cursor='m.rowid';public $idField='rowid';public $entityFilter='WHERE p.entity=3 AND e.entity=3';
    public function query($sql){
        $this->queries[]=$sql;
        expectPortal(strpos($sql,$this->entityFilter)!==false,'Source pages retain entity and eligibility filters');
        $cursor=preg_quote($this->cursor,'/');
        if(!preg_match('/AND '.$cursor.'>(\d+) AND '.$cursor.'<=(\d+) ORDER BY '.$cursor.' LIMIT (\d+)$/D',$sql,$m))throw new RuntimeException('Unbounded source page');
        $after=(int)$m[1];$upper=(int)$m[2];$limit=(int)$m[3];
        if($this->failAfter!==null&&$after>=$this->failAfter)return false;
        // IDs have gaps; a later row exists beyond the initial upper ID.
        $rows=array();$id=$after%2?$after+2:$after+1;
        for(;$id<=min(100007,$upper)&&count($rows)<$limit;$id+=2)$rows[]=array(0=>$id,$this->idField=>$id,'value'=>1);
        return new PortalFixtureRows($rows);
    }
    public function free($res){$this->freed++;}
}
$pages=new MovementPagesFixtureDb();$query='SELECT m.rowid,m.value FROM llx_stock_mouvement m WHERE p.entity=3 AND e.entity=3';
$all=iterator_to_array(sb_portal_movement_rows($pages,$query,100005),false);
expectPortal(count($all)===50003&&count(array_unique(array_column($all,'rowid')))===50003,'Ledger crosses 50000 rows without omissions or duplicates');
expectPortal($all[50002]['rowid']===100005&&!array_key_exists(0,$all[0]),'Initial upper ID bounds concurrent additions and rows retain only named columns');
expectPortal(count($pages->queries)===26&&$pages->freed===26,'SQL results are released for every bounded ledger page');
$empty=new MovementPagesFixtureDb();
expectPortal(iterator_to_array(sb_portal_movement_rows($empty,$query,0))===array()&&count($empty->queries)===0,'Empty ledger performs no page reads');
$failed=new MovementPagesFixtureDb();$failed->failAfter=3;$thrown=false;
try{iterator_to_array(sb_portal_movement_rows($failed,$query,10,2));}catch(RuntimeException $e){$thrown=true;}
expectPortal($thrown&&$failed->freed===1,'A later page failure propagates rather than returning a truncated ledger');
unset($all);
$linePages=new MovementPagesFixtureDb();$linePages->cursor='d.rowid';$linePages->idField='line_id';
$linePages->entityFilter='WHERE f.entity=3 AND f.fk_statut IN (1,2) AND f.type=0';
$lineQuery='SELECT d.rowid line_id FROM llx_facturedet d JOIN llx_facture f ON f.rowid=d.fk_facture '.$linePages->entityFilter;
$all=iterator_to_array(sb_portal_keyset_rows($linePages,$lineQuery,'d.rowid',100005),false);
expectPortal(count($all)===50003&&count(array_unique(array_column($all,'line_id')))===50003&&$all[50002]['line_id']===100005,'Invoice line cursor crosses 50000 rows with gaps, an upper bound and no duplicates');
$invalid=false;
try{iterator_to_array(sb_portal_keyset_rows($linePages,$lineQuery,'d.rowid DESC',100005));}catch(InvalidArgumentException $e){$invalid=true;}
expectPortal($invalid,'Only explicitly allowed source cursors can enter a paged query');
unset($all);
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
$data=sb_portal_pasarela($db,3);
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
class CollectionsFixtureDb extends PortalFixtureDb {
    public function query($sql){
        expectPortal(preg_match('/^SELECT\b/',trim($sql))===1,'Collections adapter is read-only');
        if(strpos($sql,'information_schema.tables')!==false)return new PortalFixtureRows(array(array('TABLE_NAME'=>'exists')));
        expectPortal(strpos($sql,'cp.entity=3')!==false&&strpos($sql,'f.entity=cp.entity')!==false,'Collections isolate invoice and payment entity');
        expectPortal(strpos($sql,'cp.datep')!==false&&strpos($sql,'pf.amount')!==false,'Collections use payment date and allocated amount');
        return new PortalFixtureRows(array(
            array('rowid'=>1,'payment_id'=>1,'payment_ref'=>'P1','datep'=>'2026-01-10 10:00:00','amount'=>'5.00','method_code'=>'LIQ','invoice_ref'=>'F1','warehouse'=>2),
            array('rowid'=>2,'payment_id'=>1,'payment_ref'=>'P1','datep'=>'2026-01-10 10:00:00','amount'=>'7.00','method_code'=>'LIQ','invoice_ref'=>'F2','warehouse'=>2),
            array('rowid'=>3,'payment_id'=>2,'payment_ref'=>'P2','datep'=>'2026-01-10 11:00:00','amount'=>'30.00','method_code'=>'CB','invoice_ref'=>'F3','warehouse'=>0)
        ));
    }
}
$collections=sb_portal_cobros(new CollectionsFixtureDb(),3,array('2'=>'Almacén 2','0'=>'Sin almacén asignado'));
expectPortal(count($collections)===2&&$collections[0]['receiptsCents']===1200,'Allocated amounts aggregate without duplicating a multi-invoice payment');
expectPortal($collections[0]['paymentCount']===1&&$collections[0]['invoiceCount']===2,'Payment and invoice counts stay distinct');
expectPortal($collections[0]['differenceCents']===null&&$collections[0]['status']==='unreconciled','Payments never invent a cash closure');
expectPortal($collections[1]['warehouse']==='0','Unattributed payment remains unattributed');
echo "PASS collections adapter fixtures\n";
require_once __DIR__.'/../../dolibarr/starbuckskpi/lib/portal-tecnica.php';
expectPortal(sb_ti_academic('SBJAN2026V1')&&sb_ti_academic('SBJUL2026V1')&&sb_ti_academic('SBAUG2026V1')&&sb_ti_academic('SBSEP2026V1')&&!sb_ti_academic('SBPAYPROD'),'Only known academic cohort markers imply academic data');
$invoice=array('total_ttc'=>'118.00','total_ht'=>'100.00','total_tva'=>'18.00','assigned'=>'0','line_gross'=>'118.00','line_net'=>'100.00','line_tax'=>'18.00','line_count'=>2,'paye'=>0);
expectPortal(sb_ti_invoice_state($invoice)==='pending_balance','Unpaid invoice is a commercial balance rather than a technical error');
expectPortal(sb_ti_invoice_state(array_merge($invoice,array('assigned'=>'59')))==='pending_balance','Partial payment remains a legitimate pending balance');
expectPortal(sb_ti_invoice_state(array_merge($invoice,array('assigned'=>'118','paye'=>1)))==='ok','Paid native invoice reconciles');
expectPortal(sb_ti_invoice_state(array_merge($invoice,array('paye'=>1)))==='missing_payment','Paid flag without assigned payment is detected');
expectPortal(sb_ti_invoice_state(array_merge($invoice,array('line_net'=>'99'))) ==='amount_mismatch','Native header and line mismatch is detected');
expectPortal(sb_ti_invoice_state(array_merge($invoice,array('assigned'=>'118'))) ==='status_mismatch','Full collection and unpaid flag require review');
class NativeTechnicalFixtureDb extends PortalFixtureDb {
    public $gatewayEnabled=false;
    public function query($sql){
        expectPortal(preg_match('/^SELECT\b/',trim($sql))===1,'Native technical adapter uses SELECT only');$this->queries[]=$sql;
        if(strpos($sql,'information_schema.tables')!==false)return new PortalFixtureRows(array(array('TABLE_NAME'=>'exists')));
        if(strpos($sql,'FROM llx_demomercadopago_sale s')!==false)return new PortalFixtureRows($this->gatewayEnabled?array(array_merge($GLOBALS['base'],array('invoice_ref'=>'F1'))):array());
        if(strpos($sql,'FROM llx_demomp_webhook_inbox')!==false)return new PortalFixtureRows(array());
        if(strpos($sql,'SELECT cp.rowid,cp.ref')!==false){
            expectPortal(strpos($sql,'WHERE cp.entity=3')!==false&&strpos($sql,'f.entity=3')!==false,'Native payment and allocation entity are bounded');
            return new PortalFixtureRows(array(array('rowid'=>1,'ref'=>'PAY1','datep'=>'2026-01-01 10:00:00','amount'=>'118','method_name'=>'Efectivo','assigned'=>'118','invoice_count'=>2,'invoice_refs'=>'F1, F2','academic'=>1)));
        }
        if(strpos($sql,'SELECT f.rowid,f.ref,f.datef')!==false){
            expectPortal(strpos($sql,'WHERE f.entity=3')!==false,'Native audit isolates entity');
            return new PortalFixtureRows(array(array_merge($GLOBALS['invoice'],array('rowid'=>1,'ref'=>'F1','datef'=>'2026-01-01','import_key'=>'SBJAN2026V1','payment_refs'=>null,'order_refs'=>'CO1'))));
        }
        if(strpos($sql,'SELECT t.rowid,t.ref,t.subject')!==false){
            expectPortal(strpos($sql,'WHERE t.entity=3')!==false&&strpos($sql,'t.message')===false&&strpos($sql,'t.note_private')===false,'Tickets isolate entity and do not disclose private text');
            return new PortalFixtureRows(array(array('rowid'=>1,'ref'=>'TK1','subject'=>'Consulta <script>','fk_statut'=>8,'datec'=>'2026-01-01 10:00:00','date_close'=>'2026-01-01 12:00:00','severity_code'=>'HIGH','type_code'=>'ISSUE','import_key'=>'SBJAN2026V1','site'=>'Lima','assigned_to'=>'tecnico')));
        }
        if(strpos($sql,'SELECT COUNT(*) n')===0)return new PortalFixtureRows(array(array('n'=>0)));
        throw new RuntimeException('Unexpected native technical fixture query');
    }
}
$native=sb_portal_ti_native(new NativeTechnicalFixtureDb(),3);
expectPortal(count($native['payments'])===1&&$native['payments'][0]['amountCents']===11800,'Native multi-invoice payment is represented once');
expectPortal($native['payments'][0]['environment']==='academic'&&$native['payments'][0]['gateway']==='dolibarr','Academic native payment is not presented as a production gateway payment');
expectPortal($native['audits'][0]['status']==='pending_balance','Native unpaid invoice remains visible without an invented error');
expectPortal($native['tickets'][0]['resolutionHours']===2&&$native['tickets'][0]['status']==='closed','Ticket resolution uses recorded dates');
expectPortal(count($native['health'])===4,'Current data health controls are available without a gateway');
$combined=sb_portal_tecnica(new NativeTechnicalFixtureDb(),3);
expectPortal(count($combined['payments'])===1&&$combined['payments'][0]['gateway']==='dolibarr','No gateway activity never hides native payments');
$linkedDb=new NativeTechnicalFixtureDb();$linkedDb->gatewayEnabled=true;$combined=sb_portal_tecnica($linkedDb,3);
expectPortal(count($combined['payments'])===1&&$combined['payments'][0]['gateway']==='mercadopago','Linked gateway and native payment are not counted twice');
expectPortal(count($combined['audits'])===1,'Linked invoice audit is not duplicated across sources');
echo "PASS native technical fixtures\n";
