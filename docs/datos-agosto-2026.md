# Agosto 2026: demanda variable e historial completo de almacén

Lote `SBAUG2026V1`, semilla `20260831`, 50 productos comerciales y seis sedes.
Parte de las 1.822 unidades comerciales del cierre de julio. Se conservan las
558 facturas previas de agosto de la cohorte `SBPEDEMO261023`, por S/ 24.407,80
netos. Los documentos anteriores y sus pendientes permanecen intactos.

| Registro nuevo | Cantidad |
|---|---:|
| Facturas de venta / expediciones | 4.413 |
| Líneas de venta | 6.387 |
| Pedidos de clientes | 4.724 |
| Pedidos a proveedores | 274 |
| Recepciones / facturas de proveedor | 334 |
| Inventarios | 24 |
| Líneas de conteo | 619 |
| Movimientos de almacén | 7.260 |
| Incidencias del módulo Tickets | 123 |
| Pagos simulados | 4.197 |

Venta nueva neta **S/ 85.484,78**; con IGV **S/ 100.871,62**. Sumando la
cohorte previa, agosto muestra **4.971 facturas y S/ 109.892,58 netos**.
Entre 83 y 226 ventas nuevas por día. Saldo comercial final 1.869; otras
928 unidades conservadas, total actual 2.797.

## Variación de la simulación

Se mantiene el modelo `site-week-hour-v2`, con una nueva semilla: preferencias
mensuales y locales, oscilaciones semanales, promociones simuladas, horario y
sensibilidad al precio. Son supuestos académicos, no campañas oficiales ni
estadísticas observadas. Los reportes usan las ventas efectivas.

Hay tres líderes por venta neta entre las cinco semanas y tres entre las seis
sedes. Por importe del lote nuevo lidera Mocha; por unidades, Americano. Los
rankings mensuales incluyen también los documentos previos cuando corresponda.

## Lectura del historial

Con agosto hay 55.997 movimientos de almacén acumulados, por encima del límite
anterior de 50.000. El PR #2 incorpora lectura por páginas de 2.000 movimientos
con cursor por ID y máximo inicial, manteniendo los filtros de entidad. Luego
ordena por fecha e ID para conservar el cálculo histórico del kárdex. Se evita
retener otra copia completa de las filas SQL; el resultado completo se sigue
transmitiendo al navegador. Las demás fuentes conservan su límite y rechazan
excederlo sin presentar totales truncados.

## Reproducción

Respaldar y probar en una copia de la instalación del equipo. El verificador
incluye el conjunto previo conocido y los acumulados de esta instalación.
Acepta una ruta opcional al adaptador para probarlo en la copia antes de
publicarlo en el módulo.

```sh
php scripts/academic/exportar_contexto_agosto.php /ruta/htdocs /privado/contexto.json
python3 scripts/academic/generar_agosto_2026.py --input /privado/contexto.json --output /privado/agosto.json
php scripts/academic/cargar_agosto_2026.php /ruta/htdocs /privado/agosto.json base_copia --apply
php scripts/academic/verificar_agosto_2026.php /ruta/htdocs base_copia /privado/modulo/lib/portal-datos.php
```

El importador comprueba catálogo, stock inicial y huellas de documentos previos.
Aplica en una transacción y el certificado SHA-256 evita duplicados. Rechaza
facturas ajenas a la cohorte previa conocida o cargas parciales. Se concilian
importes, cobros, recepciones, expediciones, inventarios, movimientos y objetos
nativos. Los verificadores de meses anteriores no deben comparar sus cierres
históricos con saldos actuales después de cargar meses posteriores.

Planes, contextos y volcados permanecen privados, fuera de Git. No se generan
hechos nuevos fuera de agosto, aunque fechas previstas puedan alcanzar
septiembre. No hay cobros externos, correos, abonos bancarios ni cambios de
tienda/Vercel. Siguen aplicando los límites académicos documentados en enero.
