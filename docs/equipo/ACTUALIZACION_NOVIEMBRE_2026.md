# Actualización de noviembre 2026: qué cambió y cómo instalarlo

Resumen para el equipo. Todo lo de datos es académico y sintético.

## Qué trae esta versión de `main`

1. **Portal de reportes integrado (módulo Reportes Starbucks 2.8.0).**
   - Diseño de tres áreas del equipo (Alta dirección, Área operativa y Área técnica) más los reportes del dashboard de 24.
   - Área nueva **Anticipar**: demanda, cobertura de stock, riesgo de abandono, escenarios y guía de lectura.
   - Filtros por sede, comparación con el mes anterior o el mismo mes del año anterior, y exportación a PDF/CSV.
   - El servidor envía solo los datos de la página abierta. Área técnica y Cuadre de caja leen solo el mes o día elegido.
2. **Asesor con voz** (de `reportes/diseno-tres-areas`), con preguntas escritas, dictado y voz en vivo con Gemini. Ver `dolibarr/starbuckskpi/ASISTENTE.md`.
3. **Datos académicos ampliados**, con scripts en `scripts/academic/`:
   - Enero–septiembre 2026 del equipo (`SBJAN2026V1`…`SBSEP2026V1`).
   - Octubre 2026 hasta el 23/10 (`SBOCT2026V1`).
   - Año 2025 de los 50 productos comerciales (`SBACA2025V1`, cierra en cero el 31/12/2025).
   - **Lima en 7 sedes** (`scripts/academic/sedes-lima/`, lote `SBLIM2026V1`).
   - Los reportes académicos leen la cohorte y estos lotes certificados (`sb_academic_load`).
4. **Tienda web:** textos de pago más claros (ID de pago Mercado Pago, estado pendiente o fallido, aviso de correo). La caja de Mercado Pago en Dolibarr rotula si cada venta es simulación, prueba o cobro real.
5. **Pruebas:** `tests/reportes/*.test.cjs`, `php tests/reportes/assistant.test.php` y `php tests/pago_sin_falsos_positivos.php`. Esta última comprueba que solo un pago completo y acreditado se apruebe.

## Instalar en una VM del equipo

1. Respaldar la base y `htdocs/custom`.
2. Copiar el módulo:
   - `sudo bash scripts/reportes-peru/instalar_modulo.sh /ruta/htdocs/custom/starbuckskpi`
   - Luego aplicar `dolibarr/starbuckskpi/sql/07_menu_portal.sql` y `08_menu_anticipar.sql`.
3. Cargar los datos en este orden. Cada carga se valida primero sin `--apply` y no se repite si ya está certificada.
   1. Meses del equipo: `exportar_contexto*` → `generar_*` → `cargar_*`.
   2. Octubre 2026: `exportar_contexto_octubre.php` → `generar_octubre_2026.py` → `cargar_octubre_2026.php`.
   3. Año 2025: `exportar_contexto_2025.php` → `generar_2025.py` → `cargar_2025.php`.
   4. Sedes de Lima: `scripts/academic/sedes-lima/README.md`.
4. Asesor:
   - Crear la configuración privada `assistant-config.json` (`{"key":"…","model":"gemini-3.1-flash-lite"}`) fuera de `htdocs` y de Git.
   - Dejarla con dueño `root:www-data` y permisos `0640`, y apuntar a ella con `SetEnv SB_ASSISTANT_CONFIG /ruta/assistant-config.json` en Apache.
   - Cada integrante usa **su propia clave** de Google AI Studio (aistudio.google.com/apikey). No se comparte ni se sube a Git.
   - La voz necesita HTTPS o `http://localhost`.

## Lo que no está en Git

- Claves:
  - Gemini (tienda y asesor);
  - Mercado Pago;
  - la clave del puente;
  - los `.env*`;
  - las contraseñas de Dolibarr.
- Las bases de datos y sus respaldos.
- Por eso, clonar el repositorio no reproduce las cifras exactas de la laptop del responsable. Las cargas generan datos equivalentes y certificados.

## Pendientes conocidos

- La ruta `/api/dolibarr/catalog` de la versión publicada en Vercel respondía 404.
- El correo del comprobante falla porque no hay servidor SMTP configurado.
- No se guarda el número de operación de Mercado Pago.
- Las páginas del Área técnica pesan unos 18 MB con todos los datos y conviene aligerarlas.
- El dataset académico ronda 27 MB con Lima en 7 sedes; vigilar el límite de memoria de PHP (512 MB).
