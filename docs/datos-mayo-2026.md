# Datos académicos de mayo de 2026

Lote `SBMAY2026V1`, semilla `20260531`. Continúa desde las 1.519 unidades
comerciales finales de abril. Usa los mismos 50 productos y seis sedes, con
clientes recurrentes de enero-abril y nuevos ficticios. La demanda varía por
sede, día, horario y cesta; son supuestos académicos, no operaciones reales.

| Registro nuevo | Cantidad |
|---|---:|
| Facturas de venta / expediciones | 4.155 |
| Pedidos de clientes | 4.453 |
| Pedidos a proveedores | 302 |
| Recepciones / facturas de proveedor | 380 |
| Inventarios | 24 |
| Líneas de conteo | 632 |
| Movimientos de almacén | 7.069 |
| Incidencias | 110 |
| Pagos simulados enlazados | 3.928 |

Ventas netas S/ 85.410,84; con IGV S/ 100.783,06. Entre 94 y 219 ventas diarias.
Existencias comerciales finales 1.489; otras existencias conservadas 928.
Los documentos y pendientes anteriores no cambian. No se generan hechos de
junio; se conservan los registros de junio-octubre que ya contenía la instalación.
Las fechas previstas de entrega o vencimiento sí pueden alcanzar junio.

## Reproducción en la instalación de equipo

Respaldar y probar primero en una copia. Requiere mayo sin facturas y el contexto
privado del catálogo y stock previos a mayo. No publicar contexto ni plan en Git.

```sh
php scripts/academic/exportar_contexto_mayo.php /ruta/htdocs /privado/contexto.json
python3 scripts/academic/generar_mayo_2026.py --input /privado/contexto.json --output /privado/mayo.json
php scripts/academic/cargar_mayo_2026.php /ruta/htdocs /privado/mayo.json base_copia --apply
php scripts/academic/verificar_mayo_2026.php /ruta/htdocs base_copia
```

Tras conciliar la copia, aplicar el mismo plan al destino. El certificado SHA-256
evita duplicados. La transacción verifica huellas de documentos previos y saldos
iniciales. El verificador concilia importes del catálogo y semilla del equipo,
stock acumulado enero-mayo, cobros, recepciones, inventarios y objetos nativos.
Los verificadores de meses anteriores no comparan su conteo histórico con las
existencias actuales posteriores a mayo.

No se realizan cobros externos, correos ni abonos bancarios. No se cambia la tienda
ni Vercel. Procedimientos generales en `datos-enero-2026.md` y meses siguientes.
