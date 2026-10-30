# Septiembre 2026: demanda variable y ventas completas

Lote `SBSEP2026V1`, semilla `20260930`, 50 productos comerciales y seis sedes.
Parte de las 1.869 unidades comerciales del cierre de agosto. Se conservan las
540 facturas previas de septiembre de la cohorte `SBPEDEMO261023`, por
S/ 23.675,70 netos. Los documentos anteriores y sus pendientes no se modifican.

| Registro nuevo | Cantidad |
|---|---:|
| Facturas de venta / expediciones | 4.077 |
| Líneas de venta | 5.920 |
| Pedidos de clientes | 4.346 |
| Pedidos a proveedores | 255 |
| Recepciones / facturas de proveedor | 331 |
| Inventarios | 24 |
| Líneas de conteo | 586 |
| Movimientos de almacén | 6.767 |
| Incidencias del módulo Tickets | 127 |
| Pagos simulados | 3.864 |

Venta nueva neta **S/ 80.143,43**; con IGV **S/ 94.564,77**. Sumando la
cohorte previa, septiembre muestra **4.617 facturas y S/ 103.819,13 netos**.
Entre 68 y 250 ventas nuevas por día. Saldo comercial final 1.918; otras
928 unidades conservadas, total actual 2.846.

## Variación de la simulación

El modelo `site-week-hour-v2` conserva preferencias mensuales y locales,
oscilaciones semanales, promociones simuladas, horario y sensibilidad al precio.
La nueva semilla produce cuatro líderes por importe entre cinco semanas y
cinco entre las seis sedes. En el lote nuevo lidera Pumpkin Latte caliente
por importe y Latte por unidades. No son campañas oficiales ni estadísticas
observadas. Los rankings se calculan con las ventas registradas.

Las pruebas del catálogo artificial permiten que un producto fuerte repita
liderazgo; verifican cambios del líder y del grupo de tres destacados, además
de repetibilidad, fechas, entregas parciales y stock sin negativos. No se
fuerzan ganadores ni se cambian rankings para satisfacer una cuota semanal.

## Lectura del historial

Con septiembre hay 54.110 líneas de venta y 62.764 movimientos acumulados.
El PR #2 extiende la lectura por páginas de 2.000 filas a las líneas de factura,
usando su ID como cursor y un máximo inicial. Mantiene los filtros de entidad,
estado y tipo de factura, así como las líneas sin producto y las notas de costo
desconocido. Después ordena ventas y movimientos por fecha e ID, incluso para
meses retroactivos. No se retiene otra copia completa de filas SQL.

El resultado completo se transmite al navegador; para historiales mucho mayores
se necesitará paginar también la interfaz. Las demás fuentes mantienen su límite
de 50.000 filas y rechazan excederlo sin devolver totales truncados. El adaptador
técnico reconoce la cohorte de septiembre como académica.

## Reproducción

Respaldar y probar en una copia de la instalación del equipo. Los verificadores
incluyen los acumulados y cohortes previas conocidos de esta instalación.

```sh
php scripts/academic/exportar_contexto_septiembre.php /ruta/htdocs /privado/contexto.json
python3 scripts/academic/generar_septiembre_2026.py --input /privado/contexto.json --output /privado/septiembre.json
php scripts/academic/cargar_septiembre_2026.php /ruta/htdocs /privado/septiembre.json base_copia --apply
php scripts/academic/verificar_septiembre_2026.php /ruta/htdocs base_copia /privado/modulo/lib/portal-datos.php
```

El importador comprueba catálogo, stock inicial y huellas de documentos previos.
Aplica en una transacción y el certificado SHA-256 evita duplicados. Rechaza
facturas ajenas a la cohorte previa conocida o cargas parciales. El verificador
concilia importes, impuestos, cobros, recepciones, expediciones, conteos,
movimientos y objetos nativos. Los verificadores de meses anteriores no deben
comparar cierres históricos con saldos actuales de meses posteriores.

Los planes, contextos y volcados permanecen privados, fuera de Git. No se crean
hechos nuevos fuera de septiembre, aunque fechas previstas puedan alcanzar
octubre. No hay cobros externos, correos, abonos bancarios ni cambios a la
tienda o Vercel. Siguen aplicando los límites académicos documentados en enero.
