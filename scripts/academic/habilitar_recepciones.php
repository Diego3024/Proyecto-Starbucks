<?php
/** Enable the native receipt screens after loading the academic cohort. CLI only. */
if(PHP_SAPI!=='cli'){http_response_code(403);exit;}
$htdocs=realpath($argv[1]??'');$target=$argv[2]??'';
if(!$htdocs||!preg_match('/^[a-zA-Z0-9_]+$/D',$target))exit(2);
define('NOLOGIN',1);define('NOSESSION',1);define('NOCSRFCHECK',1);define('NOTOKENRENEWAL',1);
$_SERVER['REMOTE_ADDR']='127.0.0.1';$_SERVER['HTTP_HOST']='localhost';require $htdocs.'/main.inc.php';
$credentials=(static function($path){require $path;return [$dolibarr_main_db_type,$dolibarr_main_db_host,$dolibarr_main_db_user,$dolibarr_main_db_pass,$dolibarr_main_db_port??3306];})($htdocs.'/conf/conf.php');
$db=getDoliDBInstance($credentials[0],$credentials[1],$credentials[2],$credentials[3],$target,$credentials[4]);unset($credentials);
$conf->setValues($db);
$r=$db->query('SELECT DATABASE() name');if(!$r||$db->fetch_object($r)->name!==$target)exit(2);
$r=$db->query("SELECT status FROM sb_academic_load WHERE code='SBJAN2026V1' AND entity=1");if(!$r||($db->fetch_object($r)->status??'')!=='complete')throw new RuntimeException('Primero complete el lote académico');
$r=$db->query("SELECT value FROM ".MAIN_DB_PREFIX."const WHERE entity=1 AND name='MAIN_MODULE_RECEPTION'");$enabled=$r&&(int)($db->fetch_object($r)->value??0)>0;
if($enabled){echo "RECEPCIONES_YA_HABILITADAS\n";exit;}
if(!in_array('--apply',$argv,true)){echo "PENDIENTE_HABILITAR_RECEPCIONES; use --apply\n";exit;}
require_once $htdocs.'/core/lib/admin.lib.php';
$result=activateModule('modReception',0);
if(!empty($result['errors'])||empty($result['nbmodules'])){fwrite(STDERR,json_encode($result)."\n");exit(1);}
echo "RECEPCIONES_HABILITADAS\n";
