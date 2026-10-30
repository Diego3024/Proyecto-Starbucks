<?php
require __DIR__.'/../lib/storefront-data.lib.php';
$n=0;
function test($ok,$label){global $n;if(!$ok)throw new RuntimeException($label);$n++;}
function rejects($fn,$label){try{$fn();}catch(Throwable $e){test(true,$label);return;}test(false,$label);}
$body=['requestKey'=>str_repeat('a',32),'name'=>'Comprador académico','email'=>'buyer@example.com','items'=>[['ref'=>'BEB-CAPPUCCINO','quantity'=>2],['ref'=>'PRUEBA-YAPE-1SOL','quantity'=>1]]];
$normalized=mp_web_normalize($body);test(count($normalized['items'])===2,'Multi-product cart');
test(!array_key_exists('local',$normalized),'Existing clients keep the same normalized checkout identity');
$withLocal=$body;$withLocal['local']='PE-LIM';
test(mp_web_normalize($withLocal)['local']==='PE-LIM','Department code retained for server validation');
$emptyLocal=$body;$emptyLocal['local']='';
test(mp_web_normalize($emptyLocal)===$normalized,'Empty department keeps previous idempotency identity');
foreach(['pe-lim','PE-LIM;DROP TABLE',[],42] as $local){$bad=$body;$bad['local']=$local;rejects(fn()=>mp_web_normalize($bad),'Reject malformed local');}

foreach([0,-1,1.5,11,'2',null] as $qty){$bad=$body;$bad['items'][0]['quantity']=$qty;rejects(fn()=>mp_web_normalize($bad),'Reject invalid quantity');}
$bad=$body;$bad['items'][]=$bad['items'][0];rejects(fn()=>mp_web_normalize($bad),'Reject repeated ref');
$bad=$body;$bad['email']='buyer@gmail';rejects(fn()=>mp_web_normalize($bad),'Reject incomplete email');
$bad=$body;$bad['name']="Buyer\nBcc: other@example.com";rejects(fn()=>mp_web_normalize($bad),'Reject control characters');
$items=[['product_id'=>8,'quantity'=>2,'line_id'=>101,'total_cents'=>3280,'price_ht'=>13.9,'tax_rate'=>18],['product_id'=>12,'quantity'=>1,'line_id'=>102,'total_cents'=>100,'price_ht'=>1,'tax_rate'=>0]];
$s=(object)['fk_soc'=>3,'amount_cents'=>3380];
$o=(object)['status'=>0,'socid'=>3,'total_ttc'=>33.80,'lines'=>[(object)['id'=>101,'fk_product'=>8,'qty'=>2,'total_ttc'=>32.8,'subprice'=>13.9,'tva_tx'=>18,'remise_percent'=>0],(object)['id'=>102,'fk_product'=>12,'qty'=>1,'total_ttc'=>1,'subprice'=>1,'tva_tx'=>0,'remise_percent'=>0]]];
mp_assert_order_snapshot($o,$s,$items);test(true,'Multi-line authoritative snapshot accepted');
foreach(['qty'=>1,'fk_product'=>9,'subprice'=>1,'tva_tx'=>0,'remise_percent'=>10,'id'=>999,'total_ttc'=>1] as $field=>$v){$bad=unserialize(serialize($o));$bad->lines[0]->$field=$v;rejects(fn()=>mp_assert_order_snapshot($bad,$s,$items),'Reject modified '.$field);}
$bad=clone $o;$bad->total_ttc=1;rejects(fn()=>mp_assert_order_snapshot($bad,$s,$items),'Reject partial total');
$bad=clone $o;$bad->lines=array_reverse($o->lines);mp_assert_order_snapshot($bad,$s,$items);test(true,'Line ordering does not change order identity');
$bad=clone $o;$bad->socid=10;rejects(fn()=>mp_assert_order_snapshot($bad,$s,$items),'Reject different customer');
$bad=clone $o;$bad->lines[]=$o->lines[0];rejects(fn()=>mp_assert_order_snapshot($bad,$s,$items),'Reject duplicate native lines');
echo "$n storefront safeguards passed\n";
