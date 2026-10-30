# Portal de reportes para Dolibarr

Versión **2.4.2 · 30/10/2026**. `reportes.php` reemplaza la interfaz anterior de 23 reportes por los tres diseños proporcionados por el equipo. Sus cifras proceden de la instalación actual; los generadores de los diseños no se incluyen.

### Área técnica conectada con los módulos nativos

En Alta dirección, los destacados se ordenan por ventas netas y se comparan con
otro ranking por unidades. Los precios altos pueden hacer que ambos líderes
difieran. Las posiciones dependen de las ventas del período y categoría, sin
rotaciones aleatorias de tarjetas. La carga de junio cambia la demanda simulada
por sede, semana y horario; no modifica las cifras de meses anteriores.

La entrada de Área técnica abre Incidencias y soporte. Pagos y trazabilidad consulta los pagos nativos, mientras que Consistencia evalúa las facturas normales válidas contra sus líneas y pagos asignados. Calidad de datos revisa las existencias frente al kárdex, los saldos negativos, productos sin unidad y pagos con asignaciones diferentes. Todas son consultas SELECT de la entidad activa.

Tickets muestra fecha de creación, estado actual, sede, responsable, severidad y resolución entre fechas registradas. No exporta mensajes, notas privadas ni direcciones de correo. El filtro mensual agrupa por creación; no reconstruye el estado que tenía el ticket en aquel mes. No se inventan SLA ni métricas de disponibilidad.

Los pagos nativos se identifican como registros del ERP, no autorizaciones de una pasarela ni abonos bancarios. Se representan una vez por pago aunque se asignen a varias facturas; cuando una operación de Mercado Pago ya representa el pago vinculado, se omite su fila nativa duplicada. Las facturas con saldo pendiente o pagos parciales válidos se distinguen de diferencias de importes o un estado «pagada» sin cobro. Anticipos sin asignar y notas de crédito no forman parte de la conciliación de facturas normales.

Notificaciones y correos de Mercado Pago sólo aparecen en la navegación si contienen registros (sus enlaces directos continúan disponibles). La pantalla de Calidad de datos informa las fuentes sin actividad. El período inicial depende de la última actividad de cada reporte, sin alterar una selección explícita del usuario. Los controles de calidad corresponden a la consulta actual y no muestran un filtro de mes que pudiera interpretarse como histórico. No acreditan respaldos, uptime, seguridad integral o salud física del servidor.

### Área operativa: calendario, cobros y kárdex

- La fecha se elige con calendario, incluidos días sin movimientos. Stock y lotes mantienen la fecha actual de consulta, visible y bloqueada, porque esas fuentes son saldos actuales.
- Cobros y cuadre muestra pagos asignados a facturas normales válidas, por fecha de pago, almacén de factura y medio. Un pago repartido entre varias facturas suma sólo cada importe asignado. No identifica el almacén como caja ni genera aperturas o cierres. Sin arqueo no hay diferencia calculada; anticipos sin asignar y notas de crédito quedan fuera de esta vista.
- Kárdex ofrece las vistas de consulta 12.1 (física) y 13.1 (valorizada), por un producto y un almacén. Incluye encabezado, saldo inicial, documento interno, operación, entradas, salidas y saldo final. Conserva la secuencia cronológica y exporta el saldo inicial junto con el detalle completo.
- La valoración de consulta usa promedio ponderado móvil: entradas al costo registrado y salidas al promedio existente. Los importes se calculan en céntimos; un costo histórico desconocido queda sin medición hasta agotar ese saldo. El precio de venta o el costo actual no sustituyen un costo histórico ausente.
- Los campos tributarios pendientes no se inventan: tipo de existencia, código de unidad, tipo/serie de comprobante. Las referencias internas y los códigos de operación sugeridos son académicos. Estos PDF/CSV no son archivos PLE ni acreditan cumplimiento tributario.

Referencia de diseño: [SUNAT, formatos 12.1 y 13.1, R.S. 234-2006](https://www.sunat.gob.pe/legislacion/superin/2006/234.htm). Una presentación electrónica requiere además datos y validaciones propios del [PLE](https://www.sunat.gob.pe/orientacion/librosRegistros-Electronicos/ayuda/inicial.html).

| Área | Vistas |
| --- | --- |
| Alta dirección | Resumen ejecutivo, ventas, productos, rentabilidad, clientes y recurrencia |
| Área operativa | Ventas facturadas del día, caja, stock/reposición, kárdex, inventario, pedidos/compras, lotes/vencimientos |
| Área técnica | Incidencias/soporte, pagos/trazabilidad, consistencia de documentos, calidad de datos; eventos/correos de pasarela cuando hay actividad |

Los filtros recalculan indicadores, gráficos y tablas. El detalle permite búsqueda, orden, paginación y consulta individual. CSV/PDF respetan filtros y búsqueda; los indicadores representan la selección completa de filtros. Se puede imprimir con el estilo del reporte. Las bibliotecas y licencias están en `portal/vendor`; no se requieren CDN ni servicios externos.

El logo proporcionado por el equipo se usa en las tres áreas. Los productos muestran fotos referenciales locales en rankings, tablas y detalles. `img/productos.json` relaciona las 59 referencias actuales con imágenes verificadas por SHA-256 y registra su procedencia: menú oficial para productos coincidentes e imágenes del proyecto para conceptos, packs y otros ejemplos. Algunas referencias académicas comparten una fotografía relacionada; no se presentan como una reproducción exacta. No se consultan servidores externos al abrir los reportes.

Para añadir las mismas fotos a las fichas nativas de Dolibarr, ejecutar primero la validación:

```bash
php scripts/dev/instalar-fotos-productos.php /var/www/dolibarr/htdocs
```

Para instalarlas, repetir con `--apply /ruta/de/respaldo-fuera-de-web`, usando una carpeta nueva y escribible. El script conserva fotos genuinas existentes, respalda los placeholders «nophoto» antes de retirarlos y genera las miniaturas nativas. No cambia precios, stock ni documentos de venta. En otras instalaciones con referencias adicionales detiene la aplicación hasta completar sus asociaciones. La columna «Foto» se puede activar en el selector de columnas de la lista de productos.

## Fuentes y criterios

- `lib/portal-datos.php` realiza consultas SELECT con prefijo de tablas y entidad de la sesión. El HTML y `?datos=1` requieren sesión y permiso `starbucksdashboards.read`. No hay caché compartida; las respuestas son privadas y sin almacenamiento.
- Ventas: facturas normales válidas, estados 1/2; los importes son netos en PEN. No incluye borradores, notas de crédito ni anticipos. Una factura con varias líneas cuenta una vez. Recurrencia significa más de una factura por cliente en la selección.
- Margen bruto: venta neta menos costo histórico `buy_price_ht` de las líneas. No equivale a utilidad neta. Un costo ausente impide presentar margen; no se sustituye por cero. Los meses parciales se comparan con el mes anterior completo y se advierte en pantalla.
- Stock: saldo físico actual por producto/almacén activo. Valor referencial con PMP o costo registrado, sin valorar stock positivo sin costo. Mínimos: propiedad por almacén, cohorte `sbpe_sede_producto` si existe o mínimo del producto. No reconstruye stock histórico.
- Kárdex: movimientos nativos; el saldo inicial suma los anteriores al mes y el final aplica entradas/salidas hasta el corte, incluso en meses sin movimientos. No se mezclan productos con distintas unidades.
- Pedidos: líneas abiertas de clientes y proveedores, descontando expediciones/recepciones confirmadas; usa el vínculo de almacén de la cohorte cuando existe. El conteo de documentos elimina duplicados. No reconstruye el estado histórico de pedidos cerrados posteriormente.
- Inventario: último día de conteos finalizados (`status=2`) hasta el corte. Lotes: saldo positivo actual y fecha `eatby`; conserva `sellby` por separado. No cambia existencias ni regulariza diferencias.
- Área técnica: Tickets, pagos, facturas y controles nativos, además de `demomercadopago` cuando tiene actividad. Las facturas nativas se contrastan con sus líneas y cobros; sus saldos pendientes se distinguen de fallos. La pasarela conserva la evaluación de su flujo directo pagado/sincronizado. Correos enmascarados y errores externos resumidos. No cubre anticipos sin asignar ni notas de crédito.

**Disponibilidad de fuentes:** la VM de equipo tiene cobros e inventarios de la carga académica de enero a septiembre. Sus cobros nativos se muestran aunque no exista un cierre de caja; los importes de apertura, declarado y diferencia quedan sin medición. Las facturas pendientes no se consideran cobros. No hay operaciones de Mercado Pago ni Culqi instalado. Una fuente vacía se informa como tal, sin interpretarla como conciliación correcta. El portal no cobra, reintenta, envía correo ni llama a pasarelas.

Ventas y kárdex leen líneas de factura y movimientos por páginas de 2.000 filas con cursor por ID y un ID máximo tomado al iniciar la lectura, conservando los filtros de entidad. Los ordena por fecha e ID antes de devolverlos, incluso cuando se cargan meses retroactivos. Evita retener otra copia completa de las filas SQL y admite el historial acumulado por encima de 50.000 filas por fuente. El resultado completo todavía se transmite al navegador; para historiales mucho mayores se necesitará paginar también la interfaz. Los cursores admitidos son sólo los IDs internos de línea de factura y movimiento; cualquier otro cursor se rechaza. Las demás fuentes mantienen el límite de 50.000 filas y rechazan excederlo en lugar de mostrar totales truncados. Verificado en Dolibarr 24.0.1, PHP 8.3 y MariaDB 10.11 de Ubuntu. No se modifica el núcleo del ERP, la tienda ni Vercel.

## Actualizar después de aprobar el PR

1. Respaldar el código del módulo y actualizar la rama principal.
2. Copiar con `sudo bash scripts/dev/copiar-reportes.sh /var/www/dolibarr/htdocs`. El helper conserva un respaldo; incluye bibliotecas y licencias. No carga datos ni ejecuta SQL.
3. Actualizar el menú reactivando StarbucksDashboards desde la configuración de módulos, o aplicar `sql/07_menu_portal.sql` sobre la base de la instalación. Ese SQL solo retira las dos entradas antiguas y renombra las áreas existentes; usa el prefijo `llx_` por defecto. No ejecutar el antiguo `06_menu_reportes.sql` después.
4. Entrar a `custom/starbuckskpi/reportes.php` con el permiso de consulta y revisar las tres áreas. Los enlaces antiguos con áreas retiradas abren Alta dirección.

La vista `starbuckskpi_preview` de la VM es independiente y sirve para revisar el PR; no registra otro módulo ni sustituye el principal antes de aprobarlo. No se incluyen credenciales, volcados ni datos privados en Git.

## Comprobar

```bash
node --test tests/reportes/*.test.cjs
php tests/reportes/adapter.test.php
php tests/reportes/verificar-datos.php /var/www/dolibarr/htdocs
```

La última comprobación se ejecuta en el entorno del ERP y solo permite SELECT: compara totales de facturas y concilia stock/kárdex por producto y almacén. Las demás pruebas usan datos aislados; no cargan fixtures en el ERP. El workflow `reportes-portal.yml` comprueba sintaxis PHP 8.3, JavaScript, cálculos, plantillas vacías, escape de etiquetas, adaptación técnica, instaladores y contenido del paquete sin credenciales de la VM.

Los antiguos `lib/reportes-datos.php`, `lib/peru.php` y recursos de cálculo quedan como compatibilidad para herramientas existentes; `reportes.php` ya no los usa ni muestra el catálogo anterior. No se ejecutan los SQL históricos de carga al actualizar.

## Locales de la tienda web (se conserva de la integración web)

El comprador elige su local (departamento) al pagar en la tienda web; se guarda en `llx_demomp_web_cart.local_code` y en la nota del pedido. La lista vive en `llx_demomp_local` (25 departamentos, `dolibarr/demomercadopago/sql/locales_web.sql`) y se administra en **Reportes Starbucks → Locales de la tienda web** (`locales.php`; altas y desactivación solo para administradores). El local es opcional para el puente: la tienda que no lo envía sigue funcionando igual.
