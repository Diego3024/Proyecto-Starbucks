<?php
require __DIR__.'/../lib/production-config.lib.php';
$real=['id'=>12345,'site_id'=>'MPE','tags'=>['normal']];
mp_require_production_account($real);
foreach ([['id'=>12345,'site_id'=>'MPE','tags'=>['test_user']],['id'=>12345,'site_id'=>'MLA','tags'=>[]],['id'=>'','site_id'=>'MPE','tags'=>[]],['id'=>12345,'site_id'=>'MPE']] as $invalid) {
    try {mp_require_production_account($invalid);throw new LogicException('Una cuenta no válida fue aceptada.');}
    catch (RuntimeException $e) {if ($e instanceof LogicException) throw $e;}
}
echo "PASS: cuenta real peruana aceptada; cuenta TEST, otro país e identidad incompleta rechazadas.\n";
