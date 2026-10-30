# Acuerdo de rediseño (implementado el 29/10/2026)

**Estado:** el equipo aprobó el prototipo. Está integrado en `dolibarr/starbuckskpi/reportes.php` (versión 1.2.0): tres áreas, más Anticipar (predictivo) y Cómo leer; 23 reportes, incluidos 21–23 con datos web simulados (`sbpe_web_*`) o la operación real; filtros de canal, año anterior y fuente web. Los datos se completaron para 2025–2026 (ver la extensión EXT2526 en scripts/reportes-peru/README.md). El dashboard anterior (index.php de seis pestañas, css/dashboard.css, lib/reports.php, live.php y sales-history.php) se retiró; index.php redirige al nuevo. El texto de abajo es el acuerdo original.


Referencia visual: https://original-star-view-hub.base44.app . La aplicación usa DEMO-BASE44; sus cifras no se cargan al ERP. El código del prototipo no se ha importado a este repositorio.

- Tres áreas: Alta dirección, Operaciones y Sistemas y soporte TI. TI no significa supervisión táctica del negocio.
- Mantener 18 descriptivos existentes y Pareto/ABC, sin duplicar reportes por vistas derivadas. Predicción de demanda, riesgo de abandono y simulación siguen pendientes.
- Añadir después de validar fuentes: pedidos/cobros web, trazabilidad, incidencias/comprobantes. No hay fixture web sintético completo validado todavía.
- Cuatro KPI y dos gráficos por portada; hasta tres alertas y dos observaciones, con detalle progresivo. Tooltips breves accesibles y panel de metodología.
- Cada reporte declara fuente, fórmula, unidad, corte, filtros y limitaciones. Gráfico, tabla, CSV y observación usan el mismo contexto.
- Separar cohorte SBPEDEMO261023, piloto SBDEMO261022, TEST y producción. No deducir canal web de environment: distinguir por llx_demomp_web_cart.
- Ventas facturadas no son cobros. sync_failed puede ser pago aprobado con sincronización local pendiente. receipt_file no prueba PDF legible; mail_sent_at no prueba recepción.
- Pareto: facturas válidas, catálogo físico completo, unidades y acumulado. ABC: valor de venta/costo histórico, costos faltantes como pendientes. Saldo de stock actual, no reconstrucción histórica.
- Revisión Base44 del 27/10: corregidos ayuda, observaciones de una sede, conteo y fuente fijada. Aún revisar textos de fichas vendibles frente a catálogo completo, mes al corte frente a mes completo y reemplazar KPI fijo 80 % por cantidad de productos para alcanzarlo.
- No repetir los seeds en instalaciones cargadas; cambios estructurales mediante migraciones incrementales revisadas. No usar credenciales de producción para desarrollo.

Archivos de partida: index.php y css/dashboard.css para UI; lib/reports.php y core/modules/modStarbucksDashboards.class.php para catálogo/menús; lib/peru.php y lib/peru-views.json para consultas nacionales; lib/pareto.php y lib/abc.php para esos análisis. Las relaciones de integración están en dolibarr/demomercadopago/lib y sus tablas locales, no en la cohorte nacional.
