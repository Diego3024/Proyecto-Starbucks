# Reportes descriptivos Perú — adaptación aplicada el 24/10/2026

## Resultado en esta laptop

**La carga ya fue ejecutada. No hace falta ejecutar nuevamente el SQL.**

Se adaptó `01_cargar_descriptivos_peru.sql` proporcionado por el equipo. El original requería una base nueva y vacía y reutilizaba IDs desde 1; ejecutarlo directamente sobre `dolibarr` habría provocado conflictos. Su copia se conserva sin cambios y con SHA-256 `86421be6b99ec241416fe2fa2342216115531dd2d3d4c52a7373fe72bcbee73b`.

La adaptación primero cargó tablas aisladas `zzpe_*`, validó los datos y luego trasladó la cohorte a las tablas nativas, desplazando cada ID y todas sus referencias con el máximo de la tabla destino. Las tablas de preparación se eliminaron después de la validación. Se conservó un respaldo privado anterior a la carga.

La cohorte tiene la marca **SBPEDEMO261023**, entidad 1 y corte reproducible **23/10/2026**. Representa seis sedes ficticias de Perú: Lima, Arequipa, Cusco, Trujillo, Chiclayo y Piura. **No es información real de Starbucks Perú.**

| Registro | Cantidad añadida |
|---|---:|
| Sedes / almacenes ficticios | 6 |
| Clientes ficticios | 120 |
| Proveedores ficticios | 3 |
| Productos internos para la cohorte | 8 |
| Pedidos de venta nativos | 2.160 |
| Facturas de venta nativas | 2.160 |
| Órdenes a proveedores | 36 |
| Recepciones auxiliares | 48 |
| Lotes | 18 |
| Registros de merma | 18 |
| Incidentes de quiebre | 3 |
| Tickets nativos | 72 |
| Encuestas | 308 |
| Franjas de capacidad / dotación | 2.520 |
| Intervalos de monitoreo | 618 |
| Tablas auxiliares nuevas | 14 |
| Vistas SQL nuevas | 38, incluidas las 18 descriptivas |

### Distribución de ventas

| Mes de 2026 | Facturas | Neto sin IGV (S/) | Total con IGV (S/) |
|---|---:|---:|---:|
| Junio, desde el 26 | 90 | 3.881,40 | 4.580,05 |
| Julio | 558 | 24.536,00 | 28.952,50 |
| Agosto | 558 | 24.407,80 | 28.801,21 |
| Septiembre | 540 | 23.675,70 | 27.937,35 |
| Octubre, hasta el 23 | 414 | 18.216,30 | 21.495,24 |
| **Total** | **2.160** | **94.717,20** | **111.766,35** |

Son 18 ventas diarias en el archivo recibido. Las diferencias de cantidad mensual responden a los días cubiertos; no demuestran por sí solas estacionalidad. Los importes varían por composición de compra. Las franjas de capacidad y el monitoreo cubren los últimos 30 días; no se extrapolan al resto del historial.

## Qué cambió en Dolibarr

Entrada: `http://localhost/dolibarr/custom/starbuckskpi/index.php?dashboard=1&mainmenu=starbuckskpi`

- Las 18 tarjetas descriptivas ahora consultan las tablas nativas `llx_*` y las auxiliares `sbpe_*` del archivo recibido.
- Filtros por fecha inicial, fecha final y sede, conservados al cambiar entre las seis pestañas.
- El período predeterminado es **24/09/2026–23/10/2026**: 540 ventas, S/ 23.738,90 netos y S/ 28.011,92 con IGV. El enlace **Ver los 120 días cargados** amplía el historial completo.
- Cada tarjeta incluye un gráfico, sus métricas, el nombre de la vista SQL y un desplegable de evidencia con hasta 12 filas. La descarga CSV incluye todas las filas de la selección.
- Ventas incluye una tabla mensual y un enlace a las facturas nativas con referencia `DEMO-F…`. Por ejemplo, `DEMO-F000001` quedó con ID 493 en esta instalación; los IDs pueden cambiar en otra base.
- Se corrigieron consolidaciones: ticket ponderado por transacciones, OTIF por órdenes exigibles, puntualidad por pedidos evaluables, CSAT por respuestas y disponibilidad por segundos observados. Los clientes nacionales se deduplican entre sedes.
- Los filtros usan CTE de solo lectura. No modifican la configuración global ni los filtros de otros usuarios. Las vistas SQL directas conservan el período predeterminado.
- Una entrega posterior al corte no se utiliza para calificar retrospectivamente el cumplimiento. Sin monitoreo se muestra **Sin medición**, no 100 %.
- Los dos reportes predictivos (`3.7.1.4`, `3.7.4.2`) y la simulación (`3.7.6.3`) permanecen explícitamente pendientes.

## Separación de datos y límites

Las ventas anteriores, los registros de Mercado Pago, sus credenciales y el stock del catálogo operativo se conservaron. Se comprobó la igualdad de los registros previos en 21 tablas antes y después de la carga, incluidos `llx_const`, `llx_demomercadopago_sale`, `llx_paiement` y `llx_paiement_facture`.

Esta cohorte añade facturas **sin pago** (`paye=0`); no crea cobros, no llama a Mercado Pago, no envía correos y no genera nuevos cargos reales. En las listas nativas aparecen como documentos académicos. Los dashboards nuevos no mezclan esta cohorte nacional con el conjunto piloto anterior `SBDEMO261022` ni con las compras reales.

Los ocho SKU de esta cohorte son productos internos DEMO con `tosell=0`, en seis almacenes distintos. Se adaptó la vista de inventario para incluirlos explícitamente por su pertenencia a la cohorte. **El catálogo vendible original conserva sus 51 productos y su stock.** La carga nacional no añade esos ocho productos al checkout público ni les permite cobrarse por Mercado Pago.

El stock y los lotes muestran saldos actuales, cuya carga inicial es del 23/10/2026. Cambiar las fechas filtra las salidas, incidentes y mermas, pero no reconstruye saldos históricos. Los costos son supuestos de la muestra, sin recetas reales. Contribución no equivale a utilidad neta. Las alertas son reglas calculadas con rol y estado sugeridos; no existe todavía un flujo persistente de notificaciones o atención. Las recepciones, encuestas, dotación y monitoreo se modelan en tablas auxiliares; no son telemetría real ni nuevas pantallas de captura completas.

## Archivos

En `dolibarr/starbuckskpi/sql/`:

1. `original_descriptivos_peru.sql`: fuente recibida, para base nueva según sus comentarios. **No ejecutarlo en la base operativa**.
2. `01_cargar_descriptivos_peru_adaptado.sql`: carga completa adaptada para una instalación Dolibarr 24 existente con prefijo `llx_`, entidad 1. Se detiene ante una cohorte ya instalada y no duplica datos.
3. `02_estructura_adicional_peru.sql`: únicamente las 14 tablas y 38 vistas nuevas; requiere las tablas nativas. Para estudiar o crear la estructura en una copia vacía, no para repetirla aquí.
4. `03_verificar_descriptivos_peru.sql`: consultas de solo lectura para verificar cantidades, importes, documentos, stock y vistas.
5. `dependencias_reportes_peru.csv`: las tablas nativas y auxiliares de cada uno de los 18 reportes.

En `scripts/reportes-peru/`:

- `adaptar.py`, `generar_migracion.py`: generan el SQL adaptado y las definiciones de vistas a partir del original, sin credenciales.
- `instalar_modulo.sh`: instala los cambios PHP/CSS en el módulo previamente activado, con respaldo del código.
- `verificar_reportes.php`: comprobaciones de solo lectura usando credenciales en variables del proceso; no las guarda en GitHub.

## Reproducir en OTRA copia de Dolibarr

**No repetir en la base de esta laptop; ya está aplicado.**

1. Respaldar la base y el módulo. Instalar Dolibarr 24 y activar el módulo original `starbuckskpi` y sus permisos. No copiar secretos de producción a compañeros.
2. Desde la raíz del repositorio, regenerar solo si se modificó el original:

```bash
python3 scripts/reportes-peru/generar_migracion.py
```

3. Cargar con un usuario que tenga permisos de creación de tablas, vistas y rutinas sobre esa base. Ejecutar desde la terminal, no pegar SQL suelto en Bash. Ejemplo para una instalación local con administrador MariaDB por socket:

```bash
sudo mariadb dolibarr < dolibarr/starbuckskpi/sql/01_cargar_descriptivos_peru_adaptado.sql
sudo bash scripts/reportes-peru/instalar_modulo.sh
sudo mariadb dolibarr < dolibarr/starbuckskpi/sql/03_verificar_descriptivos_peru.sql
```

No usar `--force`: ante un error se debe detener la carga. Las inserciones finales son transaccionales, pero el DDL de MariaDB realiza commits implícitos; si la carga falla a mitad de instalación, revisar el error y restaurar la copia de seguridad antes de reintentar. No vaciar tablas nativas para resolver una colisión. Una repetición intencionada se probó y fue rechazada antes de insertar datos.

## Verificaciones realizadas

- Los 18 reportes tienen filas en el período predeterminado.
- Los seis dashboards responden correctamente autenticados; el CSV filtrado de Arequipa contiene 90 transacciones de esa sede.
- Los 120 días contienen 2.160 ventas y cada sede contiene 360; la selección de fechas/sede no altera `sbpe_config`.
- Una fecha sin datos produce cero ventas y disponibilidad sin medición.
- Sin diferencias entre importes de facturas y suma de líneas.
- Sin diferencias entre saldo por producto/almacén y suma de movimientos, ni entre saldos de productos con lotes y sus lotes.
- Los registros operativos anteriores permanecen intactos. No quedan tablas `zzpe_*`.
- PHP validado, revisión visual y evidencia del resumen de gerencia guardada en el paquete del USB.

## Pareto mensual añadido el 24/10/2026

En **Ventas y rentabilidad** se añadió un Pareto adicional, con acceso desde Gerencia. Su alcance difiere de las 18 tarjetas de cohorte: consulta **todos los productos físicos de la entidad** y las líneas de todas sus facturas de venta nativas validadas o pagadas, incluidas las ventas nuevas del TPV, de caja o de la tienda web cuando generan una factura válida. No restringe por marca de importación. Los pedidos sin factura validada, borradores y facturas abandonadas no cuentan. Las notas de crédito no se descuentan; es un ranking de unidades brutas vendidas.

- Selector independiente **Mes del Pareto** (mes completo), combinado con la sede superior. Las ventas sin asignación a una sede ficticia solo se incluyen al seleccionar todas las sedes.
- Todos los productos aparecen, incluidos los de cero unidades; actualmente son **62**, también con los productos internos e insumos registrados. No existe recorte a un top 10. El gráfico se desplaza horizontalmente y la tabla presenta el ranking completo.
- Barras descendentes por unidades, línea acumulada con eje derecho de 0–100 % y referencia del 80 %. El grupo destacado incluye el producto que alcanza o supera ese umbral. No se presupone una distribución 80/20.
- Las cifras se consultan nuevamente al abrir el reporte o pulsar **Ver mes**; no es una imagen ni un total fijo. Las altas de productos también se incorporan en la siguiente consulta.
- Un mes sin ventas conserva el catálogo a cero y muestra los porcentajes sin medición.
- Verificación de octubre de 2026: **1.331 unidades, 38 productos con venta, 7 productos para alcanzar el 80 %**. Comparación contra suma directa de `llx_facturedet`, y pruebas de mes vacío y filtro de sede. El resto de tarjetas continúa utilizando la cohorte descrita arriba.

Código: `dolibarr/starbuckskpi/lib/pareto.php`. Prueba de solo lectura: `scripts/reportes-peru/verificar_pareto.php` (las mismas variables de conexión del verificador anterior). El instalador del módulo incluye el nuevo archivo.

## Análisis ABC de inventario añadido el 24/10/2026

El dashboard **Inventario** (`dashboard=1`) incluye un análisis ABC para los **62 productos** de la entidad. Permite elegir el mes y la sede, y clasifica por **venta neta sin IGV** (criterio predeterminado) o por **costo histórico consumido** (`qty × buy_price_ht`). Los resultados se recalculan al consultar; usan facturas de venta de tipo 0 validadas o pagadas (`fk_statut` 1 o 2). Las notas de crédito quedan excluidas.

- La dona aparece al inicio y su tamaño representa la participación de cada clase en el **valor**, no la cantidad de productos. El conteo de productos se muestra en la leyenda y en el detalle.
- A agrupa el valor hasta aproximadamente el 80 %, B el tramo siguiente hasta el 95 % y C el resto. El producto que cruza cada umbral permanece en el grupo que lo alcanza; por eso los porcentajes reales varían y no implican una proporción fija de productos.
- Para octubre de 2026, con venta neta sin IGV, A contiene 6 productos y S/ 16.055,10 (81,11 %); B, 7 productos y S/ 2.799,02 (14,14 %); y C, 49 productos y S/ 939,75 (4,75 %).
- En el criterio de costo histórico, los productos con líneas vendidas sin costo histórico válido quedan **PENDIENTES** y se excluyen del denominador. En octubre hay 30 productos pendientes; las clases restantes son parciales y sus porcentajes reflejan únicamente los costos disponibles.
- La columna de stock muestra el saldo actual por almacén o sede; no reconstruye existencias históricas. El análisis no modifica el stock ni genera compras.

Código: `dolibarr/starbuckskpi/lib/abc.php`. Verificación de solo lectura: `scripts/reportes-peru/verificar_abc.php`.

## Extensión 2025–2026 (EXT2526), aplicada el 29/10/2026

A pedido del usuario, que veía meses con muchas ventas y otros casi vacíos, se completaron datos sintéticos **directamente en MariaDB** para todo 2025 y 2026, hasta el corte del 23/10/2026. Antes de cargarlos se hizo un respaldo completo: `runtime/backups/dolibarr-antes-extension-2025-2026-20261029-205651.sql.gz`.

**Archivos:**
- Generador determinista: `scripts/reportes-peru/generar_extension_2025_2026.py`.
- Estructura: `dolibarr/starbuckskpi/sql/04_estructura_web_simulada.sql`.
- SQL generado y su reversión, privados, en `runtime/extension-2025-2026/`. La reversión se probó: restauró los conteos originales y los invariantes.

**Contenido:**
- **Ventas:** 10.206 nuevas (8.944 de tienda, recojo y delivery entre el 01/01/2025 y el 25/06/2026, y 1.262 web pagadas). Tienen tendencia, estacionalidad (julio y diciembre altos), feriados, día de la semana y horas reales.
  - La canasta es igual a la de la cohorte (ticket de ≈ S/ 44 en 2026; precios 2025 un 5 % menores).
  - Cada venta tiene pedido, factura, enlace pedido→factura, `sbpe_venta` y movimiento de stock.
  - Hay 210 clientes nuevos: 60 de tienda que abandonan y 150 de la web.
- **Inventario simulado:**
  - 1.495 órdenes de compra con 4.053 recepciones, de 3 proveedores con distinta confiabilidad (OTIF 2025: 52 %).
  - 156 quiebres reales cuando el stock llegó a cero, y 581 mermas.
  - Ajustes de cierre: **`llx_product_stock` quedó exactamente igual** y la suma de movimientos coincide con el saldo.
- **Canal WEB (desde el 01/09/2025):**
  - 1.531 pedidos en `sbpe_web_pedido` (1.262 pagados, 4 pagos sin sincronizar al corte, 128 cancelados, 64 expirados, 73 rechazados).
  - 1.591 intentos de pago y 202 incidencias, 7 abiertas al corte. Incluye una falla SMTP simulada en marzo de 2026 y una semana inestable del 15 al 23/10.
  - **No se tocaron `llx_demomercadopago_sale` ni `llx_demomp_web_cart`**: el conciliador de producción no ve estos datos y no hay cobros.
- **Auxiliares hasta el 23/09/2026:** 53.004 franjas de capacidad, 12.010 intervalos de monitoreo (con fallas de PAGOS en noviembre de 2025 y de CONEXIÓN en Cusco en marzo de 2026), 1.427 encuestas y 322 reclamos. Así no cambian los auxiliares del período predeterminado.
- **Trazabilidad:** usa el lote `SBPEDEMO261023` para que las vistas lo incluyan, con referencias `DEMOX-*`, `inventorycode` `SBPEDEMO261023-EXT`, `module_source` `zzpe_sbpe_demo_ext` y el registro `sbpe_carga` con código `EXT2526`.

**Verificaciones:**
- Sin diferencias entre las facturas y sus líneas, los pedidos y sus facturas, los enlaces y los pedidos web y sus facturas.
- Stock, ventas de Mercado Pago, pagos, `llx_const`, la cohorte original (2.160 / S/ 94.717,20) y el piloto (240) quedaron **idénticos**.
- En el período predeterminado, merma, reclamos, OTIF y quiebres no cambian; las ventas pasan de 540 a 701 por el canal WEB.
- `verificar_reportes.php` ahora excluye el canal WEB al contar la cohorte original.

**No repetir la carga:** el SQL se detiene si `sbpe_carga` ya tiene `EXT2526`.

## Entrega del código actual y portabilidad

El dashboard v1.2.0 de 23 reportes está incluido en el repositorio. Para instalarlo en una copia del equipo, seguir `docs/equipo/ACTUALIZACION_REPORTES_23.md`: cohorte base, estructura web 04, código y menú. Las referencias anteriores a seis dashboards y predictivos pendientes describen el estado histórico.

Los generadores EXT2526 y EXT2526P son fuentes del trabajo realizado, **no instaladores portables**: conservan IDs y relaciones de la laptop. El respaldo actual confirma ambas marcas y las tablas de locales/registros. No repetir las cargas en la base principal. Resolver los IDs y validar una migración en una copia nueva antes de usarlos en otro equipo.

Los datasets y referencias SQL exportados del prototipo se mantienen fuera de Git. El código actual de reportes requiere también las estructuras operativas de integración, aunque estén vacías y con cobros deshabilitados. Prepararlas en la VM según agente.md; no se comparten credenciales ni datos de producción.

## Clientes potenciales y local de atención (EXT2526P, 29–30/10/2026)

Respaldo previo: `runtime/backups/dolibarr-antes-locales-y-potenciales-20261029-215124.sql.gz`. Generador: `scripts/reportes-peru/generar_potenciales_web.py` (reversión en `runtime/extension-2025-2026/06_revertir_potenciales_web.sql`).

- 25 locales (departamentos del Perú, códigos ISO 3166-2:PE) en `llx_demomp_local`, cada uno con la sede simulada que lo atiende.
- 478 registros web en `sbpe_web_registro` (fecha, origen, local y consentimiento de promociones): 258 clientes web existentes y 220 prospectos nuevos, creados como **Prospecto** nativo de Dolibarr (`llx_societe.client=2`, `DEMO-P001…`).
- 160 pedidos web sin pago de esos prospectos (abandonados, cancelados o con pago rechazado) y local asignado a todos los pedidos web simulados.
- Al corte 23/10/2026: 224 potenciales (16 calientes, 40 tibios, 168 fríos) y S/ 7.282,54 en pedidos sin pagar; igual a SQL en `pruebas/verificar.cjs`.
- Stock, pagos, configuración, cohorte y piloto quedaron idénticos. No se tocaron las tablas de cobro reales salvo la columna opcional `local_code`.
