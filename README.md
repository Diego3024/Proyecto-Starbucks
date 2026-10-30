# Starbucks · Tienda web conectada a Dolibarr

## Revisar y actualizar los reportes de Dolibarr

El flujo de [CI/CD de reportes Dolibarr](docs/equipo/CI_CD_DOLIBARR.md) comprueba los cambios del módulo `starbuckskpi` y prepara su despliegue desde `main` con respaldo y recuperación de código. Empieza desactivado: el propietario debe registrar el runner de la VM y habilitarlo después de la revisión. La tienda y su publicación Vercel quedan fuera de este flujo; no se importan bases de datos.

## Equipo en Windows o máquina virtual Linux

Empezar por [agente.md: contexto e instalación del equipo](agente.md) y la [actualización al dashboard de 23 reportes](docs/equipo/ACTUALIZACION_REPORTES_23.md). El código incluye tres áreas, Anticipar y Cómo leer, más el selector de local en checkout. Los generadores de datos 2025–2026 requieren adaptar los IDs a cada instalación; no se comparte la base privada. El Word de planificación y parte de la guía anterior describen la versión histórica de 20 reportes.

Para instalar una copia local de pruebas y colaborar en reportes, comenzar por [la guía Windows con VM Ubuntu](docs/equipo/GUIA_WINDOWS_VM.md), descargar [la guía en Word](docs/equipo/Guia_equipo_Windows_VM_Linux.docx) y revisar [el acuerdo histórico de rediseño](docs/equipo/REDISENO_REPORTES.md). Para trabajar en reportes no hace falta habilitar cobros, correo, túneles ni Gemini, pero sí preparar las estructuras de integración que consulta el dashboard. El repositorio incluye los módulos y SQL académicos, no el núcleo Dolibarr ni la base privada.


Proyecto académico. La página utiliza la versión `01b24df` de [starbucks-green-glow](https://github.com/Gabriel872336/starbucks-green-glow), incorporada al historial de [Proyecto-Starbucks](https://github.com/Diego3024/Proyecto-Starbucks). El prototipo estático anterior queda en `legacy/` y en el historial Git.

## Qué funciona

- Catálogo con **precios incluyendo impuestos y stock disponible del almacén Dolibarr**. Las referencias, no los IDs numéricos de la web, identifican cada producto.
- Carrito de varios productos; el servidor vuelve a calcular todo con los precios del ERP. Si Dolibarr está apagado, se bloquean las compras.
- Pedido nativo, cliente y reserva de existencias durante 15 minutos. La reserva reduce disponibilidad; el stock físico se descuenta tras el pago aprobado.
- Yape con **Mercado Pago de producción** usando las credenciales ya guardadas en Dolibarr. Se ingresa celular y código de Aprobar compras. La web no solicita tarjeta ni guarda el código de Yape.
- Verificación de destinatario, referencia, PEN, importe total e importe efectivamente pagado. Un pago parcial o rechazado no confirma la compra.
- Al aprobarse: salida de cada producto, factura interna pagada, registro bancario en `MP-LIVE`, cierre del pedido y PDF. Se confirman juntos dentro de una transacción local. Los reintentos y notificaciones repetidas no vuelven a descontar.
- Consulta del estado y conciliación cada 15 segundos para recuperar respuestas perdidas. Un intento incierto no habilita otro cobro.
- Comprobante del navegador generado desde el detalle confirmado del servidor. Dolibarr conserva su propio PDF para la cola de correo SMTP existente. Una falla de correo no revierte ni repite el pago.

Las membresías siguen siendo propuestas académicas sin cobro. Los nuevos productos físicos se crean con stock **cero**, sin alterar los precios o existencias de los ya registrados. Los packs están modelados como productos terminados independientes; no consumen recetas o componentes automáticamente.

## Arrancar en la laptop

Requiere Node 24 (o >=22.12), PHP/Dolibarr y MariaDB activos.

```bash
nvm use
npm ci
npm run build
```

1. Empaquetar el módulo: `python3 scripts/package-dolibarr.py`.
2. En Dolibarr: Configuración → Módulos → Instalar módulo externo. Cargar `artifacts/module_demomercadopago-1.4.0.zip`. Se actualiza `demomercadopago`; las credenciales de Mercado Pago permanecen en la base de datos.
3. Abrir `/dolibarr/custom/demomercadopago/storefront-setup.php` como administrador y preparar la conexión. Usa almacén 1 (`ALM-PIL-LIM`) y el administrador configurador como operador. Las instalaciones con otra entidad/almacén requieren ajustar esa selección antes de habilitarla.
4. Descargar la configuración privada y guardarla como `.env.local` junto a `package.json`. Ese archivo se excluye de Git. No se necesitan Client Secret ni nuevas credenciales Mercado Pago en la web.
5. Para el Barista, copia la clave de Gemini desde Google AI Studio en `GEMINI_API_KEY` dentro de `.env.local`. La clave se utiliza solo desde `/api/chat` en el servidor; el modelo predeterminado es `gemini-3.1-flash-lite`. No la pegues en el chat ni en GitHub. Reinicia la tienda después de guardarla.
6. Arrancar con `npm start`; abrir `http://localhost:3000`.

El chatbot publicado en Vercel usa el mismo puente privado de Dolibarr para consultar Gemini en la laptop cuando no tiene una clave Gemini propia. La clave Gemini permanece en `.env.local`; Vercel solo necesita `DOLIBARR_BRIDGE_URL` y `DOLIBARR_BRIDGE_KEY`. La ruta restringida `/starbucks/barista` transmite la respuesta del servidor local y exige la clave del puente. Mantenga activos la tienda Node local, el puente y su túnel (`scripts/project.sh start` y `scripts/project.sh bridge`). Si se apagan o cambia la URL sin actualizar Vercel y desplegar de nuevo, el asistente responde con un aviso de desconexión. Una clave Gemini válida y acceso a su API siguen siendo necesarios.

### Base de datos y trabajo en equipo

No se versiona un volcado de la base MariaDB de la laptop: puede contener clientes, movimientos, credenciales y datos de Mercado Pago. Cada integrante debe tener su propia instalación de Dolibarr/MariaDB. El módulo crea sus tablas al instalarse; `dolibarr/demomercadopago/storefront-setup.php` prepara la integración y carga de forma idempotente las referencias definidas en `dolibarr/demomercadopago/web-products.json` (stock inicial cero). Ese es el inicializador de datos portable incluido con el proyecto; no ejecuta cobros ni crea ventas históricas.

Los archivos `.env.local`, `.env.*`, `runtime/`, `artifacts/`, las claves del worker y las credenciales de Mercado Pago quedan fuera de Git. Cada integrante configura sus propios secretos localmente; compártanlos por un gestor de secretos, nunca en commits, issues o chats del repositorio.

Para completar el catálogo en una instalación existente sin reinstalar el módulo, ejecute `python3 scripts/import-catalog.py --apply`. Solicita el usuario/contraseña de su instalación y utiliza formularios nativos con token CSRF; omite referencias existentes. Sin `--apply` solo valida el archivo. El catálogo semilla contiene 51 referencias (21 originales del prototipo y 30 incorporadas del menú público de Starbucks Perú). La instalación piloto cuenta además con referencias previas: al 22/10/2026 tiene 51 productos en venta, incluyendo uno de prueba (50 excluyéndolo). Los 30 nuevos se crean con stock cero; las fotos de categoría son referenciales y los precios publicados «desde» se usan como base académica, con cálculo final de impuestos según Dolibarr. Las fuentes y fecha de consulta están en el JSON. La tienda y el Barista incorporan automáticamente las referencias que devuelve Dolibarr.

Para procesos que se puedan apagar/encender:

```bash
scripts/install-user-services.sh /ruta/privada/worker-auth.json
scripts/project.sh start
scripts/project.sh tunnel
scripts/project.sh stop
```

El archivo privado `worker-auth.json` y `lib/worker-key.php` pertenecen al worker local; nunca se incluyen en Git. El instalador de Dolibarr reemplaza la carpeta del módulo: al actualizar, empaquete también la clave existente mediante `python3 scripts/package-dolibarr.py --worker-key-file /ruta/privada/worker-key.php`. Ese ZIP contiene una credencial, queda en `artifacts/` (excluido de Git) y es solo para instalación local; no lo publique. El ZIP sin esa opción requiere restaurar la clave del worker antes de arrancar la conciliación. Los servicios no se habilitan para arrancar automáticamente al iniciar sesión. La orden `stop` detiene web, conciliación web y su túnel. Apache/MariaDB conservan su administración habitual del sistema.

## Local y túnel

El navegador llama rutas relativas `/api/dolibarr/*`. El servidor web de la laptop llama al PHP por `127.0.0.1`; así funciona igual al entrar por localhost o por el dominio del túnel. La clave privada y el Access Token no se entregan al navegador. El servicio del túnel expone la tienda, no el panel de administración Dolibarr.

La dirección temporal aparece en `runtime/tunnel.log`. Al reiniciarlo puede cambiar. Para notificaciones push, configurar en Mercado Pago → Webhooks → Modo productivo → Orden (Mercado Pago):

```
https://DOMINIO-ACTUAL/api/mercadopago/webhook
```

Se reutiliza la clave de firma ya guardada en Dolibarr. La ruta comprueba la firma y encola el aviso; el worker recupera la order desde la API para verificarla. La respuesta síncrona de Yape y las consultas periódicas permiten conciliar aunque el webhook esté temporalmente desconectado. Para una web alojada en otro servidor, `DOLIBARR_BRIDGE_URL` debe apuntar al PHP por un túnel HTTPS de Dolibarr activo, con la misma clave privada en las variables del servidor remoto.

## Prueba real

1. Revisar stock y límites en Dolibarr. Se conserva el límite anterior de esta cuenta (S/ 20 al conectar); no se amplía automáticamente.
2. Agregar un producto con existencias (para una prueba pequeña: una unidad de `PRUEBA-YAPE-1SOL`, precio actualizado S/ 2; se conserva la referencia histórica).
3. Preparar pedido, revisar el monto confirmado y autorizar desde la cuenta Yape del comprador.
4. Verificar el estado pagado, la factura, el movimiento de stock y la actividad de Mercado Pago. La cifra del cobro es bruta; el saldo neto puede incluir comisiones.
5. Revisar recepción del correo. Se usa el SMTP de Dolibarr; su entrega debe comprobarse con la compra real.

El comprobante es interno académico, sin validez tributaria y sin emisión SUNAT. Los datos de cuenta de la web siguen siendo un perfil del prototipo en el navegador, no un sistema de identidad verificada. El historial local solo conserva compras confirmadas por el servidor; para abrir un comprobante vuelve a consultarse Dolibarr.

## Verificaciones sin cobrar

```bash
npm run typecheck
npm run test:payments
python3 tests/bridge_integration.py
```

El último comando usa `.env.local`, crea un único pedido técnico multítem, verifica precios del ERP, reservas, reintentos y rechazo de autorizaciones inválidas; cancela su reserva al terminar. No llama a Mercado Pago con un token válido ni genera un pago. El borrador permanece identificado como verificación técnica, sin factura ni salida de stock. Las pruebas con fixtures de producción solo evalúan validadores; no se publican endpoints de aprobación simulada.

Fuentes del flujo: [Yape con Orders](https://www.mercadopago.com.pe/developers/es/docs/checkout-api-orders/payment-integration/websites/yape?scope=prod), [notificaciones de Orders](https://www.mercadopago.com.pe/developers/es/docs/checkout-api-orders/notifications?scope=prod).


## Vercel funcional (plan Hobby)

`vercel.json` selecciona TanStack Start y `vite.config.ts` genera Vercel Functions al detectar `VERCEL=1`; en local sigue generando el servidor Node. No configure `.` como Output Directory ni publique únicamente `dist`.

1. Mantener Framework Preset **TanStack Start**, Node **24.x**, `npm ci` y `npm run build`. Quitar la sobreescritura de Output Directory.
2. Solo en **Production**, guardar `DOLIBARR_BRIDGE_URL=https://TUNEL-ACTUAL/dolibarr/custom/demomercadopago/storefront.php` y `DOLIBARR_BRIDGE_KEY` como secreto. No usar el prefijo `VITE_`. No habilitar producción real en previews ajenas.
3. En la laptop: `scripts/project.sh start` y `scripts/project.sh bridge`. Esto enciende la tienda local, el túnel restringido y la conciliación web; Apache y MariaDB deben estar activos. La URL aparece en `runtime/dolibarr-tunnel.log`. Expone `storefront.php` autenticado, `webhook.php` firmado, `public.php` para páginas de checkout con una capacidad de un solo pedido y `/starbucks/barista` autenticado para el chatbot local; el panel Dolibarr devuelve 404.
4. Desplegar la web. Comprobar `/api/dolibarr/catalog`, un pedido sin cobrar y su cancelación, y que el catálogo se cierre al apagar el puente. Cambiar el webhook productivo de Mercado Pago a `https://DOMINIO-VERCEL/api/mercadopago/webhook` después de verificarlo.
5. Si cambia la dirección temporal del puente, actualizar `DOLIBARR_BRIDGE_URL` y volver a desplegar. `scripts/project.sh stop` también detiene este puente y su túnel.

En Hobby, un commit de un colaborador en un repositorio privado puede quedar bloqueado por Vercel. La cuenta propietaria reconocida por Vercel debe realizar el commit/despliegue según las reglas del servicio; no requiere cambiar el proyecto a Pro si se publica desde esa cuenta. No falsear autores ni reescribir el historial para evitar ese control. Los despliegues automáticos desde otra identidad pueden seguir bloqueados.

### Actualizar la publicación

La cuenta propietaria del proyecto debe publicar el commit en `main`. Antes de compartir el enlace, verificar que Vercel muestre **Ready** y que `/api/dolibarr/catalog` responda conectado. Un push a GitHub no garantiza que el despliegue haya terminado.

## Catálogo y analítica para el equipo

El [estado del catálogo y de los reportes](docs/estado-catalogo-reportes.md) documenta las cifras verificadas, sus límites y cómo volver a consultarlas. El código del dashboard actual de 23 reportes está en `dolibarr/starbuckskpi/`. `python3 scripts/audit-monthly-reports.py --year 2026` consulta las estadísticas nativas sin crear compras ni pagos. La carga posterior de 240 ventas SIM y el nuevo historial mensual están documentados en [carga-academica-ventas.md](docs/carga-academica-ventas.md).

Al reiniciar la tienda o el proxy para actualizar código, los túneles conservan su proceso y dirección. Las dependencias de arranque usan `Wants` y `After`; `scripts/project.sh stop` sigue deteniendo todos los servicios. Mientras un origen se reinicia, el túnel puede responder desconectado. Un reinicio del propio túnel aún puede cambiar su dominio y exige actualizar Vercel.

## Inventario y ventas académicas

El piloto tiene 51 productos con existencias y el producto de prueba cuesta S/ 2.
Se añadieron 240 compras simuladas entre enero y octubre de 2026.
Consulta [la distribución, el reporte mensual y el SQL reproducible](docs/carga-academica-ventas.md).
Los datos SIM son académicos; el checkout Yape sigue siendo de producción con dinero real.
