# Continuidad del equipo — Starbucks Perú + Dolibarr

**Actualizado: 29 de octubre de 2026, America/Lima.** Versión para compartir con compañeros. No incluye configuración privada, contraseñas ni respaldos operativos. Las rutas de ejemplo deben adaptarse al equipo de cada integrante.

## 1. Empezar aquí y distinguir versiones

Proyecto universitario de alcance **Perú**: tienda web conectada a Dolibarr para catálogo, existencias, pedidos, pagos Yape mediante Mercado Pago, comprobantes, correo y reportes. Los datos nacionales son sintéticos: no representan operaciones reales de Starbucks Perú.

Repositorio del equipo: [Diego3024/Proyecto-Starbucks](https://github.com/Diego3024/Proyecto-Starbucks), rama `main`. El repositorio es privado: cada integrante necesita acceso propio concedido por su propietario; no compartir cuentas ni claves SSH.

**Estado de la entrega actual:** se publica el código del dashboard aprobado v1.2.0 con 23 reportes, los cambios de locales de la tienda, sus scripts y este contexto. Los datos y secretos de la laptop no se publican.

| Componente | Instalación principal | Réplica del equipo |
|---|---|---|
| Reportes | 23 reportes y cinco pestañas | Código incluido; instalar módulo y estructura web según la guía de actualización |
| Datos | Cohorte original + extensiones EXT2526 y EXT2526P presentes en el respaldo actual | La cohorte original es portable; generadores de extensiones requieren adaptar IDs y probar su migración |
| Tienda | Catálogo, carrito, Barista y checkout con selector de local | Usar claves y almacén propios; producción de pagos deshabilitada |
| Tablas operativas | Existen en la laptop | Son opcionales para el dashboard; una instalación solo de reportes muestra operación real no disponible |

Para instalar la versión nueva, leer [ACTUALIZACION_REPORTES_23.md](docs/equipo/ACTUALIZACION_REPORTES_23.md). La primera carga de la cohorte aporta 2.160 ventas; **clonar código no copia las extensiones ni reproduce todas las cifras de la laptop**. No resolver esa diferencia compartiendo la base privada. Los datasets exportados de la operación quedan fuera de Git.

El documento Word `Plan_reportes_Dolibarr_equipo.docx` recoge una propuesta anterior: donde dice que el rediseño y los tres nuevos siguen pendientes, está superado por la implementación local aprobada. Esto no implica que ese código ya esté en GitHub. El Word de instalación también precede a esa integración.

### Orden de lectura

1. Este `agente.md` y `AGENTS.md` (reglas del repositorio; son archivos diferentes).
2. `README.md` y `docs/equipo/GUIA_WINDOWS_VM.md`: instalación de la base publicada.
3. `scripts/reportes-peru/README.md`: cohortes, fórmulas y límites. En la copia del responsable hay ampliaciones aún sin publicar.
4. `docs/equipo/REDISENO_REPORTES.md`: acuerdo de diseño; comprobar su cabecera y el código disponible antes de usar sus pendientes históricos.
5. `docs/VERIFICACION_CHAT_CARRITO_STOCK.md`, `docs/carga-academica-ventas.md`.
6. `docs/CONEXION_PUBLICA.md` solo para el responsable de una demostración pública; no es requisito para el trabajo local.

Si un documento contradice el estado del código o una comprobación actual, registrar la diferencia. No ejecutar pasos históricos automáticamente.

## 2. Arquitectura y entorno del equipo

Para desarrollar, **Node y Dolibarr deben estar en el mismo Windows o en la misma VM Ubuntu**:

```text
Navegador → tienda Node local → PHP/Dolibarr local → MariaDB local
                            http://127.0.0.1/...
```

La tienda tiene servidor y API; no es una página estática incrustada en Dolibarr. Node mantiene las credenciales del puente y Gemini en el servidor. Dolibarr mantiene las de pagos y correo.

- Referencia del proyecto: Dolibarr **24.0.1**, Node **24**, PHP y MariaDB. Para reproducir el entorno, preferir PHP 8.3 y MariaDB 10.11 de Ubuntu 24.04; registrar las versiones realmente instaladas. No actualizar el núcleo Dolibarr por separado durante el trabajo del equipo.
- La carga y los reportes se prepararon para **MariaDB**, prefijo `llx_`, entidad 1, PEN y America/Lima. La compatibilidad general de Dolibarr con otros motores no vuelve portables estos SQL.
- El repositorio contiene la tienda y los módulos `dolibarr/starbuckskpi` y `dolibarr/demomercadopago`; **no contiene el núcleo oficial de Dolibarr ni la base privada**.
- Para reportes no necesitan Node, Mercado Pago, Gemini, SMTP, Vercel ni Cloudflare. La tienda se instala solo si van a desarrollar su integración.
- `127.0.0.1` de Windows y de la VM son máquinas distintas. Usar el navegador dentro de Ubuntu cuando los servidores estén allí.

## 3. Opción A: Windows con Ubuntu en una VM

Es la ruta propuesta para el equipo. Usar Ubuntu Desktop **24.04 LTS AMD64** en VirtualBox; VMware también sirve si ya lo utilizan. Descargar desde los sitios oficiales. Recursos orientativos: 2 CPU, 4 GB RAM, 40 GB de disco; ajustar a la laptop. Red NAT y repositorio en el disco de Ubuntu, fuera de OneDrive y carpetas compartidas.

La guía detallada de Apache, usuario de base, alias y permisos está en `docs/equipo/GUIA_WINDOWS_VM.md`. Los comandos siguientes se ejecutan en **Terminal de Ubuntu**, no en PowerShell.

```bash
sudo apt update
sudo apt install -y apache2 mariadb-server git unzip python3 \
  php php-cli libapache2-mod-php php-mysql php-curl php-gd \
  php-intl php-mbstring php-xml php-zip php-bcmath
sudo timedatectl set-timezone America/Lima
sudo systemctl start apache2 mariadb
mkdir -p ~/proyectos
cd ~/proyectos
git clone https://github.com/Diego3024/Proyecto-Starbucks.git
cd Proyecto-Starbucks
git switch -c equipo/nombre-del-integrante
```

Instalar el núcleo oficial en una carpeta **separada del repositorio**. Si ya existe una instalación, revisarla y respaldarla; no reemplazarla:

```bash
sudo git clone --branch 24.0.1 --depth 1 \
  https://github.com/Dolibarr/dolibarr.git /var/www/dolibarr
```

Seguir las secciones 3–4 de la guía para crear una base nueva `dolibarr_equipo` y un usuario local propio, configurar Apache y completar el instalador web. Usar un directorio de documentos fuera de `htdocs`; al terminar proteger `conf.php` y crear `install.lock` como indica la guía.

Activar los módulos nativos antes de cargar datos: Terceros, Productos, Stock/Almacenes, Lotes/Series, Categorías, Pedidos y Facturas de clientes, Proveedores/Órdenes de compra y Tickets. Empresa académica, país Perú, PEN, entidad 1 y prefijo `llx_`.

Instalar el módulo de reportes desde el repositorio:

```bash
sudo bash scripts/dev/copiar-reportes.sh /var/www/dolibarr/htdocs
```

En Configuración → Módulos, activar **StarbucksDashboards** y conceder **Consultar dashboards Starbucks**. Continuar con la carga inicial de la sección 5 y luego con `docs/equipo/ACTUALIZACION_REPORTES_23.md` para crear la estructura web del dashboard nuevo. No usar los instaladores con rutas fijas de la laptop principal como instaladores generales de la VM.

## 4. Opción B: Windows nativo

Se puede instalar Dolibarr con Apache, PHP y MariaDB en Windows. La documentación oficial ofrece instalación manual y DoliWamp; si se usa un paquete, verificar sus versiones y que no compita con otro Apache/MariaDB ya instalado. Para esta réplica se mantiene Dolibarr 24.0.1; un instalador que entregue otra versión no demuestra equivalencia con el proyecto.

1. Instalar Git, Python 3 y el conjunto Apache/PHP/MariaDB. Comprobar `php -v`, `php -m` y `mariadb --version` en la consola del entorno. PHP de consola y PHP de Apache deben usar extensiones compatibles: mysqli, curl, gd, intl, mbstring, xml, zip y bcmath. Configurar America/Lima.
2. Clonar el repositorio, por ejemplo en `C:\proyectos\Proyecto-Starbucks`, con la cuenta propia. Instalar el núcleo oficial 24.0.1 en otra carpeta y apuntar Apache a su `htdocs` o configurar un alias local.
3. Crear `dolibarr_equipo` y su usuario local mediante MariaDB. Completar el instalador web con prefijo `llx_`; usar un directorio de documentos fuera del directorio público. Proteger `conf.php`, cerrar el instalador con `install.lock` y activar los módulos nativos enumerados en la sección 3.
4. Crear el paquete de reportes desde PowerShell en la raíz del repositorio:

```powershell
Set-Location C:\proyectos\Proyecto-Starbucks
py -3 scripts/dev/package-reportes.py
```

5. Cargar `artifacts/module_starbuckskpi-equipo.zip` desde **Configuración → Módulos → Instalar módulo externo**. Si esa instalación no admite carga de módulos, extraer solo la carpeta `starbuckskpi` en `htdocs\custom\starbuckskpi` del núcleo elegido; respaldar cualquier módulo previo. Evitar duplicar el directorio (`starbuckskpi\starbuckskpi`). Activar StarbucksDashboards y su permiso de consulta.
6. Importar y verificar la cohorte en MariaDB siguiendo la sección 5. No pegar SQL directamente en PowerShell ni ejecutar los scripts Bash/systemctl de Linux en Windows.
7. Abrir la URL local configurada. Con un alias `/dolibarr`, el dashboard actual abre `http://localhost/dolibarr/custom/starbuckskpi/reportes.php?area=direccion`. Crear antes la estructura web como indica la guía de actualización.

Los nombres y ubicaciones de servicios Windows dependen del instalador. Usar su panel o `services.msc`, identificar Apache y MariaDB de esta instalación y detener esos servicios al terminar. No copiar nombres de servicio de Linux ni detener otros servidores del equipo por coincidencia de nombre.

**Validación pendiente:** no se ha ejecutado una instalación completa nueva de Windows nativo o VirtualBox en esta entrega. El primer integrante debe registrar sus versiones, errores y resultados antes de afirmar que el recorrido fue validado allí.

## 5. Base académica: primera instalación independiente

Esta sección es **solo para una base nueva del integrante**. En la laptop principal las cargas ya existen. No repetirlas allí, no truncar tablas, no restaurar un dump encima ni usar `--force` para ignorar errores.

Antes de importar, comprobar que existen las tablas nativas de los módulos activados y revisar si la cohorte ya está instalada. En el cliente MariaDB:

```sql
USE dolibarr_equipo;
SHOW TABLES LIKE 'sbpe_config';
SELECT COUNT(*) AS facturas_cohorte
FROM llx_facture WHERE import_key = 'SBPEDEMO261023';
```

Si aparece `sbpe_config` o hay facturas de la cohorte, detener la carga y revisar; una coincidencia puede indicar una instalación completa o parcial. Respaldar la base nueva antes de modificarla.

### Ubuntu

Desde la raíz del repositorio:

```bash
mkdir -p runtime/backups
chmod 700 runtime/backups
(umask 077; sudo mariadb-dump --single-transaction --routines \
  dolibarr_equipo > runtime/backups/antes-cohorte.sql)
sudo mariadb dolibarr_equipo < \
  dolibarr/starbuckskpi/sql/01_cargar_descriptivos_peru_adaptado.sql
sudo mariadb dolibarr_equipo < \
  dolibarr/starbuckskpi/sql/03_verificar_descriptivos_peru.sql
```

Ejecutar una orden a la vez y revisar su resultado antes de pasar a la siguiente. Si falla la importación, no ejecutar la verificación como si hubiese terminado bien ni reintentar a ciegas.

### Windows

Abrir **CMD** desde la raíz del repositorio; no usar la redirección `<` de estos ejemplos en PowerShell. Ajustar el ejecutable si MariaDB no está en PATH. El usuario `sb_equipo` debe ser el creado para esta base y tener permisos locales para tablas, vistas y rutinas. `-p` solicita la contraseña sin escribirla en el comando:

```bat
mkdir runtime\backups
mariadb-dump -u sb_equipo -p --single-transaction --routines dolibarr_equipo > runtime\backups\antes-cohorte.sql
mariadb -u sb_equipo -p dolibarr_equipo < dolibarr\starbuckskpi\sql\01_cargar_descriptivos_peru_adaptado.sql
mariadb -u sb_equipo -p dolibarr_equipo < dolibarr\starbuckskpi\sql\03_verificar_descriptivos_peru.sql
```

Revisar cada salida antes de ejecutar la siguiente orden. Guardar los dumps en una carpeta local con acceso restringido; nunca adjuntarlos al repositorio.

El SQL adaptado carga **2.160 pedidos/facturas, 120 clientes y seis sedes ficticias**, con S/ 94.717,20 netos y S/ 111.766,35 con IGV. Las facturas no están pagadas. No hay cobros ni correos. `original_descriptivos_peru.sql` es una fuente para otra estructura: **no usarlo aquí**. `02_estructura_adicional_peru.sql` no debe volver a cargarse sobre la adaptación completa. La estructura SQL del 23/10 no es un instalador de la versión nueva.

La VM nueva no reproduce los 51 productos vendibles ni los 62 productos totales observados en la laptop principal. La cohorte aporta ocho SKU internos no vendibles, además de lo que exista en la base local. No crear productos artificiales para forzar esos conteos.

## 6. Verificación de la instalación

La versión histórica `3ba3686` ofrecía seis dashboards y 20 reportes; la entrega actual incluye cinco pestañas y 23 reportes. En una base nueva sin fixture web, los tres de integración muestran ausencia de registros; no inventar datos para llenarlos. Probar todas las sedes y una sede, período con datos y vacío, tablas, gráficos y CSV. El verificador portable es `scripts/dev/comprobar-reportes.php`; requiere `SB_DB_HOST`, `SB_DB_USER`, `SB_DB_NAME` y `MYSQL_PWD` en el proceso. No imprimir ni guardar la contraseña en comandos o archivos compartidos. En Ubuntu, el ejemplo con `read -s` está en la guía; eliminar las variables al terminar.

No aplicar a otra instalación los conteos fijos de los verificadores históricos de ABC/Pareto de la laptop. En una base nueva, el criterio es que el catálogo consultado y los grupos calculados coincidan con sus propios datos.

Para terminar en Ubuntu: guardar archivos, detener Node con Ctrl+C si se inició, ejecutar `sudo systemctl stop apache2 mariadb` y apagar la VM desde su menú. Un snapshot de la VM ayuda a recuperar el entorno, pero no sustituye los commits ni el respaldo de base.

## 7. Tienda Node e integración local opcional

Instalar Node 24 en el mismo Windows o Ubuntu que Dolibarr. Desde el repositorio:

```text
npm ci
npm run typecheck
npm run test:payments
npm run build
```

Para configurar la tienda, copiar `.env.example` a `.env.local` (`cp` en Ubuntu; `Copy-Item` en PowerShell). Instalar y activar `dolibarr/demomercadopago` mediante el empaquetador `scripts/package-dolibarr.py`; revisar antes `storefront-setup.php`, la entidad, almacén y operador de la instalación propia. El inicializador utiliza valores de referencia de la laptop que no deben suponerse válidos en otra base.

La URL servidor del puente debe ser local, adaptada al alias/puerto de Apache:

```env
DOLIBARR_BRIDGE_URL=http://127.0.0.1/dolibarr/custom/demomercadopago/storefront.php
DOLIBARR_BRIDGE_KEY=CLAVE_PROPIA_DE_LA_INSTALACION_LOCAL
```

La clave se obtiene de la configuración del módulo de esa instalación; el texto del ejemplo no es una clave utilizable. No reutilizar secretos del responsable. No usar prefijos `VITE_` para secretos. Reiniciar Node después de cambiar el entorno.

Iniciar con `npm run dev` y abrir el origen/puerto indicado por Vite. Consultar `/api/dolibarr/catalog`: `status=connected` demuestra comunicación; stock cero no demuestra desconexión. Sin catálogo conectado se bloquean las compras. Gemini necesita una clave propia de servidor si van a trabajar en el chat.

**Mantener Mercado Pago de producción, SMTP y conciliadores deshabilitados en las copias del equipo.** La tienda contiene un recorrido de pago real: no pulsar pagar para validar reportes. Para trabajar en reportes bastan las fuentes académicas. No hace falta Vercel ni Cloudflare.

## 8. Contexto funcional hasta el último avance

### Tienda, carrito, Barista y comprobantes

- Catálogo resuelto desde el ERP; carrito de varios productos, precios recalculados por servidor y reservas de 15 minutos. La disponibilidad descuenta reservas; no equivale al stock físico.
- El chat Barista usa Gemini en streaming; tarjetas conectadas al mismo carrito. Exige sesión del prototipo, valida stock y no puede añadir/cobrar solo porque su texto lo afirme. Historial de chat en localStorage del dispositivo.
- La sesión cliente es académica, no autenticación robusta de producción. Packs como productos terminados independientes, sin consumo automático de recetas.
- Yape se integra por checkout de Mercado Pago de producción en la instalación principal; no es un QR Yape nativo. Se valida moneda, monto y referencia. Los reintentos no deben duplicar cargos ni salidas de stock.
- Comprobante PDF interno académico, sin validez tributaria ni SUNAT. Un archivo registrado no demuestra PDF legible ni entrega SMTP. TakePOS existe, pero no se acreditó integración Yape en su botón nativo.
- Pruebas previas: typecheck/build, carrito compartido, simulación local con factura y movimiento de stock, creación/cancelación de pedido web y 12 verificaciones de integración. No equivalen a una nueva compra bancaria completa. No repetirlas automáticamente si crean registros.

### Cohortes y datos

- Piloto `SBDEMO261022`: 240 compras sintéticas, 30 clientes, 489 líneas, 706 unidades, S/ 14.385,06. Pagos simulados; carga ya realizada en la instalación principal.
- Nacional `SBPEDEMO261023`: 2.160 ventas, 120 clientes, seis sedes (Lima, Arequipa, Cusco, Trujillo, Chiclayo, Piura), auxiliares y 38 vistas SQL. Corte 23/10/2026. Facturas sin pago; 18 reportes apoyados en datos nativos/auxiliares.
- EXT2526 local: 10.206 ventas académicas adicionales entre 2025 y 2026, incluidas 1.262 web; 210 clientes nuevos; compras, mermas, quiebres, capacidad y monitoreo ampliados. Web simulada en `sbpe_web_pedido`, `sbpe_web_intento` y `sbpe_web_incidencia`, separada de las tablas que lee el conciliador de producción. Se conservaron invariantes de stock, pagos y cohortes previas según las comprobaciones registradas.
- El generador de EXT2526 publicado utiliza IDs concretos de productos, proveedores y almacenes de la laptop. **No es todavía una carga portable para compañeros**. Requiere adaptar resolución de IDs, dependencias y verificaciones antes de generar SQL para otra base.
- El respaldo actual contiene locales/departamentos, registros de prospectos y la marca EXT2526P. Se publica su código, pero no se ha validado su portabilidad ni una compra real completa con selector de local. No repetir la carga.

### Dashboard aprobado de 23 reportes, instalado localmente

Integrado como `dolibarr/starbuckskpi/reportes.php`, versión 1.2.0. Cinco pestañas: las tres áreas, Anticipar y Cómo leer. Filtros de fecha/sede/canal, comparación con período anterior o año anterior y fuente web simulada/operación existente. Gráficos, tablas, metodología, observaciones y CSV; consultas de lectura con caché de 15 minutos. El dashboard anterior se retiró y `index.php` redirige al nuevo.

| N.º | Reportes conservados o añadidos | Área principal acordada |
|---|---|---|
| 1–5 | Stock; vencimiento/merma; quiebres; proveedores OTIF; compras pendientes | Operaciones |
| 6–9 | Ventas; contribución por categoría; contribución por canal; ticket | Alta dirección |
| 10–11 | Entregas a tiempo; capacidad/eficiencia | Operaciones |
| 12 | Frecuencia/recurrencia | Alta dirección |
| 13–15 | Satisfacción; reclamos; dotación/carga | Operaciones |
| 16 | Disponibilidad de sistemas | Sistemas y soporte TI |
| 17–20 | Resumen KPI; alertas; Pareto; ABC | Alta dirección |
| 21 | Pedidos y cobros web | Alta dirección, con consulta operativa |
| 22–23 | Trazabilidad web; incidencias y comprobantes | Sistemas y soporte TI |

La tabla expresa el área principal del acuerdo; enlaces y resúmenes pueden aparecer en otras portadas sin crear reportes adicionales. **TI significa Sistemas y soporte, no nivel táctico de negocio.**

Anticipar añade demanda con tres métodos simples y evaluación retrospectiva, cobertura, riesgo de abandono por reglas y simulación. Son funciones adicionales al inventario de 23: no presentarlas como modelos de aprendizaje automático entrenados ni evidencia de predicción validada con ventas reales.

La continuidad previa registra 32/32 comprobaciones de cálculos frente a PHP/SQL y revisión autenticada de las cinco pestañas sin errores JS. Son comprobaciones de la instalación principal, no una certificación de otra VM. Base44 fue referencia visual DEMO, no fuente de datos.

### Publicación, documentos y videos

- La web se publicó previamente en `https://starbucks-green-glow-prototipo.vercel.app/`. Su backend depende de la laptop; una publicación Ready no prueba ERP conectado. El dominio `proyecto-starbucks.vercel.app` corresponde a otra publicación y no debe suponerse vigente.
- Vercel y túneles son responsabilidad del encargado de demostración. Una URL temporal de Cloudflare guardada es histórica tras apagar servicios; reiniciarla puede exigir actualizar variables y desplegar otra vez. No hacerlo para instalar el entorno del equipo.
- El informe académico debe reflejar alcance Perú, datos sintéticos, integración y reportes realmente disponibles; su actualización completa al dashboard nuevo sigue por revisar.
- Videos: existe un TakePOS original conservado y presentaciones explicativas de apoyo. Regrabaciones de siete videos y el recorrido adicional de compra/comprobante/stock estaban pendientes; no afirmar que son recorridos nuevos ya grabados.

## 9. Qué sigue pendiente y cómo colaborar

1. Preparar y validar una migración portable de las extensiones para las máquinas del equipo. El código del dashboard se incluye en esta entrega; los datos privados no.
2. Acordar los ajustes finales de los reportes ya aprobados; no reiniciar el rediseño desde el Word antiguo.
3. Validar selector de local y prospectos web en una réplica independiente, y su recorrido completo sin cobros. No ejecutar generadores de la laptop en otra base sin adaptar sus IDs.
4. Actualizar guía, Word, informe, capturas y videos a la versión que se entregue realmente.
5. Verificar una instalación completa del equipo y registrar versiones. Probar filtros, período vacío, denominadores cero y concordancia SQL/gráfico/tabla/CSV.
6. En la operación principal: confirmar guardado del webhook MP y notificación firmada; verificar entrega SMTP con autorización. No certificar esas funciones solo por ver catálogo conectado. Las compras reales requieren autorización del responsable y del pagador.

Cada integrante trabaja en una rama propia y entrega cambios revisables hacia `main`. Conservar autores e historia, sin force push. Leer `AGENTS.md`: existe conexión con Lovable, por lo que un push puede sincronizar cambios con servicios conectados. Un push no demuestra despliegue ni valida la base.

No subir `.env.local`, `conf.php`, claves, `runtime`, dumps privados, datos operativos o sesiones de herramientas. No compartir la VM con sesiones GitHub o secretos del responsable. Guardar respaldos de código/base antes de migraciones; restaurar únicamente una copia aislada si hay que probar recuperación.

## 10. Último apagado y reglas para el siguiente agente

Al terminar el 29/10/2026, la instalación principal quedó guardada y apagada: Apache, MariaDB, tienda, puente, ambos túneles, conciliación y servidores temporales del prototipo inactivos; sin escuchas en 80/443/3306/3000/8092/8765. Hay respaldo privado local y entrega de continuidad en USB con hashes comprobados; **no forman parte del repositorio**.

Ese es el estado de la laptop principal, no el de las máquinas de los compañeros. Revalidar el equipo actual antes de arrancar o detener servicios. No encender servicios del responsable para leer este documento. No repetir cargas SQL, restaurar encima de datos actuales, borrar trabajo existente, hacer cobros o publicar una web por una petición de revisión/documentación.

Al retomar, indicar brevemente qué versión se clonó, qué está instalado y qué falta; comprobar el árbol Git y el estado real. Las instrucciones de la persona y la evidencia actual prevalecen sobre las fotografías históricas de este contexto.

## Referencias oficiales de instalación

- [Instalación de Dolibarr](https://wiki.dolibarr.org/index.php/Installation_/_Setup).
- [Instalación manual en Windows](https://wiki.dolibarr.org/index.php/Manual_installation_on_Windows).
- [Requisitos de Dolibarr](https://wiki.dolibarr.org/index.php/Prerequisites) — comprobar además los requisitos específicos de la versión fijada.
- [Núcleo oficial y versiones](https://github.com/Dolibarr/dolibarr).
- [Ubuntu 24.04 LTS](https://releases.ubuntu.com/24.04/) y [VirtualBox](https://www.virtualbox.org/).

Los requisitos generales oficiales no certifican por sí solos la portabilidad de nuestros módulos, SQL o fixtures.
