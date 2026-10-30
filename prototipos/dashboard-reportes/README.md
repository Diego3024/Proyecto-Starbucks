# Prototipo del dashboard de reportes (ya integrado en Dolibarr)

El dashboard aprobado vive en el módulo: `dolibarr/starbuckskpi/reportes.php`. Esta carpeta sirve para verlo **sin Dolibarr**, generar el archivo único para compartir y ejecutar las pruebas. Usa los **mismos** archivos del módulo mediante el enlace simbólico `modulo/ → ../../dolibarr/starbuckskpi`.

- `datos/consultas.php` imprime las consultas de `lib/reportes-datos.php`.
- `datos/exportar_datos.py` las ejecuta en modo solo lectura y escribe `datos/dataset.js`. En esta laptop usa `runtime/db_task.py`; en otra VM: `SB_SQL_CMD="mariadb -u USUARIO -p dolibarr --batch --raw"`.
- `empaquetar.py` genera `dist/Prototipo_reportes_Dolibarr.html`: un solo archivo con datos, scripts y Chart.js, que se abre sin servidor.
- Para verlo en local: `python3 -m http.server 8765 --bind 127.0.0.1 --directory prototipos/dashboard-reportes` y abrir http://127.0.0.1:8765/.

## Pruebas

```bash
python3 runtime/php_task.py prototipos/dashboard-reportes/pruebas/referencias.php > prototipos/dashboard-reportes/pruebas/referencias.json
python3 prototipos/dashboard-reportes/datos/exportar_datos.py
node prototipos/dashboard-reportes/pruebas/verificar.cjs
```

`referencias.php` calcula los valores con las funciones PHP y las vistas SQL del módulo; `verificar.cjs` comprueba que el navegador obtiene lo mismo. Resultado del 29/10/2026: **32/32 OK**, entre ellas:
- el período predeterminado (701 ventas, 161 web);
- el año 2025 (6.064 ventas, OTIF 52,3 %, puntualidad 71,0 %);
- Cusco en el primer semestre de 2026;
- Pareto y ABC de octubre de 2026 y diciembre de 2025;
- los estados web al corte;
- 1.656 reportes calculados en 144 combinaciones de filtros sin valores indefinidos.

La ruta PHP de Dolibarr (`sb_rep_dataset`) produce las mismas 19 tablas, valor por valor, que el exportador del prototipo.

## Límites

- Datos sintéticos de la cohorte `SBPEDEMO261023` con la extensión `EXT2526`, del 01/01/2025 al 23/10/2026.
- Las facturas no tienen cobro.
- Los reportes web usan `sbpe_web_*`, una simulación separada de los cobros reales. En «Operación real» se muestran los 11 pedidos reales (17 al 24/10/2026) con su estado actual, sin filtro de fechas: la operación solo registra el estado de hoy y continúa después del corte de la cohorte.
- Las metas del semáforo (90/90/85 %, y disponibilidad 99,95 %) son propuestas.
