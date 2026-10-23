<?php
/**
 * Academic Starbucks reporting prototype for Dolibarr.
 * Report cards query the local Dolibarr instance and identify unavailable KPIs.
 */
include_once DOL_DOCUMENT_ROOT.'/core/modules/DolibarrModules.class.php';

class modStarbucksDashboards extends DolibarrModules
{
    public function __construct($db)
    {
        $this->db = $db;
        $this->numero = 509921;
        $this->rights_class = 'starbucksdashboards';
        $this->family = 'other';
        $this->module_position = '95';
        $this->name = 'StarbucksDashboards';
        $this->description = 'Seis dashboards académicos con indicadores consultados en Dolibarr';
        $this->version = '1.1.0';
        $this->const_name = 'MAIN_MODULE_STARBUCKSDASHBOARDS';
        $this->picto = 'chart-bar';
        $this->dirs = array();
        $this->config_page_url = array();
        $this->depends = array();
        $this->requiredby = array();
        $this->conflictwith = array();
        $this->langfiles = array();
        $this->module_parts = array();
        $this->const = array();
        $this->tabs = array();
        $this->dictionaries = array();
        $this->boxes = array();
        $this->rights = array();
        $this->menu = array();

        $this->rights[0] = array(50992101, 'Consultar dashboards Starbucks', 'r', 1, 'read');

        $this->menu[] = array(
            'fk_menu' => '0', 'type' => 'top', 'titre' => 'Reportes Starbucks',
            'prefix' => img_picto('', $this->picto, 'class="pictofixedwidth"'),
            'mainmenu' => 'starbuckskpi', 'leftmenu' => '',
            'url' => '/starbuckskpi/index.php?dashboard=1', 'position' => 1000,
            'enabled' => 'isModEnabled("starbucksdashboards")',
            'perms' => '$user->hasRight("starbucksdashboards", "read")',
            'user' => 0
        );

        $labels = array(
            1 => 'Inventario y abastecimiento',
            2 => 'Ventas y rentabilidad',
            3 => 'Servicio y capacidad',
            4 => 'Clientes y experiencia',
            5 => 'Personal y tecnología',
            6 => 'Gerencia'
        );
        foreach ($labels as $number => $label) {
            $this->menu[] = array(
                'fk_menu' => 'fk_mainmenu=starbuckskpi', 'type' => 'left',
                'titre' => $label, 'mainmenu' => 'starbuckskpi',
                'leftmenu' => 'starbuckskpi'.$number,
                'url' => '/starbuckskpi/index.php?dashboard='.$number,
                'position' => 1000 + $number,
                'enabled' => 'isModEnabled("starbucksdashboards")',
                'perms' => '$user->hasRight("starbucksdashboards", "read")',
                'user' => 0
            );
        }
    }

    public function init($options = '')
    {
        return $this->_init(array(), $options);
    }

    public function remove($options = '')
    {
        return $this->_remove(array(), $options);
    }
}
