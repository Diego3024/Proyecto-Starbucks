# Revisión y despliegue de reportes Dolibarr

Cada integrante modifica su rama y abre un Pull Request hacia `main`. El compañero revisa los cambios y hace Merge cuando las pruebas pasan. Este flujo comprueba y actualiza **únicamente `dolibarr/starbuckskpi`**, el módulo de reportes. La tienda de Starbucks y su publicación Vercel quedan fuera: no se compilan, despliegan ni reinician, y tampoco se actualiza el módulo de pagos/puente.

El despliegue empieza **desactivado**. Este PR no registra un runner ni sustituye el módulo instalado; un administrador debe completar la preparación después de revisar el código.

## Pruebas y versiones

GitHub usa un anfitrión Ubuntu 24.04 para organizar contenedores. Las pruebas de empaquetado/recuperación corren dentro de Ubuntu 20.04. PHP se comprueba dentro de la misma base oficial PHP/Apache del contenedor actual de Dolibarr, con las mismas extensiones. Las imágenes base se fijan por digest.

| Componente de Dolibarr | Versión objetivo |
|---|---|
| Ubuntu de la VM | 20.04 LTS; instalación actual 20.04.6 |
| PHP en Docker | 8.3.36 |
| Apache en Docker | 2.4.69 |
| MariaDB en Docker | 10.11.19 |
| Núcleo Dolibarr | 24.0.1 |

Estas versiones están en `infra/ubuntu/versions.json`. Antes de tocar código se comparan las cinco versiones reales con el manifiesto del paquete; una diferencia detiene el despliegue. CI verifica PHP, Apache y la imagen exacta de MariaDB, pero no inicia una base operativa ni reinstala el núcleo. No se clona el kernel ni el motor Docker del anfitrión GitHub.

Cada Pull Request pertinente valida sintaxis PHP, integridad del paquete, exclusión de secretos/tienda y recuperación ante errores. Los cambios exclusivos de `src/`, `public/` o configuración de la tienda no activan este flujo. Los Pull Requests nunca se despliegan ni ejecutan en la VM con este workflow. El despliegue exige `main`, pruebas verdes y `DOLIBARR_DEPLOY_ENABLED=true`; la ejecución manual también exige `main`.

## Preparación del administrador

La cuenta autora puede subir código, pero no administra el repositorio. El propietario necesita registrar el runner y configurar la variable. GitHub requiere permisos administrativos para registrar un runner: [instrucciones oficiales](https://docs.github.com/en/actions/how-tos/manage-runners/self-hosted-runners/add-runners).

1. Revisar este PR, especialmente `.github/workflows/dolibarr.yml` y `scripts/cicd/`. Integrarlo cuando las pruebas estén verdes. El primer Merge no despliega mientras la variable permanezca desactivada.
2. En Ubuntu, obtener una copia revisada de `main` en una carpeta separada de las carpetas que sirven Dolibarr y la tienda. Desde esa copia, instalar el ayudante:

```bash
sudo python3 scripts/cicd/install_deployer.py --erp-url http://IP-DE-LA-VM/dolibarr
```

El instalador comprueba Dolibarr existente, crea la cuenta dedicada `dolibarr-ci` y guarda la configuración local en `/etc/dolibarr-deploy.json`. Instala una copia revisada del desplegador propiedad de root. El runner solo puede invocar esa entrada por sudo: no recibe sudo general ni se añade al grupo Docker. No necesita Node, `.env.local` o el servicio de la tienda. Requiere los contenedores existentes `starbucks-erp` y `starbucks-db`; sus nombres pertenecen a la instalación actual, no implican desplegar el frontend.

3. El propietario abre [Settings → Actions → Runners → New self-hosted runner](https://github.com/Diego3024/Proyecto-Starbucks/settings/actions/runners/new), elige Linux x64 y usa la versión y checksum indicados por GitHub. Descargar y extraer el runner oficial en `/var/lib/dolibarr-ci/actions-runner`, propiedad de `dolibarr-ci`. Seguir los comandos de descarga y registro como esa cuenta, por ejemplo tras `sudo -iu dolibarr-ci`; no ejecutar `config.sh` como root.
4. Registrar el runner para **este repositorio**, con etiqueta adicional **`dolibarr-ubuntu`**. El token temporal se introduce únicamente en Ubuntu, nunca en PR, chat ni archivos versionados. Conservar el directorio de trabajo/temporales predeterminado dentro de `/var/lib/dolibarr-ci`.
5. Desde la carpeta del runner, instalar e iniciar su servicio con la cuenta dedicada:

```bash
sudo ./svc.sh install dolibarr-ci
sudo ./svc.sh start
```

Comprobar que GitHub lo muestra `Idle` con las etiquetas `self-hosted`, `Linux`, `X64` y `dolibarr-ubuntu`. Necesita conexión saliente con GitHub, sin abrir SSH a Internet. Mantener las actualizaciones del runner activadas; las Actions fijadas requieren un runner moderno con Node 24 para su automatización interna. Ese Node del runner no compila ni modifica la tienda.

6. En **Settings → Secrets and variables → Actions → Variables**, crear `DOLIBARR_DEPLOY_ENABLED` con valor exacto `true`. Es un interruptor, no un secreto. Habilitar Actions si estuviera deshabilitado y verificar minutos/almacenamiento disponibles del plan.
7. En **Actions → Pruebas y despliegue Dolibarr → Run workflow**, elegir `main`. Comprobar el primer despliegue y abrir los reportes con sesión. Los posteriores Merge pertinentes serán automáticos. Una ejecución antigua que ya no coincida con el último commit de `main` se omite.

Si el plan del repositorio permite reglas de protección, exigir revisión y el check `Verificar reportes Dolibarr` en `main`. Revisar especialmente cambios de workflows y del desplegador: los colaboradores con permiso de escritura pueden modificar automatizaciones.

## Actualización y recuperación

El paquete contiene solo el módulo de reportes y un manifiesto de hashes/commit/versiones. El desplegador rechaza rutas ajenas, enlaces, contenido de la tienda y archivos privados antes de tocar código.

Se respaldan la base local, `conf.php` y el módulo anterior en `/opt/dolibarr-cicd/backup-*`, con acceso privado. Un fallo de respaldo detiene el cambio. Se sustituye `custom/starbuckskpi`, se recarga Apache de Dolibarr de forma gradual y se reconstruye el dataset real de reportes con consultas de lectura, como `www-data`. También se comprueba la respuesta HTTP de Dolibarr. Puede haber una transición breve de los reportes al sustituir su carpeta.

Si falla la comprobación, se recupera el módulo anterior, se recarga Apache y se recalcula su dataset/caché. No se restaura la base automáticamente: no se ejecutan instaladores SQL, recargan cohortes ni habilitan módulos. No se crean compras, pagos o correos. Si un cambio depende de una migración, documentarla y coordinarla aparte antes de desplegar. Los archivos manuales dentro de `starbuckskpi` se respaldan pero se reemplazan con el módulo; revisarlos antes del primer despliegue.

El núcleo Dolibarr, los datos operativos, `demomercadopago`, `.output`, `.env.local`, Node, el servicio de tienda y Vercel se conservan. La versión instalada del módulo se registra en `/opt/dolibarr-cicd/current.json`; no se actualiza el checkout de desarrollo. Los cambios del desplegador privilegiado se revisan e instalan explícitamente con `install_deployer.py --update --erp-url ...`.

Para una actualización de PHP/Apache/MariaDB/Dolibarr/Ubuntu, coordinar los cambios de versiones e imágenes del PR con el servidor; no se actualiza infraestructura automáticamente. Los respaldos no se purgan automáticamente. Para pausar futuros despliegues, poner `DOLIBARR_DEPLOY_ENABLED=false`; eso no interrumpe uno que ya esté ejecutándose. No cancelar a mitad de una sustitución. Tras un corte eléctrico, revisar el servicio y los respaldos antes de restaurar nada; no restaurar una base encima de datos posteriores.

```bash
sudo cat /opt/dolibarr-cicd/current.json
sudo docker logs --tail 50 starbucks-erp
```

Los respaldos contienen secretos y nunca deben subirse a GitHub. Las pruebas usan carpetas temporales y dobles de servicios para validar recuperación y alcance; la primera ejecución real de CD queda pendiente del administrador después del Merge. Este flujo no cambia la integración Vercel existente del repositorio: sus checks externos pueden seguir apareciendo por separado.
