# Simulación académica de enero de 2026

La carga `SBJAN2026V1` agrega un mes completo a la instalación de equipo. Usa los
50 productos comerciales existentes y seis almacenes/sedes del piloto. Excluye
el artículo de prueba de pago y los ocho artículos internos DEMO. No inventa
productos nuevos. Los clientes añadidos son ficticios y usan `example.invalid`.

## Resultado en la VM de equipo

| Registro de enero | Cantidad |
|---|---:|
| Facturas de venta | 3.156 |
| Líneas de venta | 4.557 |
| Pedidos de clientes, incluidos los pendientes | 3.384 |
| Expediciones | 3.156 |
| Cobros simulados enlazados a facturas | 3.000 |
| Pedidos a proveedores | 280 |
| Recepciones de proveedor | 353 |
| Facturas de proveedor | 353 |
| Inventarios cerrados | 24 |
| Líneas de conteo | 656 |
| Movimientos de almacén | 5.569 |
| Incidencias del módulo Tickets | 96 |
| Clientes ficticios añadidos | 1.350 |

Ventas sin IGV: **S/ 66.877,22**. Total con IGV: **S/ 78.914,40**. Las ventas
diarias oscilan entre 60 y 137. Quedan 1.407 unidades comerciales al cierre de
enero, además de las 928 unidades del conjunto anterior que se conservaron.
No se alteraron los 2.160 pedidos/facturas de junio a octubre.

Las seis sedes tienen distinta demanda. La simulación combina variación por día
de semana, menor actividad el 1 de enero, horas punta, bebidas frías en verano,
cestas con varios productos, descuentos ocasionales, clientes recurrentes y
compras aisladas. Son supuestos de una simulación, no estadísticas observadas.
Las existencias se abastecen antes de vender. Hay recepciones parciales, conteos
con pequeñas diferencias y pedidos pendientes al cierre. Los 156 comprobantes
sin cobro y todas las facturas de proveedor quedan a crédito.

Sólo se generan hechos de enero. Algunas fechas **previstas** de entrega o
vencimiento caen en febrero; no representan ventas ni recepciones de febrero.
No ejecutar las cargas SQL históricas para completar este mes.

## Herramientas y ejecución

Requiere el piloto existente `SBPEDEMO261023`, Dolibarr 24, PHP 8.3, MariaDB 10.11,
prefijo configurado y entidad 1. Los productos comerciales deben tener saldo
inicial cero y enero debe estar vacío. No es un importador para una empresa real.
Los identificadores se obtienen de la instalación; no se asumen IDs consecutivos.

1. Hacer una copia completa de la base y conservarla con acceso restringido.
2. Crear una copia de la base para probar el lote. El usuario de base configurado
   en Dolibarr necesita acceso a esa copia.
3. Exportar el contexto fuera de `htdocs` y del repositorio versionado:

```sh
php scripts/academic/exportar_contexto.php /ruta/dolibarr/htdocs /ruta/privada/contexto.json
python3 scripts/academic/generar_enero_2026.py --input /ruta/privada/contexto.json --output /ruta/privada/enero.json
```

4. Validar el catálogo, aplicar primero en la copia y conciliar:

```sh
php scripts/academic/cargar_enero_2026.php /ruta/dolibarr/htdocs /ruta/privada/enero.json nombre_base_copia
php scripts/academic/cargar_enero_2026.php /ruta/dolibarr/htdocs /ruta/privada/enero.json nombre_base_copia --apply
php scripts/academic/verificar_enero_2026.php /ruta/dolibarr/htdocs nombre_base_copia
```

5. Con una copia reciente de seguridad, aplicar los mismos comandos a la base
   de destino. Si Recepciones está desactivado, habilitarlo por el administrador
   de módulos o con el ayudante nativo, después de completar el lote:

```sh
php scripts/academic/habilitar_recepciones.php /ruta/dolibarr/htdocs nombre_base --apply
```

El ayudante usa la activación nativa de Dolibarr, registra sus permisos, menús y
plantilla; no crea entregas adicionales. En la VM se habilitó para poder abrir
las 353 fichas de recepción que antes no estaban disponibles.

La semilla por defecto es `20260130`. El plan contiene IDs privados y debe
guardarse fuera de Git. El verificador concilia el lote predeterminado del
equipo; sus cifras esperadas son específicas de ese catálogo y semilla.

## Integridad y límites

- La escritura usa una transacción, un bloqueo por base/lote y un certificado
  con SHA-256 en `sb_academic_load`. Repetir un lote completo idéntico no lo duplica.
  Un plan distinto con la misma marca, o un lote parcial, se rechaza.
- Se comprueban huellas de los registros anteriores y la configuración. Se
  actualizan los saldos de los productos comerciales y su costo promedio cuando
  estaba a cero, usando los costos simulados de las recepciones. Los costos de
  cada venta quedan guardados en sus líneas.
- Se insertan documentos y relaciones nativas en bloque, sin disparar acciones
  comerciales ni notificaciones. No se generan PDF, asientos bancarios,
  movimientos de Mercado Pago, correos ni cobros externos. No equivale a una
  venta fiscal o a dinero recibido.
- Los cobros simulados quedan en Pagos de Dolibarr, sin asignarlos a una cuenta
  bancaria. Las ventas no se atribuyen a un cierre de caja TakePOS inexistente.
- El mes es histórico. Stock muestra las existencias actuales; Inventario y
  Kárdex permiten consultar el corte del 31 de enero en los nuevos reportes.
- El código no cambia la tienda web, Vercel ni las versiones de infraestructura.
- Para recuperar un lote completo usar la copia de seguridad en una ventana de
  mantenimiento, conservando los cambios posteriores que correspondan. No
  borrar facturas sueltas ni volver a ejecutar otra semilla sobre el mismo lote.

## Validación

```sh
python3 -m unittest discover -s scripts/academic -p 'test_*.py' -v
php -l scripts/academic/cargar_enero_2026.php
php -l scripts/academic/verificar_enero_2026.php
php -l scripts/academic/exportar_contexto.php
php -l scripts/academic/habilitar_recepciones.php
```

Las pruebas cubren importes y redondeo, variación temporal, stock no negativo en
cada movimiento, conteos, entregas parciales, incidencias y repetibilidad. La
conciliación de base comprueba importes, cobros, relaciones, fechas, existencias,
compras, objetos nativos y, si está instalado el portal nuevo, sus totales.
La instalación de equipo también se revisó por HTTP autenticado.
