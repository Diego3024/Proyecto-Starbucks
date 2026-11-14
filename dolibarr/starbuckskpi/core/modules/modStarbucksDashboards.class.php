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
        $this->description = 'Portal de reportes conectado a Dolibarr: Alta dirección, Área operativa, Área técnica y Anticipar (incluye los reportes del dashboard de 24 y el asesor con voz)';
        $this->version = '2.8.0';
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
            'url' => '/starbuckskpi/reportes.php?area=direccion', 'position' => 1000,
            'enabled' => 'isModEnabled("starbucksdashboards")',
            'perms' => '$user->hasRight("starbucksdashboards", "read")',
            'user' => 0
        );

        $areas = array(
            'dir' => array('direccion', 'Alta dirección'),
            'ope' => array('operaciones', 'Área operativa'),
            'ti' => array('ti', 'Área técnica'),
            'ant' => array('anticipar', 'Anticipar'),
            // Administración de los locales que elige el comprador en la tienda web (parte web, se conserva).
            'locales' => array('', 'Locales de la tienda web')
        );
        $position = 1000;
        foreach ($areas as $key => $area) {
            $this->menu[] = array(
                'fk_menu' => 'fk_mainmenu=starbuckskpi', 'type' => 'left',
                'titre' => $area[1], 'mainmenu' => 'starbuckskpi',
                'leftmenu' => 'starbuckskpi_'.$key,
                'url' => $area[0] === '' ? '/starbuckskpi/locales.php' : '/starbuckskpi/reportes.php?area='.$area[0],
                'position' => ++$position,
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
