<?php
/** Install reference photos for existing products. CLI only; never changes stock/prices. */
if (PHP_SAPI !== 'cli') { http_response_code(403); exit; }
$htdocs=realpath($argv[1]??'');
if(!$htdocs || !is_file($htdocs.'/main.inc.php'))throw new RuntimeException('Uso: php instalar-fotos-productos.php /ruta/htdocs [--apply /ruta/respaldo-fuera-de-web]');
define('NOLOGIN',1);define('NOSESSION',1);define('NOCSRFCHECK',1);define('NOTOKENRENEWAL',1);
$_SERVER['REMOTE_ADDR']='127.0.0.1';$_SERVER['HTTP_HOST']='localhost';
require $htdocs.'/main.inc.php';
require_once DOL_DOCUMENT_ROOT.'/product/class/product.class.php';
require_once DOL_DOCUMENT_ROOT.'/core/lib/files.lib.php';
$apply=($argv[2]??'')==='--apply';$backup=$argv[3]??'';
if($apply && (!$backup || !is_dir($backup) || !is_writable($backup) || str_starts_with(realpath($backup),$htdocs.'/')))throw new RuntimeException('Se requiere un directorio de respaldo escribible fuera de htdocs.');
$module=realpath(__DIR__.'/../../dolibarr/starbuckskpi');
$manifest=json_decode(file_get_contents($module.'/img/productos.json'),true,512,JSON_THROW_ON_ERROR);
$map=array_column($manifest['products'],null,'ref');$entity=(int)$conf->entity;
$r=$db->query('SELECT rowid,ref FROM '.MAIN_DB_PREFIX.'product WHERE entity='.$entity.' ORDER BY rowid');
if(!$r)throw new RuntimeException($db->lasterror());
$plan=array();$missing=array();
while($row=$db->fetch_object($r)){
    $m=$map[$row->ref]??null;if(!$m){$missing[]=$row->ref;continue;}
    if(!preg_match('/^[a-z0-9_-]+\.(png|jpg|webp)$/D',$m['file']))throw new RuntimeException('Nombre de imagen inválido');
    $source=$module.'/img/products/'.$m['file'];
    if(!is_file($source) || !hash_equals($m['sha256'],hash_file('sha256',$source)) || !getimagesize($source))throw new RuntimeException('Foto inválida: '.$row->ref);
    $p=new Product($db);if($p->fetch((int)$row->rowid)<=0 || (int)$p->entity!==$entity)throw new RuntimeException('Producto no disponible');
    $base=$p->type==1 ? $conf->service->multidir_output[$entity] : $conf->product->multidir_output[$entity];
    $dir=getDolGlobalInt('PRODUCT_USE_OLD_PATH_FOR_PHOTO') ? $base.'/'.get_exdir($p->id,2,0,0,$p,'product').$p->id.'/photos' : $base.'/'.get_exdir(0,0,0,1,$p,'product');
    if(strpos($dir,rtrim($base,'/').'/')!==0)throw new RuntimeException('Directorio fuera de productos');
    $name='starbuckskpi-'.dol_sanitizeFileName($p->ref).'.'.pathinfo($m['file'],PATHINFO_EXTENSION);
    $plan[]=array('product'=>$p,'ref'=>$p->ref,'source'=>$source,'base'=>$base,'dir'=>$dir,'name'=>$name,'hash'=>$m['sha256']);
}
if($missing)throw new RuntimeException('Sin asociación de foto: '.implode(', ',$missing));
echo 'PRODUCTOS_CON_FOTO_ASOCIADA='.count($plan)."\n";
if(!$apply){echo "Validación sin modificar archivos. Use --apply con respaldo para instalar.\n";exit;}
$summary=array_map(fn($r)=>array('ref'=>$r['ref'],'file'=>$r['dir'].'/'.$r['name'],'sha256'=>$r['hash']),$plan);
if(file_put_contents($backup.'/fotos-instaladas.json',json_encode($summary,JSON_PRETTY_PRINT|JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR))===false)throw new RuntimeException('No se pudo guardar el respaldo');
chmod($backup.'/fotos-instaladas.json',0600);$changed=0;$thumbs=0;
foreach($plan as$item){
    $p=$item['product'];$dir=$item['dir'];$target=$dir.'/'.$item['name'];
    if(!is_dir($dir) && dol_mkdir($dir)<0)throw new RuntimeException('No se pudo crear directorio de foto');
    $old=array_merge(glob($dir.'/*nophoto*')?:array(),glob($dir.'/thumbs/*nophoto*')?:array());
    foreach($old as$file){
        if(!is_file($file))continue;
        $save=$backup.'/'.dol_sanitizeFileName($p->ref).'/'.(str_contains($file,'/thumbs/')?'thumbs/':'').basename($file);
        dol_mkdir(dirname($save));if(!rename($file,$save))throw new RuntimeException('No se pudo respaldar placeholder');
    }
    if(!is_file($target) || !hash_equals($item['hash'],hash_file('sha256',$target))){
        if(is_file($target)){dol_mkdir($backup.'/'.dol_sanitizeFileName($p->ref));if(!copy($target,$backup.'/'.dol_sanitizeFileName($p->ref).'/'.basename($target)))throw new RuntimeException('Respaldo de foto existente falló');}
        if(!copy($item['source'],$target))throw new RuntimeException('No se pudo instalar foto');chmod($target,0644);$changed++;
    }
    $p->addThumbs($target);
    $photos=$p->liste_photos($dir.'/');
    $found=array_values(array_filter($photos,fn($f)=>$f['photo']===$item['name']));
    if(!$found)throw new RuntimeException('Dolibarr no reconoce la foto de '.$p->ref);
    if(strpos($p->show_photos('product',$item['base'],1,0,0,0,0,80),rawurlencode($item['name']))===false)throw new RuntimeException('La ficha nativa no muestra la foto de '.$p->ref);
    if(!empty($found[0]['photo_vignette']))$thumbs++;
}
echo 'FOTOS_INSTALADAS_O_ACTUALIZADAS='.$changed."\n";
echo 'PRODUCTOS_RECONOCIDOS_POR_DOLIBARR='.count($plan)."\nMINIATURAS_DISPONIBLES=$thumbs\n";
$db->close();
