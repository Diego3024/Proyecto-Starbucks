<?php
/** Export only the identifiers and catalog required by this academic generator. */
if(PHP_SAPI!=='cli'){http_response_code(403);exit;}
$htdocs=realpath($argv[1]??'');$output=$argv[2]??'';
if(!$htdocs||!$output||file_exists($output))throw new RuntimeException('Indique htdocs y un archivo nuevo fuera del directorio web');
$parent=realpath(dirname($output));if(!$parent||str_starts_with($parent,$htdocs))throw new RuntimeException('Salida fuera de htdocs requerida');
define('NOLOGIN',1);define('NOSESSION',1);define('NOCSRFCHECK',1);define('NOTOKENRENEWAL',1);
$_SERVER['REMOTE_ADDR']='127.0.0.1';$_SERVER['HTTP_HOST']='localhost';require $htdocs.'/main.inc.php';
if((int)$conf->entity!==1)throw new RuntimeException('Sólo entidad académica 1');
function er($sql){global $db;$r=$db->query($sql);if(!$r)throw new RuntimeException($db->lasterror());$out=[];while($o=$db->fetch_object($r))$out[]=(array)$o;return $out;}
$p=MAIN_DB_PREFIX;
$data=['products'=>er('SELECT rowid,ref,label,price,tva_tx,tosell,tobatch FROM '.$p.'product WHERE entity=1 ORDER BY rowid'),
 'customers'=>er("SELECT rowid,import_key FROM {$p}societe WHERE entity=1 AND client>0 AND import_key='SBPEDEMO261023' ORDER BY rowid"),
 'suppliers'=>er("SELECT rowid FROM {$p}societe WHERE entity=1 AND fournisseur=1 AND import_key='SBPEDEMO261023' ORDER BY rowid"),
 'sedes'=>er('SELECT id,fk_entrepot FROM sbpe_sede WHERE entity=1 ORDER BY id')];
$fp=fopen($output,'x');if(!$fp)throw new RuntimeException('No se pudo crear la salida');chmod($output,0600);fwrite($fp,json_encode($data,JSON_UNESCAPED_UNICODE|JSON_PRETTY_PRINT|JSON_THROW_ON_ERROR));fclose($fp);echo "CONTEXTO_EXPORTADO\n";
