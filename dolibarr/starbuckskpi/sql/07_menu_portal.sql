-- Portal 2.0.0: solo configuración de menú propiedad de este módulo.
-- Para instalaciones existentes con prefijo llx_. No modifica datos de negocio.
START TRANSACTION;
DELETE FROM llx_menu
 WHERE module='starbucksdashboards' AND type='left'
 AND leftmenu IN ('starbuckskpi_pred','starbuckskpi_guia');
UPDATE llx_menu SET titre='Área operativa',url='/starbuckskpi/reportes.php?area=operaciones'
 WHERE module='starbucksdashboards' AND type='left' AND leftmenu='starbuckskpi_ope';
UPDATE llx_menu SET titre='Área técnica',url='/starbuckskpi/reportes.php?area=ti'
 WHERE module='starbucksdashboards' AND type='left' AND leftmenu='starbuckskpi_ti';
COMMIT;
