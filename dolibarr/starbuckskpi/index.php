<?php
/**
 * El dashboard anterior (seis pestañas) fue reemplazado por reportes.php (versión 1.2.0).
 * Se conserva esta entrada para que los enlaces y marcadores antiguos lleven al área equivalente.
 */
require '../../main.inc.php';
if (!$user->hasRight('starbucksdashboards', 'read')) {
    accessforbidden();
}
$areas = array(1 => 'operaciones', 2 => 'direccion', 3 => 'operaciones', 4 => 'direccion', 5 => 'ti', 6 => 'direccion');
$area = $areas[(int) GETPOST('dashboard', 'int')] ?? 'direccion';
$query = array('area' => $area, 'mainmenu' => 'starbuckskpi');
foreach (array('desde', 'hasta') as $k) {
    $v = GETPOST($k, 'alphanohtml');
    if (preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $v)) $query[$k] = $v;
}
if ((int) GETPOST('sede', 'int') > 0) $query['sede'] = (int) GETPOST('sede', 'int');
header('Location: '.dol_buildpath('/starbuckskpi/reportes.php', 1).'?'.http_build_query($query));
exit;
