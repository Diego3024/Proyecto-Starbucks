# Datos académicos de febrero de 2026

Lote `SBFEB2026V1`, semilla `20260228`. Se genera sobre las existencias actuales
del catálogo comercial al terminar enero, no sobre saldo cero. Usa los mismos
50 productos y seis sedes, con clientes recurrentes de enero y nuevos ficticios.
Las notas y referencias identifican la simulación; no se realizan cobros externos.

| Registro nuevo | Cantidad |
|---|---:|
| Facturas de venta / expediciones | 3.235 |
| Pedidos de clientes | 3.456 |
| Pedidos a proveedores | 252 |
| Recepciones / facturas de proveedor | 296 |
| Inventarios | 24 |
| Movimientos de almacén | 5.523 |
| Incidencias | 96 |
| Pagos simulados enlazados | 3.064 |

Ventas netas S/ 65.112,26; con IGV S/ 76.831,53. Hay entre 75 y 174 ventas diarias.
Saldo inicial comercial: 1.407; saldo final comercial: 1.444 unidades. Los otros
productos conservan sus existencias. Los pendientes anteriores conservan su
estado: no se inventan cierres, pagos ni recepciones de pedidos de enero.

El generador usa los 28 días de febrero, variación por sede, día y horario y un
incremento simulado el 14 de febrero. Las reposiciones descuentan el stock inicial.
Los costos proceden del promedio existente. Compras, facturas, salidas y conteos
quedan relacionados. Las fechas previstas pueden alcanzar marzo; no se generan
hechos de ese mes.

## Ejecución

Antes de aplicar, guardar una copia completa y probar en una base clonada con
las mismas versiones de la instalación del equipo. El contexto privado contiene
`products` (incluido `pmp`), `customers` (IDs y marca de carga), `suppliers`,
`sedes` y `stock` (`fk_product`, `fk_entrepot`, `reel`) del catálogo comercial.
No incluirlo en Git. Se requiere enero completo y febrero sin facturas.

```sh
php scripts/academic/exportar_contexto_febrero.php /ruta/htdocs /privado/contexto.json
python3 scripts/academic/generar_febrero_2026.py --input /privado/contexto.json --output /privado/febrero.json
php scripts/academic/cargar_febrero_2026.php /ruta/htdocs /privado/febrero.json base_copia --apply
php scripts/academic/verificar_febrero_2026.php /ruta/htdocs base_copia
```

Tras conciliar la copia, repetir con la base de destino. El importador verifica
que el stock inicial siga coincidiendo, preserva los documentos previos mediante
huellas de contenido y escribe en una transacción. El certificado con SHA-256
evita duplicados; un lote distinto con la misma marca se rechaza. El verificador
comprueba las cifras del catálogo y semilla de equipo, fechas, importes, cobros,
existencias acumuladas enero-febrero, recepciones, inventarios y objetos nativos.
Los inventarios de enero conservan sus conteos históricos, aunque el saldo actual
ahora corresponde al cierre de febrero. El verificador de enero no debe usarse
para comparar ese conteo con el saldo actual después de cargar febrero.

Las herramientas y limitaciones generales están en `datos-enero-2026.md`.
No se cambia la tienda ni Vercel. Fusionar el PR no aplica los datos automáticamente.
