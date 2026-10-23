# Carga académica de inventario y ventas

Aplicada el 22 de octubre de 2026 en Dolibarr 24.0.1 / MariaDB 10.11.

## Resultado comprobado

- Catálogo público: 51 productos (50 comerciales del prototipo y uno de prueba).
- Los 51 tienen existencias físicas entre 40 y 90 unidades en ALM-PIL-LIM.
  La disponibilidad web descuenta las reservas de carritos activos.
- `PRUEBA-YAPE-1SOL` conserva su referencia histórica; su nombre visible es
  **Producto de prueba Yape - S/ 2.00**, precio final S/ 2,00 y stock 40.
- El mínimo configurado para nuevos pedidos web pasa a S/ 2,00. Los pedidos ya
  creados conservan sus importes originales; no se alteran pagos anteriores.
- 30 clientes ficticios con correos `example.invalid`.
- 240 pedidos cerrados/facturados, 240 facturas pagadas mediante registros de
  efectivo **simulado**, 240 pagos enlazados y 489 líneas (706 unidades vendidas).
- 51 entradas de abastecimiento simulado y 489 salidas de inventario, todas
  trazables mediante el lote `SBDEMO261022`. Se abasteció lo necesario para las
  ventas históricas y para dejar inventario disponible hoy.
- Ventas registradas en los 50 productos comerciales; el artículo de prueba se
  excluye de la serie histórica y queda disponible para compras reales.

**Es una serie sintética determinista, no evidencia de ventas reales de Starbucks
ni de dinero recibido.** No se invocó Mercado Pago, no se crearon abonos bancarios,
no se enviaron correos y no se generaron PDFs durante la carga.

## Distribución de las compras añadidas

| Mes de 2026 | Compras SIM | Importe SIM (PEN) |
| --- | ---: | ---: |
| Enero | 12 | 615,43 |
| Febrero | 18 | 1 053,68 |
| Marzo | 24 | 1 386,08 |
| Abril | 15 | 1 097,57 |
| Mayo | 28 | 2 018,16 |
| Junio | 36 | 1 836,50 |
| Julio | 22 | 1 307,63 |
| Agosto | 31 | 1 720,89 |
| Septiembre | 25 | 1 555,56 |
| Octubre (hasta el 21) | 29 | 1 793,56 |
| **Total** | **240** | **14 385,06** |

Ticket promedio SIM: S/ 59,94. Noviembre y diciembre no tienen ventas generadas;
no se cargaron operaciones futuras. La estacionalidad y los descuentos de 0, 5 o
10 % fueron diseñados para practicar analítica, no inferidos de datos reales.

## Dónde verlos

- [Dashboard de ventas](http://localhost/dolibarr/custom/starbuckskpi/index.php?dashboard=2&year=2026):
  selector de año, barras por mes, tabla de importes y cinco productos más vendidos.
  Se muestran por separado las facturas del lote SIM y las otras facturas de la instancia.
- [Estadísticas nativas de facturas](http://localhost/dolibarr/compta/facture/stats/index.php?year=2026).
- [Estadísticas nativas de pedidos](http://localhost/dolibarr/commande/stats/index.php?year=2026).
- Los indicadores existentes que consultan facturas, clientes o stock ya leen
  estos registros. Costos, encuestas, tickets, proveedores y capacidad requieren
  sus propios datos; la serie de ventas no rellena esos indicadores con cifras ficticias.

No sumar pedidos + facturas + pagos: representan etapas de las mismas 240 compras.
Los conteos nativos incluyen los documentos anteriores y pueden incluir borradores.
Tras la carga hay 264 pedidos y 249 facturas, de las cuales 248 están marcadas
pagadas. Ese estado incluye simulaciones y no demuestra un cobro bancario real.

## SQL para pegar en MariaDB

**Ya fue ejecutado en esta laptop.** Se conserva para reproducir la demostración.
Seleccionar primero la base correcta y conservar un backup. Requiere el catálogo
previamente importado, prefijo `llx_`, entidad 1, moneda PEN y almacén configurado
para la tienda. No es un instalador genérico para cualquier versión de Dolibarr.

```sql
USE dolibarr;
SOURCE /home/blas/Documents/Codex/2026-09-29/n/work/Proyecto-Starbucks/dolibarr/seed-academic-sales.sql;
```

No se copia `mariadb>` al ejecutar. Alternativamente desde Bash:

```bash
mariadb -u TU_USUARIO -p dolibarr < /home/blas/Documents/Codex/2026-09-29/n/work/Proyecto-Starbucks/dolibarr/seed-academic-sales.sql
```

Para validar sin conservar los cambios, sobre una base que aún no tenga el lote:

```sql
SET @sb_dry_run=1;
SOURCE /home/blas/Documents/Codex/2026-09-29/n/work/Proyecto-Starbucks/dolibarr/seed-academic-sales.sql;
SET @sb_dry_run=0;
```

El generador `python3 scripts/generate-academic-sales.py` solo escribe el archivo
SQL. No conecta ni ejecuta cambios. El SQL usa transacción, rollback por error,
bloqueo de inventario compartido con el checkout y comprobaciones de consistencia.
Una segunda ejecución reconoce el lote completo y no duplica ni repone stock;
un lote parcial aborta para que se revise antes de continuar.

Referencias `SIM-P-*`, `SIM-F-*`, `SIM-COBRO-*`, notas públicas/privadas y
`import_key=SBDEMO261022` permiten reconocer los registros. Se usan tablas nativas
con relaciones pedido → factura → pago y movimientos de stock. La importación
SQL no dispara los eventos de los módulos ni equivale a emitir comprobantes fiscales.

## Verificaciones y respaldo

- Se validó con rollback antes de aplicar y se reejecutó después: no duplicó.
- Coinciden totales de líneas, facturas y pagos; stock agregado = stock por almacén.
- Los 24 pedidos, 9 facturas y 8 pagos preexistentes conservaron conteos e importes.
- Mercado Pago conserva sus 20 registros e importe acumulado anterior; ninguna
  venta SIM se insertó en sus tablas ni será procesada por su conciliador.
- Las APIs local y Vercel devolvieron 51 productos con stock, prueba S/ 2,00 y
  mínimo S/ 2,00. No se hizo un cobro real para verificar estos cambios.
- Copia **privada local**, fuera de Git:
  `runtime/backups/dolibarr-before-academic-sales-20261022.sql` (permisos 600).
  Contiene la base completa anterior y configuración privada; no compartirla ni
  restaurarla sobre compras posteriores sin revisar qué se perdería.

GitHub puede contener el generador, el SQL sintético y el módulo de reportes.
El backup, sesiones de administración y credenciales quedan excluidos.
