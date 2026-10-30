# Datos académicos de marzo de 2026

Lote `SBMAR2026V1`, semilla `20260331`. Continúa desde las 1.444 unidades
comerciales finales de febrero. Usa los 50 productos existentes, seis sedes,
clientes recurrentes de enero/febrero y clientes nuevos ficticios.

| Registro nuevo | Cantidad |
|---|---:|
| Facturas de venta / expediciones | 3.774 |
| Pedidos de clientes | 4.041 |
| Pedidos a proveedores | 295 |
| Recepciones / facturas de proveedor | 388 |
| Inventarios | 24 |
| Líneas de conteo | 650 |
| Movimientos de almacén | 6.485 |
| Incidencias de Tickets | 104 |
| Pagos simulados enlazados | 3.607 |

Venta neta: S/ 77.832,22. Con IGV: S/ 91.841,14. Entre 76 y 219 ventas por día.
Existencias comerciales finales: 1.529 unidades. Las otras 928 unidades del
catálogo interno se conservan. Se preservan documentos y pendientes anteriores;
no se inventan pagos, cierres ni recepciones para esos pendientes.

La simulación incluye los 31 días, variación por sede, día, hora y cesta,
compras parciales y diferencias pequeñas de conteo. Las compras descuentan el
saldo inicial. No se generan hechos de abril; algunas fechas previstas de
entrega o vencimiento sí pueden alcanzarlo. No representa operaciones reales.

## Aplicar en otra instalación del equipo

Respaldar la base y probar en una copia. El catálogo y los saldos deben coincidir
con los del contexto privado. Se requiere marzo sin facturas.

```sh
php scripts/academic/exportar_contexto_marzo.php /ruta/htdocs /privado/contexto.json
python3 scripts/academic/generar_marzo_2026.py --input /privado/contexto.json --output /privado/marzo.json
php scripts/academic/cargar_marzo_2026.php /ruta/htdocs /privado/marzo.json base_copia --apply
php scripts/academic/verificar_marzo_2026.php /ruta/htdocs base_copia
```

Sólo tras conciliar la copia, aplicar el mismo plan en la base de destino. El
certificado SHA-256 impide duplicados y rechaza otro plan con la misma marca.
La transacción comprueba huellas de documentos anteriores y saldo inicial.
El verificador concilia los importes de la semilla y catálogo del equipo, el
kárdex acumulado enero-marzo, los conteos, cobros y objetos nativos.

El contexto y el plan permanecen fuera de Git. No se usan pasarelas ni correo,
no se crean abonos bancarios y no se cambia la tienda web. Las limitaciones y
procedimientos generales están en `datos-enero-2026.md` y `datos-febrero-2026.md`.
Los verificadores de meses previos no se deben usar para comparar su conteo
histórico con las existencias actuales posteriores a marzo.
