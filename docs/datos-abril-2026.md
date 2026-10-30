# Datos académicos de abril de 2026

Lote `SBAPR2026V1`, semilla `20260430`. Parte de las 1.529 unidades comerciales
finales de marzo, con los mismos 50 productos y seis sedes. Incluye clientes
recurrentes de enero-marzo y nuevos ficticios, con variación por día, horario y
cesta. Son supuestos académicos, no operaciones reales.

| Registro nuevo | Cantidad |
|---|---:|
| Facturas de venta / expediciones | 3.669 |
| Pedidos de clientes | 3.923 |
| Pedidos a proveedores | 274 |
| Recepciones / facturas de proveedor | 338 |
| Inventarios | 24 |
| Líneas de conteo | 644 |
| Movimientos de almacén | 6.163 |
| Incidencias de Tickets | 100 |
| Pagos simulados enlazados | 3.491 |

Ventas netas: S/ 74.255,00; con IGV: S/ 87.619,74. Entre 76 y 167 ventas diarias.
Existencias comerciales finales: 1.519; las otras 928 unidades se conservan.
Los documentos y pendientes anteriores mantienen su estado. No se inventan
cierres ni pagos para esos pendientes. Mayo no se carga; únicamente algunas
fechas previstas de entrega o vencimiento lo alcanzan.

## Ejecución en el equipo

Respaldar la base y probar primero en una copia. Se requiere abril sin facturas,
el catálogo existente y el stock previo al mes. El contexto y el plan son privados.

```sh
php scripts/academic/exportar_contexto_abril.php /ruta/htdocs /privado/contexto.json
python3 scripts/academic/generar_abril_2026.py --input /privado/contexto.json --output /privado/abril.json
php scripts/academic/cargar_abril_2026.php /ruta/htdocs /privado/abril.json base_copia --apply
php scripts/academic/verificar_abril_2026.php /ruta/htdocs base_copia
```

Tras conciliar la copia, aplicar el mismo plan al destino. La transacción verifica
huellas de los documentos anteriores y el stock inicial. El certificado SHA-256
evita duplicados. El verificador comprueba los importes esperados del catálogo y
semilla del equipo, el kárdex acumulado enero-abril, compras, cobros, inventarios
y objetos nativos. Los verificadores previos no deben comparar el conteo histórico
de su mes con las existencias actuales posteriores a abril.

No se realizan cobros externos, correos ni abonos bancarios. La tienda y Vercel
se conservan. Procedimientos generales en `datos-enero-2026.md` y meses siguientes.
