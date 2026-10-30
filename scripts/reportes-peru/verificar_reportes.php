<?php
// Read-only integration checks. DB credentials come from the process environment.
require __DIR__.'/../../dolibarr/starbuckskpi/lib/peru.php';
function GETPOST($name,$type=null){return $_GET[$name]??'';}
function dol_syslog($message,$level=null){fwrite(STDERR,$message."\n");}
class TestDb {
    public $conn;
    function __construct(){ $this->conn=new mysqli(getenv('SB_DB_HOST')?:'localhost',getenv('SB_DB_USER'),getenv('MYSQL_PWD'),getenv('SB_DB_NAME'));$this->conn->set_charset('utf8mb4');$this->conn->query("SET time_zone='-05:00'"); }
    function query($sql){return $this->conn->query($sql);}
    function fetch_array($result){return $result->fetch_array(MYSQLI_BOTH);}
    function free($result){$result->free();}
    function lasterror(){return $this->conn->error;}
}
function check($condition,$message){if(!$condition)throw new RuntimeException($message);}
$db=new TestDb();$_GET=array();$ctx=sb_pe_context($db,1);$baseline=sb_pe_rows($db,'SELECT * FROM sbpe_config');
$output=array();
foreach(sb_pe_catalog() as $id=>$d){
    $r=sb_pe_report($db,$id,$ctx);check(count($r['rows'])>0,$id.' empty at default period');
    foreach($r['columns'] as $col)check(array_key_exists($col,$r['rows'][0]),$id.' missing detail '.$col);
    $output[$id]=array('filas'=>count($r['rows']),'metricas'=>$r['metrics']);
}
$_GET=array('desde'=>'2026-06-26','hasta'=>'2026-10-23');$all=sb_pe_context($db,1);
// Desde EXT2526 el período también tiene ventas del canal WEB simulado; la cohorte original sigue siendo 2.160 / 360 por sede.
$r=sb_pe_rows($db,sb_pe_sql('sbpe_v_venta',$all,"SELECT COUNT(*) n FROM sbpe_v_venta WHERE canal<>'WEB'"));check((int)$r[0]['n']===2160,'Full-period sales count');
$_GET['sede']=2;$one=sb_pe_context($db,1);$r=sb_pe_rows($db,sb_pe_sql('sbpe_v_venta',$one,"SELECT COUNT(*) n,COUNT(DISTINCT sede_id) sedes FROM sbpe_v_venta WHERE canal<>'WEB'"));check((int)$r[0]['n']===360 && (int)$r[0]['sedes']===1,'Branch scope');
// Deduplication across branches, weighted sums and cutoff isolation.
$r=sb_pe_report($db,'3.7.4.1',$all);$raw=sb_pe_rows($db,sb_pe_sql('sbpe_v_venta',$all,'SELECT COUNT(DISTINCT cliente_id) n FROM sbpe_v_venta'));check($r['metrics'][0][1]===sb_pe_number($raw[0]['n']),'National customers must be deduplicated');
$_GET=array('desde'=>'2027-01-01','hasta'=>'2027-01-31');$empty=sb_pe_context($db,1);
check(count(sb_pe_report($db,'3.7.2.1',$empty)['rows'])===0,'Empty period sales');
check(sb_pe_report($db,'3.7.5.2',$empty)['metrics'][2][1]==='Sin medición','No monitoring must not become 100%');
$_GET=array('desde'=>'2026-10-23','hasta'=>'2026-06-26','sede'=>999);$invalid=sb_pe_context($db,1);check($invalid['error']!=='' && $invalid['branch']===0,'Invalid filters');
check(sb_pe_rows($db,'SELECT * FROM sbpe_config')===$baseline,'Requests must not mutate global config');
check(sb_pe_report($db,'3.7.1.4',$ctx)===null,'Predictive report must stay pending');
echo json_encode(array('ok'=>true,'checks'=>'18 reports; native views; full/branch/empty periods; deduplicated national customers; global config unchanged','default_period'=>$output),JSON_PRETTY_PRINT|JSON_UNESCAPED_UNICODE)."\n";
