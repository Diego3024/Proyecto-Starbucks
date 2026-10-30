# Guía del equipo para levantar el proyecto en Windows

Actualización 29 de octubre de 2026. Repositorio: https://github.com/Diego3024/Proyecto-Starbucks

> Actualización posterior del 29/10: el dashboard aprobado de 23 reportes ya está incluido en el código. Esta guía describe el montaje del entorno y la cohorte base; sus menciones a seis dashboards, predictivos pendientes y fixture web inexistente son históricas. Después de preparar el entorno, seguir [ACTUALIZACION_REPORTES_23.md](ACTUALIZACION_REPORTES_23.md) y [agente.md](../../agente.md). La extensión completa de datos 2025–2026 aún requiere adaptar IDs para otra instalación. El Word anterior no incorpora esta actualización.

## 1 Elegir el entorno y entender el alcance

La ruta recomendada es Windows como anfitrión y Ubuntu 24.04 LTS de 64 bits como invitado en VirtualBox. Si el equipo ya utiliza VMware, puede conservarlo: los comandos dentro de Ubuntu son iguales. No necesitan instalar ambos hipervisores. Esta guía no depende de Extension Pack ni de funciones de pago.

Configuración propuesta, ajustable al equipo: 2 CPU virtuales, 4 GB de RAM y disco dinámico de 40 GB. Es preferible un anfitrión con 16 GB de RAM; con 8 GB, cerrar otras aplicaciones y ajustar la memoria asignada. Son recomendaciones, no requisitos oficiales. Activar VT-x/AMD-V en firmware si el hipervisor lo solicita.

Usar red NAT y abrir el navegador dentro de Ubuntu. No se necesitan puertos publicados, red puente ni túneles públicos. El localhost de Windows no es el localhost de Ubuntu. Clonar el repositorio dentro del disco Linux, por ejemplo ~/proyectos; evitar carpetas compartidas o OneDrive para node_modules y archivos del servidor.

El repositorio contiene la tienda y dos módulos personalizados, no el núcleo de Dolibarr ni la base privada de la laptop. La primera meta es instalar Dolibarr 24.0.1, cargar la cohorte sintética y abrir los reportes existentes. El diseño Base44 aún no se ha trasladado al módulo.

No hace falta Mercado Pago, Gemini, SMTP ni Vercel para trabajar en reportes. No compartir .env.local, conf.php, runtime, respaldos privados o credenciales. Cada integrante configura su propio usuario local. No ejecutar las cargas sobre la laptop del proyecto.

## 2 Crear Ubuntu y descargar los repositorios

Descargar VirtualBox desde https://www.virtualbox.org y Ubuntu Desktop 24.04 LTS desde https://ubuntu.com/download/desktop. Crear una VM, montar la ISO, instalar Ubuntu, crear un usuario personal y aplicar sus actualizaciones. Todos los comandos siguientes se ejecutan en Terminal de Ubuntu, no en PowerShell.

```bash
sudo apt update
sudo apt install -y apache2 mariadb-server git unzip python3 \
  php php-cli libapache2-mod-php php-mysql php-curl php-gd \
  php-intl php-mbstring php-xml php-zip php-bcmath
sudo timedatectl set-timezone America/Lima
sudo systemctl enable --now apache2 mariadb
mkdir -p ~/proyectos
cd ~/proyectos
git clone https://github.com/Diego3024/Proyecto-Starbucks.git
cd Proyecto-Starbucks
git switch -c reportes/nombre-del-integrante
```

Si el repositorio exige autenticación, utilizar el acceso GitHub de cada integrante con permisos o fork. No incluir tokens en la URL ni pedir la sesión del propietario. Configurar git user.name y user.email con la identidad propia; no cambiar autores previos.

Instalar el núcleo oficial en una ruta separada. Si /var/www/dolibarr ya existe, revisar esa instalación en lugar de sobrescribirla.

```bash
sudo git clone --branch 24.0.1 --depth 1 \
  https://github.com/Dolibarr/dolibarr.git /var/www/dolibarr
sudo install -d -o www-data -g www-data /var/lib/dolibarr/documents
sudo touch /var/www/dolibarr/htdocs/conf/conf.php
sudo chown www-data:www-data /var/www/dolibarr/htdocs/conf/conf.php
```

La rama/tag 24.0.1 se fija para reproducir la versión del proyecto; no actualizar el núcleo por separado durante el rediseño. Comprobar php -v y mariadb --version y registrar esas versiones en el PR.

## 3 Configurar Apache y completar el instalador de Dolibarr

Crear el archivo del alias; la configuración solo apunta al htdocs del núcleo. El repositorio del equipo permanece en ~/proyectos.

```bash
sudo tee /etc/apache2/conf-available/dolibarr-equipo.conf >/dev/null <<'APACHE'
Alias /dolibarr /var/www/dolibarr/htdocs
<Directory /var/www/dolibarr/htdocs>
    Options FollowSymLinks
    AllowOverride All
    Require local
</Directory>
APACHE
sudo a2enmod rewrite
sudo a2enconf dolibarr-equipo
sudo apache2ctl configtest
sudo systemctl reload apache2
sudo mariadb
```

En el prompt de MariaDB, ejecutar lo siguiente. Sustituir el texto de contraseña por una clave local propia; no reutilizar credenciales reales. No pegar sentencias SQL directamente en Bash.

```sql
CREATE DATABASE dolibarr_equipo CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
CREATE USER 'sb_equipo'@'localhost' IDENTIFIED BY 'CAMBIAR_CLAVE_LOCAL';
GRANT ALL PRIVILEGES ON dolibarr_equipo.* TO 'sb_equipo'@'localhost';
EXIT;
```

Abrir http://localhost/dolibarr/install/ dentro de la VM. Elegir instalación nueva, MariaDB/MySQL, servidor localhost, base dolibarr_equipo, usuario sb_equipo, la clave local y prefijo llx_. Usar /var/lib/dolibarr/documents como directorio de documentos. No solicitar creación de base o usuario si ya fueron creados arriba. Crear un administrador local distinto al de la laptop.

Después de completar el asistente:

```bash
sudo chown root:www-data /var/www/dolibarr/htdocs/conf/conf.php
sudo chmod 640 /var/www/dolibarr/htdocs/conf/conf.php
sudo touch /var/lib/dolibarr/documents/install.lock
sudo chown www-data:www-data /var/lib/dolibarr/documents/install.lock
```

Configurar empresa académica, Perú, PEN, entidad 1 y zona America/Lima. Activar Terceros, Productos, Stock/Almacenes, Lotes/Series, Categorías, Pedidos de clientes, Facturas de clientes, Proveedores/Órdenes de compra y Tickets. Los nombres pueden variar en el menú español. No activar SMTP, tareas de conciliación ni producción de pagos para esta instalación de reportes.

## 4 Instalar nuestro módulo y cargar los datos académicos

Volver a la raíz del repositorio. El nuevo ayudante valida PHP, respalda la copia previa del módulo y copia código; no carga SQL ni ejecuta pagos.

```bash
cd ~/proyectos/Proyecto-Starbucks
sudo bash scripts/dev/copiar-reportes.sh /var/www/dolibarr/htdocs
```

En Configuración > Módulos, activar StarbucksDashboards y conceder Consultar dashboards Starbucks. Todavía no abrir los gráficos hasta completar la cohorte: requieren sus tablas/vistas.

Leer scripts/reportes-peru/README.md. Respaldar primero esta base local. La redirección siguiente escribe un archivo privado en runtime, excluido de Git.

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

Importar una sola vez en la base local de pruebas. No usar --force. El SQL adaptado requiere tablas nativas Dolibarr, llx_ y entidad 1. No ejecutar original_descriptivos_peru.sql ni cargar otra vez 02_estructura_adicional_peru.sql encima. Si hay error de tabla inexistente, revisar los módulos nativos; si quedó una carga parcial, revisar el error y restaurar únicamente la copia de la VM o su snapshot previo. No borrar tablas para continuar.

La cohorte debe contener 2160 pedidos y facturas sin pago, 120 clientes y seis sedes ficticias. Total: S/ 94717,20 sin IGV y S/ 111766,35 con IGV. No crea cobros ni manda correos. No cargar seed-academic-sales.sql para este recorrido: el piloto depende del catálogo y es un conjunto distinto.

Una VM nueva con solo esta cohorte NO tendrá los 51 productos vendibles ni los 62 productos totales de la laptop. Eso es esperado. Su catálogo incorpora los ocho SKU internos de la cohorte, además de lo creado localmente. No inventar fichas para forzar un conteo.

## 5 Validar y trabajar cada día

Abrir http://localhost/dolibarr/custom/starbuckskpi/index.php?dashboard=1 dentro de Ubuntu. Deben funcionar seis dashboards actuales, 18 reportes descriptivos, filtros por sede/fecha, CSV, Pareto y ABC. Los dos predictivos y la simulación siguen pendientes. Esta guía no instala la nueva interfaz de tres áreas.

Pruebas de solo lectura con usuario local. read -s oculta la contraseña mientras se escribe; no guardarla en archivos ni commits.

```bash
export SB_DB_HOST=localhost
export SB_DB_USER=sb_equipo
export SB_DB_NAME=dolibarr_equipo
read -r -s -p 'Clave de la base local: ' MYSQL_PWD
printf '\n'
export MYSQL_PWD
php scripts/dev/comprobar-reportes.php
unset MYSQL_PWD SB_DB_HOST SB_DB_USER SB_DB_NAME
```

El verificador nuevo conserva las comprobaciones de cohorte y consulta cuántos productos físicos tiene esa VM; no exige 62 productos. Los verificadores históricos verificar_abc.php y verificar_pareto.php incluyen expectativas de la laptop y no deben usarse como criterio único en una base nueva.

Antes de aceptar cambios, probar: todas las sedes, una sede, período completo y período vacío; ticket ponderado; porcentajes con denominador cero; igualdad entre gráfico, tabla y CSV; stock actual separado de movimientos; pruebas sin modificar documentos o pagos. Si el verificador falla, corregir o explicar la discrepancia antes de marcar listo.

Después de editar, actualizar solo la copia instalada del módulo:

```bash
sudo bash scripts/dev/copiar-reportes.sh /var/www/dolibarr/htdocs
```

Para comenzar: sudo systemctl start apache2 mariadb. Para terminar: sudo systemctl stop apache2 mariadb; guardar archivos y apagar Ubuntu desde su menú. Crear un snapshot de la VM tras la instalación limpia y otro tras validar la cohorte. Un snapshot no sustituye los commits de Git. No distribuir una VM con sesiones GitHub o secretos guardados.

## 6 Tienda web y nuevos reportes de integración

Esta fase es opcional. Quien trabaje únicamente en PHP/SQL puede omitirla. Instalar Node 24 desde https://nodejs.org/en/download y comprobar node --version y npm --version. El repositorio fija 24 en .nvmrc; nvm use solo funciona si instalaron previamente nvm, no viene con Ubuntu por defecto.

```bash
cd ~/proyectos/Proyecto-Starbucks
npm ci
cp .env.example .env.local
npm run typecheck
npm run build
npm run dev
```

Abrir la dirección que indique Vite, dentro de Ubuntu. Sin puente configurado, el catálogo debe indicar desconexión y no se podrán probar compras; sin clave propia, Gemini no responderá. No sustituir estas condiciones por falsas confirmaciones. El desarrollo de la tienda no requiere publicar en Vercel ni ejecutar Cloudflare. La tienda Node y Dolibarr deben estar en la misma VM; usar el navegador dentro de Ubuntu. Así 127.0.0.1 apunta a esa VM y la dirección del ERP permanece fija.

Para una integración local, el responsable debe instalar también dolibarr/demomercadopago, activar DemoMercadoPago y preparar su propia configuración mediante storefront-setup.php. Primero crear/configurar un almacén local y revisar los IDs: no asumir que el almacén 1 de una VM nueva equivale al piloto de Lima de la laptop. El inicializador puede crear referencias vendibles con stock cero; no añade ventas ni los datos privados del propietario.

Desde http://localhost/dolibarr/custom/demomercadopago/storefront-setup.php descargar la configuración local y guardarla como .env.local en la raíz del repositorio, conservando las variables adicionales necesarias. Debe contener esta URL local y la clave generada por el módulo de esa VM:

```env
DOLIBARR_BRIDGE_URL=http://127.0.0.1/dolibarr/custom/demomercadopago/storefront.php
DOLIBARR_BRIDGE_KEY=CLAVE_LOCAL_DE_ESTA_VM
```

Reiniciar npm run dev después de cambiar .env.local. Abrir /api/dolibarr/catalog en el mismo origen/puerto que muestre Vite y comprobar status=connected; tener stock cero no significa desconexión. La comunicación es navegador → servidor Node local → PHP/Dolibarr local. No usar aquí la dirección pública de Vercel ni una URL trycloudflare.com. Si se usa Windows nativo, ambos servicios también deben ejecutarse en ese mismo Windows para conservar 127.0.0.1.

La fuente web, las rutas API y vercel.json están en GitHub. El proyecto desplegado en la cuenta Vercel, sus variables privadas y .vercel/project.json no se clonan con Git. El equipo no necesita acceso a Vercel para este flujo local. Solo el responsable de publicación actualizará el puente público y redesplegará cuando se acuerde una demostración externa.

Las claves del puente se generan para esa VM y se guardan en .env.local. Mantener Mercado Pago de producción y SMTP deshabilitados. No ejecutar production.php ni los servicios de conciliación para conseguir una pantalla de reportes. scripts/project.sh requiere unidades previamente instaladas y claves locales; no es un instalador general.

Para los tres reportes nuevos (pedidos/cobros web, trazabilidad e incidencias) se requiere diseñar un fixture sintético aislado que incluya sus relaciones. Ese fixture todavía NO se incluye como carga validada en esta entrega. La cohorte Perú no crea carritos web, eventos MP ni correos. No copiar runtime o un dump privado para rellenar esa falta. Mientras tanto, mostrar Sin registros donde corresponda. Las pruebas PHP existentes de validación pueden ejecutarse con npm run test:payments; no sustituyen una prueba completa de la integración web.

## 7 Reparto de trabajo y revisión en GitHub

Responsable de interfaz: adaptar index.php, css/dashboard.css y navegación/tooltips. Responsable de datos: lib/peru.php, pareto.php, abc.php, definición y filtros. Responsable de integración: estudiar las tablas de demomercadopago y proponer los tres reportes nuevos con fixture aislado. Responsable de revisión: validar cálculos, evidencias y correspondencia con el informe. Acordar quién toca archivos comunes antes de editar.

La parte técnica significa Sistemas y soporte TI. Mantener los 18 descriptivos y Pareto/ABC; organizar tres áreas sin inflar el inventario por vistas derivadas. Base44 es referencia de diseño, no fuente de cifras ni código ya integrado. La especificación está en docs/equipo/REDISENO_REPORTES.md.

Editar siempre en el repositorio, luego copiar al htdocs. Comprobar git diff; no reformatear masivamente archivos de otros integrantes. Para empezar una jornada, guardar cambios propios y actualizar main con fast-forward; volver después a la rama personal. Resolver conflictos de forma revisada, sin force push ni reescritura del historial publicado.

```bash
git status
git diff
git add docs/equipo/REDISENO_REPORTES.md
# Ejemplo: añadir solo los archivos realmente modificados por la tarea.
git commit -m "Documentar cambios de reportes"
git push -u origin reportes/nombre-del-integrante
```

Abrir un PR hacia main con: problema, resultado, fuentes/tablas, cambios de fórmula, pruebas y capturas sin secretos. Si modifica SQL, entregar una migración incremental revisable con precondiciones y procedimiento de reversión; no cambiar silenciosamente un seed ya aplicado. Ningún compañero debe desplegar ni actualizar producción como parte de un PR de reportes.

Criterios de entrega: tooltip y metodología funcionan; fechas y fuentes coinciden; alertas abren el mismo contexto; período vacío es correcto; consulta no modifica datos; se separan pruebas/producción; el informe describe exactamente lo implementado. No afirmar modelos predictivos entrenados, comprobantes SUNAT o correos entregados si no existen evidencias.

## 8 Alternativas y solución de problemas

Windows nativo: admite Dolibarr, pero requiere instalar servidor web, PHP y MariaDB; copiar el módulo en el custom del htdocs elegido. Crear ZIP portable con python scripts/dev/package-reportes.py e instalarlo como módulo externo. El ZIP incluye el código, no ejecuta el SQL de cohorte. Importar el SQL adaptado con el cliente MariaDB de esa instalación. Los scripts Bash/systemctl y las rutas Linux de esta guía no funcionan directamente en PowerShell. No instalar WAMP y Apache Windows duplicados en el mismo puerto.

VMware: usar la misma versión de Ubuntu, recursos propuestos y NAT. Los pasos dentro de Linux son iguales; únicamente cambia la creación de VM y los snapshots. Si el equipo ya domina VMware, no necesita migrar a VirtualBox. No se prescribe ninguna función o licencia de pago.

Problemas frecuentes:
- Virtualización no disponible: revisar VT-x/AMD-V y requisitos del hipervisor. No desactivar protecciones de Windows sin un diagnóstico específico.
- localhost no abre: abrir dentro de la VM y comprobar systemctl status apache2 y sudo apache2ctl configtest.
- Acceso denegado en Apache: el alias usa Require local; está pensado para el navegador de Ubuntu, no para exponer el ERP en la red.
- Módulo no aparece: verificar custom/starbuckskpi/core/modules, activar y conceder permiso.
- Tabla/vista sbpe inexistente: revisar instalación de cohorte; no recargar a ciegas.
- Error en importación: detenerse; revisar permisos, módulos y snapshot. No usar --force.
- Verificador exige 62 productos: usar scripts/dev/comprobar-reportes.php para la VM.
- CSV sin filas: comprobar filtros y corte de datos; no implica fuente desconectada.
- Web sin catálogo: verificar puente local; no necesita resolverse para desarrollar reportes académicos.

Documentación oficial consultada para preparar la guía:
https://wiki.dolibarr.org/index.php/Installation_/_Setup
https://wiki.dolibarr.org/index.php/Prerequisites
https://wiki.dolibarr.org/index.php/Versions
https://github.com/Dolibarr/dolibarr/tree/24.0.1
https://www.virtualbox.org/manual/
https://ubuntu.com/download/desktop

Límite de validación: se revisaron los archivos versionados, la sintaxis de los ayudantes, el ZIP y el Word. No se ejecutó una instalación completa de Windows/VirtualBox en esta laptop. El primer integrante debe confirmar el recorrido en una VM limpia y registrar versiones y resultados antes de replicarlo al resto.
