-- Portal 2.5.0: entrada «Anticipar» del menú izquierdo (área predictiva). Idempotente; solo menú de este módulo.
-- Equivale a reactivar StarbucksDashboards. Para instalaciones existentes con prefijo llx_.
START TRANSACTION;
INSERT INTO llx_menu (menu_handler,entity,module,type,mainmenu,leftmenu,fk_menu,fk_mainmenu,fk_leftmenu,position,url,showtopmenuinframe,target,titre,prefix,langs,perms,enabled,usertype)
SELECT 'all',1,'starbucksdashboards','left','starbuckskpi','starbuckskpi_ant',-1,'starbuckskpi',NULL,1004,'/starbuckskpi/reportes.php?area=anticipar',0,'','Anticipar','','',
       '$user->hasRight("starbucksdashboards", "read")','isModEnabled("starbucksdashboards")',0
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM llx_menu m WHERE m.module='starbucksdashboards' AND m.leftmenu='starbuckskpi_ant');
UPDATE llx_menu SET position=1005 WHERE module='starbucksdashboards' AND type='left' AND leftmenu='starbuckskpi_locales';
COMMIT;
