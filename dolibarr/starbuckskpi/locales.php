<?php
/**
 * Locales de la tienda web (llx_demomp_local): el comprador elige uno al pagar y los reportes 21–24 lo usan por departamento.
 * Consulta: permiso de lectura de reportes. Altas y cambios: solo administradores, con token CSRF de Dolibarr.
 * No se borran locales (los pedidos ya guardan su código): se desactivan para que dejen de aparecer en la tienda.
 */
require '../../main.inc.php';

if (!$user->hasRight('starbucksdashboards', 'read')) {
    accessforbidden();
}
$h = function ($v) { return dol_escape_htmltag((string) $v); };
$entity = (int) $conf->entity;
$puedeEditar = !empty($user->admin);
$tabla = MAIN_DB_PREFIX.'demomp_local';
$existe = $db->query("SHOW TABLES LIKE '".$db->escape($tabla)."'");
$instalada = $existe && $db->num_rows($existe) > 0;

$action = GETPOST('action', 'aZ09');
if ($instalada && $puedeEditar && in_array($action, array('guardar', 'activar', 'desactivar'), true)) {
    $code = strtoupper(trim(GETPOST('code', 'alphanohtml')));
    if (!preg_match('/^[A-Z]{2}-[A-Z]{2,5}$/', $code)) {
        setEventMessages('El código debe tener el formato PE-ABC (país y departamento).', null, 'errors');
    } elseif ($action === 'guardar') {
        $label = trim(GETPOST('label', 'alphanohtml'));
        $depto = trim(GETPOST('departamento', 'alphanohtml'));
        $sede = (int) GETPOST('sede_id', 'int');
        if ($label === '' || dol_strlen($label) > 80 || $depto === '' || dol_strlen($depto) > 60) {
            setEventMessages('Complete el nombre (máx. 80) y el departamento (máx. 60).', null, 'errors');
        } else {
            $sql = 'INSERT INTO '.$tabla.' (entity, code, label, departamento, sede_id, active, position) VALUES ('.$entity.", '".$db->escape($code)."', '".$db->escape($label)."', '"
                .$db->escape($depto)."', ".($sede > 0 ? $sede : 'NULL').', 1, (SELECT COALESCE(MAX(p.position),0)+10 FROM (SELECT position FROM '.$tabla.' WHERE entity='.$entity.') p))'
                ." ON DUPLICATE KEY UPDATE label=VALUES(label), departamento=VALUES(departamento), sede_id=VALUES(sede_id)";
            if ($db->query($sql)) setEventMessages('Local guardado: '.$label.'. Ya aparece en la tienda si está activo.', null, 'mesgs');
            else setEventMessages('No se pudo guardar el local.', null, 'errors');
        }
    } else {
        $db->query('UPDATE '.$tabla.' SET active='.($action === 'activar' ? 1 : 0).' WHERE entity='.$entity." AND code='".$db->escape($code)."'");
        setEventMessages($action === 'activar' ? 'Local activado.' : 'Local desactivado: deja de aparecer en la tienda; sus pedidos se conservan.', null, 'mesgs');
    }
    header('Location: '.$_SERVER['PHP_SELF'].'?mainmenu=starbuckskpi&leftmenu=starbuckskpi_locales');
    exit;
}

llxHeader('', 'Locales de la tienda web', '', '', 0, 0, '', '', '', 'mod-starbuckskpi page-locales');
print load_fiche_titre('Locales de la tienda web', '', 'fa-map-marker-alt');
print '<p class="opacitymedium">El comprador elige su local (departamento) al pagar en la tienda web; se guarda con el pedido y alimenta los reportes 21–24 por departamento. «Sede que atiende» es la sede simulada de los reportes que cubre ese departamento.</p>';

if (!$instalada) {
    print '<div class="warning">Falta la tabla de locales. Cargue <code>dolibarr/demomercadopago/sql/locales_web.sql</code> en la base (una sola vez).</div>';
    llxFooter(); $db->close(); exit;
}

$sedes = array();
$r = $db->query("SELECT id, nombre FROM sbpe_sede WHERE entity=".$entity." AND pais='PE' ORDER BY id");
while ($r && ($o = $db->fetch_object($r))) $sedes[(int) $o->id] = preg_replace('/^Sede simulada /', '', $o->nombre);

$r = $db->query('SELECT l.code, l.label, l.departamento, l.sede_id, l.active,
    (SELECT COUNT(*) FROM '.MAIN_DB_PREFIX.'demomp_web_cart w WHERE w.entity=l.entity AND w.local_code COLLATE utf8mb4_unicode_ci=l.code) pedidos_reales,
    (SELECT COUNT(*) FROM sbpe_web_pedido p WHERE p.local_code=l.code) pedidos_simulados
    FROM '.$tabla.' l WHERE l.entity='.$entity.' ORDER BY l.position, l.label');
if (!$r) {
    dol_syslog('Starbucks locales: '.$db->lasterror(), LOG_ERR);
    print '<div class="error">No se pudo leer la lista de locales. Revise el registro de Dolibarr.</div>';
}
print '<div class="div-table-responsive"><table class="noborder centpercent"><tr class="liste_titre"><th>Código</th><th>Local</th><th>Departamento</th><th>Sede que atiende</th><th class="right">Pedidos reales</th><th class="right">Pedidos simulados</th><th>Estado</th>'.($puedeEditar ? '<th></th>' : '').'</tr>';
while ($r && ($o = $db->fetch_object($r))) {
    print '<tr class="oddeven"><td>'.$h($o->code).'</td><td>'.$h($o->label).'</td><td>'.$h($o->departamento).'</td><td>'.$h($sedes[(int) $o->sede_id] ?? '—').'</td>';
    print '<td class="right">'.(int) $o->pedidos_reales.'</td><td class="right">'.(int) $o->pedidos_simulados.'</td><td>'.($o->active ? 'Activo' : '<span class="opacitymedium">Inactivo</span>').'</td>';
    if ($puedeEditar) {
        print '<td class="right"><form method="POST" action="'.$h($_SERVER['PHP_SELF']).'" style="display:inline"><input type="hidden" name="token" value="'.newToken().'">'
            .'<input type="hidden" name="code" value="'.$h($o->code).'"><input type="hidden" name="action" value="'.($o->active ? 'desactivar' : 'activar').'">'
            .'<button class="button smallpaddingimp" type="submit">'.($o->active ? 'Desactivar' : 'Activar').'</button></form></td>';
    }
    print '</tr>';
}
print '</table></div>';

if ($puedeEditar) {
    print '<br><form method="POST" action="'.$h($_SERVER['PHP_SELF']).'"><input type="hidden" name="token" value="'.newToken().'"><input type="hidden" name="action" value="guardar">';
    print '<table class="border centpercent"><tr class="liste_titre"><th colspan="2">Añadir o modificar un local</th></tr>';
    print '<tr><td class="titlefield fieldrequired">Código</td><td><input name="code" maxlength="8" placeholder="PE-AYA" required> <span class="opacitymedium">País y departamento (ISO 3166-2). Si el código existe, se actualiza.</span></td></tr>';
    print '<tr><td class="fieldrequired">Nombre que ve el comprador</td><td><input name="label" maxlength="80" required placeholder="Ayacucho"></td></tr>';
    print '<tr><td class="fieldrequired">Departamento</td><td><input name="departamento" maxlength="60" required placeholder="Ayacucho"></td></tr>';
    print '<tr><td>Sede que atiende</td><td><select name="sede_id"><option value="0">Sin asignar</option>';
    foreach ($sedes as $id => $nombre) print '<option value="'.$id.'">'.$h($nombre).'</option>';
    print '</select></td></tr></table><div class="center"><button class="button" type="submit">Guardar local</button></div></form>';
} else {
    print '<p class="opacitymedium">Solo un administrador puede añadir o desactivar locales.</p>';
}
llxFooter();
$db->close();
