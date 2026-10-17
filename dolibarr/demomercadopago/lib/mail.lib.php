<?php
// Receipt delivery is separate from payment and stock transactions.
function mp_mail_ready(): bool {
    $from=getDolGlobalString('MAIN_MAIL_EMAIL_FROM');
    return !getDolGlobalInt('MAIN_DISABLE_ALL_MAILS')
        && getDolGlobalString('MAIN_MAIL_SENDMODE')==='smtps'
        && getDolGlobalString('MAIN_MAIL_SMTP_SERVER')!==''
        && getDolGlobalString('MAIN_MAIL_SMTPS_ID')!==''
        && getDolGlobalString('MAIN_MAIL_SMTPS_PW')!==''
        && filter_var($from,FILTER_VALIDATE_EMAIL)
        && !preg_match('/@(domain\.com|example\.(com|org|net))$/i',$from)
        && !getDolGlobalString('MAIN_MAIL_FORCE_SENDTO')
        && !getDolGlobalString('MAIN_MAIL_FORCE_NOT_SENDING_TO');
}
function mp_mail_status($sale): string {
    if(empty($sale->buyer_email))return 'Correo del comprador no registrado.';
    if(($sale->mail_status??'')==='sent')return 'Entregado al servidor de correo el '.$sale->mail_sent_at.'.';
    if(($sale->mail_status??'')==='sending')return 'Envío en curso o resultado incierto; revisar antes de reenviar.';
    if(!mp_mail_ready())return 'Pendiente: configure el correo saliente SMTP de Dolibarr.';
    if(($sale->mail_status??'')==='failed')return 'No se pudo enviar. '.$sale->mail_error;
    return 'Comprobante pendiente de envío automático.';
}
function mp_send_receipt($db,$id): void {
    global $dolibarr_main_data_root;
    if(!mp_mail_ready())return;
    $lock='demomp_mail_'.(int)$GLOBALS['conf']->entity.'_'.(int)$id;
    $r=mp_query($db,"SELECT GET_LOCK('".$lock."',0) locked");
    if(!(int)$db->fetch_object($r)->locked)return;
    try {
        $s=mp_sale($db,$id);
        if(!$s||$s->status!=='paid'||$s->environment!=='production'||!filter_var($s->buyer_email,FILTER_VALIDATE_EMAIL)
            ||!in_array($s->mail_status,['pending','failed'],true)||(int)$s->mail_attempts>=3)return;
        $file=$dolibarr_main_data_root.'/demomercadopago/'.basename($s->receipt_file);
        if(!is_file($file))throw new RuntimeException('PDF no disponible.');
        // Persist sending BEFORE SMTP. A process crash cannot trigger a blind duplicate.
        mp_query($db,"UPDATE ".MAIN_DB_PREFIX."demomercadopago_sale SET mail_status='sending',mail_attempts=mail_attempts+1,mail_error=NULL WHERE rowid=".(int)$id);
        require_once DOL_DOCUMENT_ROOT.'/core/class/CMailFile.class.php';
        $body='Gracias por tu compra.\n\nTu pago con Yape fue confirmado por Mercado Pago.\nPedido: '.$s->order_ref.'\nTotal pagado: S/ '.number_format($s->amount_cents/100,2).'\n\nAdjuntamos tu comprobante interno académico. No tiene validez tributaria.\n\nCafetería Demo';
        $body=str_replace('\\n',"\n",$body);
        $mail=new CMailFile('Comprobante de pago - '.$s->order_ref,$s->buyer_email,getDolGlobalString('MAIN_MAIL_EMAIL_FROM'),$body,[$file],['application/pdf'],['Comprobante-'.$s->order_ref.'.pdf']);
        if(!$mail->sendfile()) {
            // Do not expose SMTP responses/credentials in the checkout or logs.
            mp_query($db,"UPDATE ".MAIN_DB_PREFIX."demomercadopago_sale SET mail_status='failed',mail_error='El servidor de correo no aceptó el envío. Revise la configuración SMTP.',mail_next_try='".$db->idate(time()+300)."' WHERE rowid=".(int)$id);
            return;
        }
        mp_query($db,"UPDATE ".MAIN_DB_PREFIX."demomercadopago_sale SET mail_status='sent',mail_sent_at='".$db->idate(dol_now())."',mail_error=NULL,mail_next_try=NULL WHERE rowid=".(int)$id);
    } finally {mp_query($db,"SELECT RELEASE_LOCK('".$lock."')");}
}
