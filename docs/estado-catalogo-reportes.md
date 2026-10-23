# Catálogo y reportes de la instalación piloto

Comprobación inicial: 22 de octubre de 2026, Dolibarr 24.0.1.

**Actualización posterior:** ya se aplicó la carga de stock y 240 ventas SIM.
El resultado vigente, conteos por mes y SQL reproducible están en
[carga-academica-ventas.md](carga-academica-ventas.md). Los conteos que siguen
documentan el estado anterior a esa carga.

## Catálogo

Se añadieron 30 referencias del menú de Starbucks Perú: 13 cafés calientes,
9 cafés fríos y 8 pastries. La API de la tienda devuelve 51 productos en venta:
50 referencias comerciales del prototipo y una referencia de prueba Yape.
Los tres insumos internos no forman parte del catálogo público. Los 30 productos
nuevos tienen stock cero. El catálogo y el carrito leen precios/existencias de
Dolibarr, también al entrar por el túnel o por Vercel si su puente está conectado.

Las definiciones reproducibles y sus fuentes están en
`dolibarr/demomercadopago/web-products.json`. El importador
`scripts/import-catalog.py --apply` crea solo las referencias ausentes usando
los formularios nativos con CSRF y contraseña interactiva. Una segunda ejecución
en la instalación piloto añadió cero referencias.

## Documentos por mes de 2026

| Mes | Pedidos, incluidos borradores | Facturas, incluidos borradores | Facturas marcadas pagadas |
| --- | ---: | ---: | ---: |
| Enero–junio | 0 | 0 | 0 |
| Julio | 0 | 1 | 1 |
| Agosto | 0 | 1 | 1 |
| Septiembre | 1 | 2 | 1 |
| Octubre | 22 | 5 | 5 |
| Total al 22/10 | 23 | 9 | 8 |

No se ha cargado una serie de 100 compras históricas. Una factura marcada como
pagada puede ser un registro académico; este estado por sí solo no demuestra un
cobro real de Mercado Pago. Pedidos, facturas y pagos pueden corresponder a la
misma operación, por lo que no se suman como compras diferentes.

Consulta reproducible, sin cambios de datos:

```bash
python3 scripts/audit-monthly-reports.py --year 2026
```

Fuente: estadísticas nativas de pedidos y facturas, filtro de estado 2 para
facturas pagadas. Se usa la fecha del documento, no la fecha del abono bancario.

## Dashboards

El módulo `dolibarr/starbuckskpi` reúne seis dashboards con 21 tarjetas. En esta
revisión, siete tarjetas muestran valores y catorce indican sin medición.
Diez tarjetas tienen consultas implementadas; tres de ellas aún no tienen
registros necesarios (por ejemplo lotes o tickets).

Las consultas disponibles describen existencias bajas, productos sin stock,
órdenes de proveedor por estado, importes facturados recientes, importe medio,
clientes con facturas repetidas, tickets por estado y conteos operativos.
Las estadísticas nativas añaden cantidades, importes y promedios por mes y año.

Los costos/márgenes, encuestas, tiempos prometidos/reales, capacidad por turno,
monitorización y modelos predictivos requieren información adicional. Las
recomendaciones de las tarjetas son propuestas del informe, no resultados
calculados por un modelo ni evidencia de operaciones reales de Starbucks.
