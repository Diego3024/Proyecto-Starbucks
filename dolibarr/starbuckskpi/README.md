# Reportes Starbucks para Dolibarr

**Estado vigente (versión 1.2.0, 29/10/2026):** el menú «Reportes Starbucks» abre `reportes.php`, el dashboard aprobado por el equipo. Tiene 24 reportes:
- los 18 descriptivos de la cohorte, más Pareto y ABC;
- los tres de integración web: 21 pedidos y cobros, 22 trazabilidad, 23 incidencias y comprobantes;
- el 24, clientes potenciales de la tienda web: total y por local (departamento), segmentos caliente/tibio/frío, origen y acción sugerida.

Está organizado en cinco pestañas: Alta dirección, Operaciones, Sistemas y soporte TI, Anticipar (predictivo) y Cómo leer. El dashboard anterior de seis pestañas se retiró: `index.php` solo redirige al área equivalente de `reportes.php` (el código antiguo queda en Git, commit 3ba3686, y en el respaldo del instalador).

- `reportes.php`: página y punto de datos `?datos=1` (JSON, solo lectura, caché de 15 minutos en `DOL_DATA_ROOT/starbuckskpi`).
- `lib/reportes-datos.php`: todas las consultas; reutiliza `sb_pe_sql()` de `lib/peru.php`. `lib/reportes-vista.php`: estructura HTML.
- `js/sb-calculos.js` (fórmulas), `js/sb-catalogo.js` (reportes, KPI y deducciones), `js/sb-app.js` (interfaz). Usa Chart.js 3.7.1, el que trae Dolibarr.
- **Filtros:** fechas de hasta 800 días o acceso rápido por mes o año; sede; canal (Tienda, Recojo, Delivery, Web); comparación con el período anterior o el mismo período del año anterior; datos web «Simulación académica» u «Operación real».
- `sql/04_estructura_web_simulada.sql`: tablas `sbpe_web_*` y `sbpe_carga`. `sql/06_menu_reportes.sql`: menú, con su `…_revertir.sql`.

**Instalar** en esta laptop:

```bash
sudo bash scripts/reportes-peru/instalar_modulo.sh
```

Después, si el menú no está actualizado, cargar `sql/06_menu_reportes.sql` en MariaDB. En la VM del equipo usar `sudo bash scripts/dev/copiar-reportes.sh /var/www/dolibarr/htdocs` (ahora incluye `.js`). Datos y límites: [README de cohorte](../../scripts/reportes-peru/README.md). Guía: [Windows con VM Linux](../../docs/equipo/GUIA_WINDOWS_VM.md).

**Límites:**
- Los datos son sintéticos.
- Las facturas no tienen cobro.
- El predictivo usa métodos simples con su error de prueba; no son modelos entrenados.
- Las metas del semáforo son propuestas del equipo.

**Locales de la tienda web (30/10/2026):** el comprador elige su local (departamento) al pagar; se guarda en `llx_demomp_web_cart.local_code` y en la nota del pedido. La lista vive en `llx_demomp_local` (25 departamentos, `dolibarr/demomercadopago/sql/locales_web.sql`) y se administra en **Reportes Starbucks → Locales de la tienda web** (`locales.php`; altas y desactivación solo para administradores). El filtro «Local web» del dashboard aplica a los reportes 21–24. El local es opcional para el puente: la tienda publicada que aún no lo envía sigue funcionando igual.
