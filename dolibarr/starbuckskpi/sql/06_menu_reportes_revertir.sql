-- Devuelve el menú a la versión 1.1.0 (seis dashboards). Requiere también reinstalar el index.php anterior desde Git (commit 3ba3686).
START TRANSACTION;
DELETE FROM llx_menu WHERE module='starbucksdashboards' AND leftmenu IN ('starbuckskpi_dir','starbuckskpi_ope','starbuckskpi_ti','starbuckskpi_pred','starbuckskpi_guia','starbuckskpi_locales');
DELETE FROM llx_menu WHERE module='starbucksdashboards' AND type='left' AND leftmenu REGEXP '^starbuckskpi[1-6]$';
INSERT INTO llx_menu (menu_handler,entity,module,type,mainmenu,leftmenu,fk_menu,fk_mainmenu,fk_leftmenu,position,url,showtopmenuinframe,target,titre,prefix,langs,perms,enabled,usertype)
SELECT 'all',1,'starbucksdashboards','left','starbuckskpi',CONCAT('starbuckskpi',n),-1,'starbuckskpi',NULL,1000+n,CONCAT('/starbuckskpi/index.php?dashboard=',n),0,'',t,'','',
       '$user->hasRight("starbucksdashboards", "read")','isModEnabled("starbucksdashboards")',0
FROM (SELECT 1 n,'Inventario y abastecimiento' t UNION ALL SELECT 2,'Ventas y rentabilidad' UNION ALL SELECT 3,'Servicio y capacidad'
      UNION ALL SELECT 4,'Clientes y experiencia' UNION ALL SELECT 5,'Personal y tecnología' UNION ALL SELECT 6,'Gerencia') x;
UPDATE llx_menu SET url='/starbuckskpi/index.php?dashboard=1' WHERE module='starbucksdashboards' AND type='top' AND mainmenu='starbuckskpi';
COMMIT;
