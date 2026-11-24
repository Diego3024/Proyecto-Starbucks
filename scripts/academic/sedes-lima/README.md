# Lima en 7 sedes (datos académicos)

Antes Lima tenía una sola sede. Con estos pasos queda en 7: la sede existente pasa a llamarse
**Miraflores** y conserva toda su historia, y se agregan **San Isidro, Santiago de Surco, Lima Centro,
San Miguel, La Molina y Los Olivos**, cada una con su almacén y sus datos de enero 2025 al 23/10/2026.
Todo es sintético y académico. No modifica la tienda web, los pagos ni los datos de otras sedes.

Requisitos: la cohorte Perú y los meses del equipo ya cargados (incluye `SBACA2025V1` y `SBOCT2026V1`),
y un respaldo de la base antes de empezar.

| Paso | Qué hace |
|---|---|
| `01_crear_sedes_lima.sql` | Renombra la sede actual a Miraflores y crea las 6 sedes con sus almacenes. |
| `02_cargar_sedes_lima.sh` | Genera y carga en una transacción ventas, pedidos, compras, recepciones, inventarios, movimientos de stock y tickets (lote `SBLIM2026V1`, ≈ 56.400 ventas). Sigue el ritmo mensual de Miraflores. El stock final queda como saldo actual. |
| `03_generar_auxiliares_lima.py` | Genera el SQL de capacidad por hora, disponibilidad, encuestas, mínimos de stock, recepciones académicas, quiebres y merma de las sedes nuevas, tomando Miraflores como base. |
| `04_puntualidad_lima.sql` | Deja ≈ 6 % de entregas tarde en las sedes nuevas (sin esto saldrían 100 % puntuales). |

```bash
mariadb NOMBRE_BASE < scripts/academic/sedes-lima/01_crear_sedes_lima.sql
sudo bash scripts/academic/sedes-lima/02_cargar_sedes_lima.sh /ruta/dolibarr/htdocs NOMBRE_BASE
sudo python3 scripts/academic/sedes-lima/03_generar_auxiliares_lima.py NOMBRE_BASE /var/tmp/auxiliares-lima.sql
mariadb NOMBRE_BASE < /var/tmp/auxiliares-lima.sql
mariadb NOMBRE_BASE < scripts/academic/sedes-lima/04_puntualidad_lima.sql
```

Cada paso se registra en `sbpe_carga` o `sb_academic_load` y no se repite si ya se aplicó.
Comprobación: en el portal, Alta dirección → Resumen ejecutivo → «Comparación por sede» muestra 12 sedes.
