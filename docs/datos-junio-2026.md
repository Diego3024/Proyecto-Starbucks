# Junio 2026: demanda variable por sede y semana

Lote `SBJUN2026V1`, semilla `20260630`. Parte de 1.489 unidades comerciales de
mayo con 50 productos y seis sedes. Junio ya contenía 90 facturas de la cohorte
`SBPEDEMO261023`, por S/ 3.881,40 netos: se conservan completas.

| Registro nuevo | Cantidad |
|---|---:|
| Facturas de venta / expediciones | 4.032 |
| Pedidos de clientes | 4.310 |
| Pedidos a proveedores | 266 |
| Recepciones / facturas de proveedor | 317 |
| Inventarios | 24 |
| Líneas de conteo | 606 |
| Movimientos | 6.718 |
| Incidencias | 113 |
| Pagos simulados | 3.824 |

Venta nueva neta S/ 80.835,06; con IGV S/ 95.381,73. Sumando la cohorte previa,
junio muestra **4.122 facturas y S/ 84.716,46 netos**. Entre 82 y 192 ventas nuevas
por día. Saldo comercial final 1.812; otras 928 unidades conservadas.

## Modelo de demanda

Se añaden preferencias mensuales y locales, oscilaciones semanales, cuatro
productos promocionados por semana/sede, variación por hora y sensibilidad al
precio. El calendario simulado queda en el plan. Son supuestos académicos, no
estadísticas observadas ni campañas oficiales de Starbucks. No se reordena al
azar el reporte: los rankings se calculan con las líneas de venta efectivas.

En el plan aplicado hay cuatro líderes semanales y tres líderes entre las seis
sedes. Por venta neta destacan Vainilla Latte, Muffin Naranja y Latte Macchiato;
por unidades lidera Muffin Naranja. El PR #2 aclara el criterio e incorpora la
comparación por unidades. Las pruebas verifican variación de líderes, además
de repetibilidad, compras parciales e inventario no negativo.

## Reproducción en la instalación de equipo

Respaldar y probar primero en una copia. El importador sólo admite la cohorte
previa conocida de junio y el lote nuevo, rechazando otras facturas ajenas o
cargas parciales. Comprueba el stock inicial y huellas de documentos anteriores.
El certificado SHA-256 evita duplicados.

```sh
php scripts/academic/exportar_contexto_junio.php /ruta/htdocs /privado/contexto.json
python3 scripts/academic/generar_junio_2026.py --input /privado/contexto.json --output /privado/junio.json
php scripts/academic/cargar_junio_2026.php /ruta/htdocs /privado/junio.json base_copia --apply
php scripts/academic/verificar_junio_2026.php /ruta/htdocs base_copia
```

El verificador incluye las 90 facturas previas de esta instalación. Los planes,
contextos y volcados son privados y no deben publicarse en Git. Se preservan los
pendientes y los registros existentes de los demás meses. No se generan hechos
nuevos fuera de junio, aunque fechas previstas puedan alcanzar julio. No hay
pasarelas, correos, abonos bancarios ni cambios a tienda/Vercel. Las limitaciones
generales figuran en la documentación de enero y meses siguientes.
