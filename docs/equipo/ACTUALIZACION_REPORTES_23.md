# Instalar el dashboard aprobado de 23 reportes

Actualización 29/10/2026. Leer primero [agente.md](../../agente.md) y la [guía del entorno](GUIA_WINDOWS_VM.md). El código incluye cinco pestañas: Alta dirección, Operaciones, Sistemas y soporte TI, Anticipar y Cómo leer. Los 23 reportes incluyen los tres de integración web; Anticipar añade métodos simples y simulación.

## Instalación independiente del equipo

1. Instalar núcleo oficial Dolibarr 24.0.1 y MariaDB, activar módulos nativos y cargar una sola vez la cohorte adaptada en una base nueva. Las instrucciones están en agente.md. No ejecutar estos pasos en la base principal, que ya está cargada.
2. Respaldar la base y el módulo de esta instalación antes de actualizarlos. Si existe `sbpe_config`, no repetir el seed. Usar usuario propio, prefijo `llx_` y entidad 1.
3. Instalar el código actual de `dolibarr/starbuckskpi`: en Ubuntu, `sudo bash scripts/dev/copiar-reportes.sh /var/www/dolibarr/htdocs`; en Windows, `py -3 scripts/dev/package-reportes.py` y cargar el ZIP desde Dolibarr. El paquete incluye JavaScript. Activar StarbucksDashboards y su permiso de lectura.
4. En la base independiente que ya tenga la cohorte, crear la estructura adicional de integración web. Este SQL crea tablas y añade una columna opcional; no carga los pedidos simulados ni cobra. En Ubuntu, desde el repositorio:

```bash
sudo mariadb dolibarr_equipo < dolibarr/starbuckskpi/sql/04_estructura_web_simulada.sql
```

En Windows usar CMD, ajustar el usuario y revisar el resultado:

```bat
mariadb -u sb_equipo -p dolibarr_equipo < dolibarr\starbuckskpi\sql\04_estructura_web_simulada.sql
```

5. En una instalación nueva, activar el módulo crea el menú actual. Si se actualiza una instalación anterior que conserva el menú viejo, respaldar y aplicar `sql/06_menu_reportes.sql` en su base (está preparado para `llx_`/entidad 1), o revisar la reactivación del módulo y sus permisos. La reversión del menú está en `06_menu_reportes_revertir.sql`; no revierte datos ni todo el dashboard.
6. Abrir `/dolibarr/custom/starbuckskpi/reportes.php?area=direccion` con sesión y permiso de consulta. Si cambia el alias de Apache, adaptar la URL. `index.php` mantiene una redirección de compatibilidad.

El dashboard actual requiere también estructuras de `demomercadopago` aunque no se habiliten cobros. Antes de abrirlo, seguir la sección 7.1 de [agente.md](../../agente.md): módulo, bandeja de webhooks vacía, inicializador propio y estructura académica 04. No se alteró el código del proyecto para omitir esa dependencia. No se necesitan las credenciales del responsable para preparar estructuras locales; los cobros deben permanecer deshabilitados.

## Datos completos de la laptop y límites

El código y los generadores están disponibles, pero **la extensión de datos no es todavía un instalador portable**. `generar_extension_2025_2026.py` conserva IDs de productos, proveedores y almacenes de la laptop. `generar_potenciales_web.py` depende de esa extensión y del mapa de locales. `locales_web.sql` incluye una asignación académica de departamentos a sedes que debe revisarse en cada destino.

No ejecutar esos generadores ni importar sus SQL generados en otra base sin resolver IDs por referencias, verificar dependencias y probar en una copia aislada. No copiar `runtime`, datasets exportados ni el dump privado para conseguir las mismas cifras. La laptop ya tiene EXT2526/EXT2526P: no repetirlas allí.

Con la cohorte base se pueden revisar los 18 descriptivos y Pareto/ABC en la interfaz nueva. Las cifras y el rango histórico difieren de la laptop ampliada. En un fixture vacío, los reportes 21–23 deben indicar falta de datos; no equivalen a una prueba del checkout.

## Cambios de locales de la tienda

La tienda publica el selector de departamento cuando el catálogo devuelve locales. Los pedidos anteriores, sin local, conservan su compatibilidad. La clave de idempotencia incluye el local elegido para impedir reutilizar un carrito con otro destino.

En una copia independiente, instalar la integración con credenciales propias, revisar almacén/operador, preparar las tablas y aplicar la migración de locales solo tras revisar su mapa. No habilitar Mercado Pago de producción ni SMTP para desarrollar reportes. El ZIP de reportes no instala el núcleo Dolibarr, el módulo de pagos ni las extensiones académicas.

## Validación

```text
npm run typecheck
npm run test:payments
npm run build
```

El verificador de cohorte y ABC/Pareto de `scripts/dev/comprobar-reportes.php` necesita la conexión propia por variables de entorno. Las pruebas del prototipo requieren generar localmente sus datasets y referencias; no se versionan exportaciones de la operación.

Antes de aceptar la instalación: probar sesión/permisos, cinco pestañas, todas/una sede, fechas con datos y vacías, filtros de canal, comparación anual, gráficos/tablas/CSV, estructuras de integración presentes y fuentes académicas vacías. Las verificaciones de la laptop no sustituyen esta prueba en Windows o una VM nueva.
