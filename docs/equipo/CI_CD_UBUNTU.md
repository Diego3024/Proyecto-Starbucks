# Revisión y despliegue en Ubuntu

Cada integrante sube cambios en una rama propia y abre un Pull Request hacia `main`. El compañero revisa y hace Merge cuando las pruebas pasan. GitHub Actions compila y prepara la versión de Node; Ubuntu recibe ese paquete y actualiza la tienda y los dos módulos personalizados. No requiere Vercel, túneles públicos ni contraseñas SSH guardadas en GitHub.

El despliegue empieza **desactivado**. Este PR no registra un runner ni modifica la instalación que ya está funcionando. Un administrador del repositorio debe completar la preparación siguiente después de revisar el código.

## Qué comprueba cada Pull Request

El trabajo `Verificar proyecto` corre en una máquina de GitHub con Node 24 y PHP 8.3. Instala las dependencias fijadas, comprueba TypeScript y sintaxis PHP, ejecuta los validadores de pagos sin cobrar, prueba integridad/recuperación del despliegue y compila el servidor Node. También comprueba que puede empaquetarlo sin `.env`, claves del worker ni `conf.php`.

Los Pull Requests nunca ejecutan trabajos en la VM. El despliegue solo se admite desde `main`, después de las pruebas y con `UBUNTU_DEPLOY_ENABLED=true`. Una ejecución manual también exige seleccionar `main`. Las Actions externas están fijadas a commits concretos.

## Preparación del administrador

La cuenta que abrió el PR puede subir código, pero no tiene administración del repositorio. El propietario necesita registrar el runner y configurar la variable. GitHub requiere permisos administrativos para añadir un runner al repositorio: [instrucciones oficiales](https://docs.github.com/en/actions/how-tos/manage-runners/self-hosted-runners/add-runners).

1. Revisar este PR, especialmente `.github/workflows/ubuntu.yml` y `scripts/cicd/`. Integrarlo cuando las pruebas estén verdes. Al estar desactivado CD, ese primer Merge no cambia Ubuntu.
2. En Ubuntu, obtener una copia revisada de `main` en una carpeta de trabajo separada de la instalación que está sirviendo la tienda. No usar el directorio activo como checkout de Actions.
3. Desde esa copia revisada, instalar el ayudante. Ejemplo para la VM existente; ajustar las rutas y el origen de la tienda a su configuración real:

```bash
sudo python3 scripts/cicd/install_deployer.py \
  --project /home/miguel/proyectos/Proyecto-Starbucks \
  --app-user miguel \
  --base-url http://IP-DE-LA-VM:3000
```

El instalador comprueba la aplicación existente, crea una cuenta dedicada `starbucks-ci` y guarda configuración local en `/etc/starbucks-deploy.json`. Instala una copia revisada del desplegador propiedad de root; el runner solo puede invocar esa entrada por sudo. **No** se añade al grupo Docker ni recibe sudo general. El instalador no despliega código, cambia la clave SSH ni copia contraseñas a GitHub. Requiere los contenedores `starbucks-erp` y `starbucks-db`, el servicio `starbucks-web` y el directorio de datos de la instalación local ya preparada.

4. El propietario abre [Settings → Actions → Runners → New self-hosted runner](https://github.com/Diego3024/Proyecto-Starbucks/settings/actions/runners/new), elige Linux x64 y utiliza la versión actual y el checksum que muestra GitHub. Descargar y extraer el runner oficial en `/var/lib/starbucks-ci/actions-runner`, propiedad de `starbucks-ci`. Seguir los comandos de descarga de esa pantalla como esa cuenta, por ejemplo tras `sudo -iu starbucks-ci`. No ejecutar `config.sh` como root.
5. Registrar el runner para **este repositorio**, con etiqueta adicional **`starbucks-ubuntu`**. El token temporal de registro se introduce únicamente en Ubuntu; no se comparte por PR, chat ni archivos versionados. El directorio de trabajo debe quedar dentro de `/var/lib/starbucks-ci`, incluido su directorio temporal predeterminado.
6. Desde la carpeta del runner, instalar e iniciar su servicio con la cuenta dedicada:

```bash
sudo ./svc.sh install starbucks-ci
sudo ./svc.sh start
```

Comprobar en GitHub que aparece `Idle` con las etiquetas `self-hosted`, `Linux`, `X64` y `starbucks-ubuntu`. La VM necesita conexión saliente con GitHub; no se abre su SSH a Internet. Mantener las actualizaciones del runner activadas; las Actions usadas requieren un runner moderno con Node 24.

7. En **Settings → Secrets and variables → Actions → Variables**, crear la variable de repositorio `UBUNTU_DEPLOY_ENABLED` con valor exacto `true`. Es un interruptor, no un secreto. Habilitar Actions para el repositorio si estuviera deshabilitado; verificar la disponibilidad de minutos/almacenamiento del plan antes de habilitarlo.
8. En **Actions → Pruebas y despliegue Ubuntu → Run workflow**, elegir `main`. El primer despliegue debe terminar verde y el catálogo responder `connected`. En posteriores Merge hacia `main`, el mismo flujo será automático. Si una ejecución ya no corresponde al último commit de `main`, se omite para no instalar una versión antigua.

La cuenta del runner queda limitada a este repositorio. Sus colaboradores con permiso de escritura pueden modificar automatizaciones: revisar también los cambios de `.github/workflows/` y del desplegador antes de integrarlos. Si el plan del repositorio permite reglas de protección, exigir revisión y el check `Verificar proyecto` para `main`.

## Qué se actualiza y qué se conserva

El paquete contiene `.output`, `dolibarr/starbuckskpi` y `dolibarr/demomercadopago`. La compilación ocurre en GitHub sin las claves locales. El runner no hace `npm install` ni ejecuta código del checkout como root en Ubuntu. El desplegador valida rutas, tipos de archivo, commit y hashes del paquete antes de detener la tienda.

Antes de cambiar código se respaldan la base local, `.env.local`, `conf.php` y el código anterior en `/opt/starbucks/deploy/backup-*`, con acceso privado. Si falla el respaldo, el código activo no se toca. Se mantiene la clave local `demomercadopago/lib/worker-key.php` si existe. No se restaura la base automáticamente: el despliegue **no ejecuta SQL**, no recarga cohortes, no reactiva módulos y no crea compras ni pagos. Tampoco habilita Mercado Pago, Gemini, SMTP o conciliadores.

Después se sustituye la compilación y las carpetas de ambos módulos y se reinicia `starbucks-web`. Apache/Dolibarr permanece activo; pueden existir unos segundos de transición entre las carpetas de módulos. Si falla el inicio, la portada o la conexión del catálogo, se recuperan las carpetas anteriores y se reinicia la tienda. Los respaldos se conservan para revisión; su espacio debe administrarse con el responsable, no se purgan automáticamente.

El checkout de desarrollo queda intacto. El código que sirve la VM puede ser más reciente que el `git log` de ese checkout: la versión instalada se registra en `/opt/starbucks/deploy/current.json`, con su commit y respaldo. Los cambios del desplegador privilegiado requieren revisión e instalación explícita mediante `install_deployer.py --update` con los mismos parámetros; no se actualiza a sí mismo desde Actions.

Cambios de esquema, módulos nativos, núcleo Dolibarr, extensiones PHP o versión mayor de Node requieren una intervención aparte. Si el nuevo código depende de una migración SQL, documentarla y coordinarla antes del despliegue; este flujo no aplica migraciones por su cuenta. Archivos manuales dentro de los dos módulos personalizados, salvo la clave indicada, deben revisarse antes del primer despliegue porque se reemplaza el código de esas carpetas.

## Operación y recuperación

```bash
starbucks status
sudo journalctl -u starbucks-web -n 50 --no-pager
sudo cat /opt/starbucks/deploy/current.json
```

Para pausar **futuros despliegues**, cambiar `UBUNTU_DEPLOY_ENABLED` a `false`; esto no interrumpe un trabajo que ya está ejecutándose ni detiene la tienda. No cancelar a mitad de una sustitución de código. Si una recuperación automática falla, detener nuevos despliegues y revisar el respaldo registrado antes de cualquier restauración manual. No restaurar una base encima de datos posteriores.

Una caída de conexión o un corte eléctrico no garantiza ejecutar el recuperador: revisar `backup-*`, el servicio y el catálogo al volver a encender. Los respaldos contienen secretos y nunca deben adjuntarse a GitHub.

## Comprobaciones locales

En Linux con Node 24 y PHP 8.3:

```bash
npm ci
npm run typecheck
npm run test:payments
python3 -m unittest discover -s tests/cicd -v
NITRO_PRESET=node-server npm run build
python3 scripts/cicd/package_release.py --sha "$(git rev-parse HEAD)" --output artifacts/ubuntu-release.tar.gz
```

Las pruebas de CI/CD usan archivos temporales y dobles de servicios para comprobar paquete, secretos y reversión. No sustituyen la primera ejecución autenticada de GitHub Actions tras registrar el runner. El despliegue real debe validarse con el propietario después del Merge.
