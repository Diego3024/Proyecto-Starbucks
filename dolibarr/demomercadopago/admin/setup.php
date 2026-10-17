<?php
require '../../../main.inc.php';
if (!$user->admin) accessforbidden();
header('Location: '.dol_buildpath('/demomercadopago/index.php',1));
exit;
