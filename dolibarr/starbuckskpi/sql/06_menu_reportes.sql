-- Menú del dashboard de reportes (módulo starbucksdashboards, versión 1.2.0). Idempotente.
-- Equivale a lo que define core/modules/modStarbucksDashboards.class.php al reactivar el módulo.
START TRANSACTION;
UPDATE llx_menu SET url='/starbuckskpi/reportes.php?area=direccion'
 WHERE module='starbucksdashboards' AND type='top' AND mainmenu='starbuckskpi';
-- El dashboard anterior (seis entradas starbuckskpi1..6) se retira: index.php redirige a reportes.php.
DELETE FROM llx_menu WHERE module='starbucksdashboards' AND type='left' AND leftmenu REGEXP '^starbuckskpi[1-6]$';
INSERT INTO llx_menu (menu_handler,entity,module,type,mainmenu,leftmenu,fk_menu,fk_mainmenu,fk_leftmenu,position,url,showtopmenuinframe,target,titre,prefix,langs,perms,enabled,usertype)
SELECT 'all',1,'starbucksdashboards','left','starbuckskpi',k,-1,'starbuckskpi',NULL,p,IF(a='','/starbuckskpi/locales.php',CONCAT('/starbuckskpi/reportes.php?area=',a)),0,'',t,'','',
       '$user->hasRight("starbucksdashboards", "read")','isModEnabled("starbucksdashboards")',0
FROM (SELECT 'starbuckskpi_dir' k,1001 p,'direccion' a,'Alta dirección' t UNION ALL SELECT 'starbuckskpi_ope',1002,'operaciones','Operaciones'
      UNION ALL SELECT 'starbuckskpi_ti',1003,'ti','Sistemas y soporte TI' UNION ALL SELECT 'starbuckskpi_pred',1004,'predictivo','Anticipar (predictivo)'
      UNION ALL SELECT 'starbuckskpi_guia',1005,'guia','Cómo leer los reportes' UNION ALL SELECT 'starbuckskpi_locales',1006,'','Locales de la tienda web') n
WHERE NOT EXISTS (SELECT 1 FROM llx_menu m WHERE m.module='starbucksdashboards' AND m.leftmenu=n.k);
COMMIT;
