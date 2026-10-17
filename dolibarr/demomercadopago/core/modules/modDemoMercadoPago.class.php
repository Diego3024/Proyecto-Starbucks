<?php
include_once DOL_DOCUMENT_ROOT.'/core/modules/DolibarrModules.class.php';
class modDemoMercadoPago extends DolibarrModules {
 public function __construct($db) {
  $this->db=$db; $this->numero=509923; $this->rights_class='demomercadopago'; $this->family='other'; $this->module_position='97';
  $this->name='DemoMercadoPago'; $this->description='Caja académica Yape con Mercado Pago: pruebas y cobros reales, pedido, stock y PDF';
  $this->version='1.4.0'; $this->const_name='MAIN_MODULE_DEMOMERCADOPAGO'; $this->picto='shopping-cart';
  $this->dirs=['/demomercadopago']; $this->config_page_url=['setup.php@demomercadopago'];
  $this->depends=['modProduct','modStock','modSociete','modCommande','modFacture','modBanque'];
  $this->requiredby=[]; $this->conflictwith=[]; $this->langfiles=[]; $this->module_parts=[]; $this->const=[]; $this->tabs=[]; $this->dictionaries=[]; $this->boxes=[];
  $this->rights=[[50992301,'Usar caja Mercado Pago de pruebas','r',0,'use']];
  $this->menu=[['fk_menu'=>'0','type'=>'top','titre'=>'Caja Mercado Pago','mainmenu'=>'demomercadopago','leftmenu'=>'','url'=>'/demomercadopago/index.php','position'=>1002,'enabled'=>'isModEnabled("demomercadopago")','perms'=>'$user->hasRight("demomercadopago", "use")','user'=>0]];
 }
 public function init($options='') {
  $sql='CREATE TABLE IF NOT EXISTS '.MAIN_DB_PREFIX.'demomercadopago_sale (rowid INTEGER NOT NULL AUTO_INCREMENT PRIMARY KEY, entity INTEGER NOT NULL DEFAULT 1, fk_commande INTEGER NOT NULL, fk_product INTEGER NOT NULL, fk_entrepot INTEGER NOT NULL, fk_soc INTEGER NOT NULL, qty DOUBLE NOT NULL, amount_cents INTEGER NOT NULL, status VARCHAR(32) NOT NULL DEFAULT \'pending\', provider_id VARCHAR(128) DEFAULT NULL, provider_status VARCHAR(64) DEFAULT NULL, attempt_key VARCHAR(64) DEFAULT NULL, token_hash VARCHAR(64) DEFAULT NULL, charge_id VARCHAR(128) DEFAULT NULL, fk_facture INTEGER DEFAULT NULL, fk_paiement INTEGER DEFAULT NULL, stock_before DOUBLE DEFAULT NULL, stock_after DOUBLE DEFAULT NULL, receipt_file VARCHAR(255) DEFAULT NULL, error_message VARCHAR(255) DEFAULT NULL, datec DATETIME NOT NULL, date_paid DATETIME DEFAULT NULL, UNIQUE KEY uk_demomp_order(fk_commande), UNIQUE KEY uk_demomp_charge(charge_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4';
  if (!$this->db->query($sql)) {$this->error=$this->db->lasterror();return -1;}
  return $this->_init([],$options);
 }
 public function remove($options='') {return $this->_remove([],$options);}
}
