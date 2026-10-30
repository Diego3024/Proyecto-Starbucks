# Julio 2026: continuidad de stock y demanda variable

Lote `SBJUL2026V1`, semilla `20260731`, 50 productos comerciales y seis sedes.
Parte de las 1.812 unidades comerciales del cierre de junio. Se conservan las
558 facturas previas de julio de la cohorte `SBPEDEMO261023`, por S/ 24.536,00
netos. Los documentos anteriores y sus pendientes no se modifican.

| Registro nuevo | Cantidad |
|---|---:|
| Facturas de venta / expediciones | 4.154 |
| Líneas de venta | 5.965 |
| Pedidos de clientes | 4.453 |
| Pedidos a proveedores | 259 |
| Recepciones / facturas de proveedor | 318 |
| Inventarios | 24 |
| Líneas de conteo | 619 |
| Movimientos de almacén | 6.776 |
| Incidencias del módulo Tickets | 119 |
| Pagos simulados | 3.974 |

Venta nueva neta **S/ 78.756,11**; con IGV **S/ 92.929,91**. Sumando la
cohorte previa, julio muestra **4.712 facturas y S/ 103.292,11 netos**.
Entre 59 y 199 ventas nuevas por día. Saldo comercial final 1.822; otras
928 unidades conservadas, total actual 2.750.

## Variación de la simulación

Se mantiene el modelo `site-week-hour-v2` de junio, con una nueva semilla:
preferencias mensuales y locales, oscilaciones semanales, promociones simuladas,
variación por hora y sensibilidad al precio. Son supuestos académicos, no datos
observados ni campañas oficiales. No se reordenan aleatoriamente los reportes.

Hay cuatro líderes por venta neta entre las cinco semanas y tres entre las
seis sedes. El líder del mes nuevo es Latte Macchiato, distinto del de junio;
también destacan Algarrobina Latte y Espresso por venta neta. Los reportes
incluyen los datos previos y respetan el criterio de importe o unidades.

## Reproducción y verificación

Respaldar y probar primero en una copia de la instalación del equipo. Los
verificadores mensuales concilian el saldo actual justo después de su carga;
no deben usarse para comparar ese saldo con un cierre anterior tras añadir
meses posteriores. El verificador de julio incluye el conjunto previo conocido
y los acumulados de inventario de esta instalación.

```sh
php scripts/academic/exportar_contexto_julio.php /ruta/htdocs /privado/contexto.json
python3 scripts/academic/generar_julio_2026.py --input /privado/contexto.json --output /privado/julio.json
php scripts/academic/cargar_julio_2026.php /ruta/htdocs /privado/julio.json base_copia --apply
php scripts/academic/verificar_julio_2026.php /ruta/htdocs base_copia
```

El importador valida el catálogo y el stock inicial, protege los documentos
previos con huellas y aplica el lote en una transacción. Sólo admite las
facturas previas conocidas de julio; rechaza registros ajenos o cargas parciales.
El certificado SHA-256 impide duplicar el lote. Se concilian importes, cobros,
recepciones, expediciones, inventarios, kárdex y objetos nativos del ERP.

Los planes, contextos y volcados son privados y no se publican en Git. No se
generan hechos nuevos fuera de julio, aunque las fechas previstas puedan
alcanzar agosto. No hay cobros externos, correos ni abonos bancarios. Se mantienen
las limitaciones académicas descritas en enero y los meses siguientes.
