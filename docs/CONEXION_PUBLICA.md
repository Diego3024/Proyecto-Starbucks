# Conexión pública de la tienda y Dolibarr

Enlace de producción vigente: **https://starbucks-green-glow-prototipo.vercel.app**.

La tienda se publica con funciones de servidor en el plan Hobby. El servidor de Vercel usa `DOLIBARR_BRIDGE_URL` y la clave privada `DOLIBARR_BRIDGE_KEY` para consultar la laptop. Gemini conserva su clave en `.env.local` y responde mediante el relay autenticado de la laptop. Las credenciales de Mercado Pago permanecen en Dolibarr. Ninguna clave se incluye en GitHub ni en el navegador del comprador.

## Al encender nuevamente

1. Iniciar Apache/MariaDB y ejecutar `scripts/project.sh start`, `scripts/project.sh bridge` y, para compartir también la tienda local, `scripts/project.sh tunnel`.
2. Leer las direcciones NUEVAS del proceso actual de Cloudflare. El túnel del puente apunta a `127.0.0.1:8092`; el de la tienda, a `127.0.0.1:3000`.
3. Guardar el origen HTTPS del puente en **Caja Mercado Pago → Producción → Dirección pública**. Esto corrige los enlaces de pago y QR generados en Dolibarr.
4. En el proyecto de Vercel enlazado localmente mediante `.vercel/project.json`, actualizar la variable de producción `DOLIBARR_BRIDGE_URL` a `https://NUEVO-TUNEL/dolibarr/custom/demomercadopago/storefront.php`. Conservar la clave privada existente y realizar un nuevo despliegue; guardar la variable sin desplegar no actualiza funciones ya publicadas.
5. Mercado Pago debe tener guardado en PRODUCCIÓN el evento **Order (Mercado Pago)** y esta URL estable:
   `https://starbucks-green-glow-prototipo.vercel.app/api/mercadopago/webhook`.
   Si se conserva este dominio, el cambio siguiente de túnel requiere actualizar Vercel y Dolibarr, no esta URL estable. No regenerar la firma secreta.
6. Comprobar el catálogo público, el chatbot y el relay de notificaciones. No afirmar que todo funciona únicamente porque Cloudflare muestre «active».

## Comprobaciones

- `GET /api/dolibarr/catalog`: HTTP 200, `status=connected`, productos y precios actuales de Dolibarr. Actualmente hay 51 productos vendibles.
- `POST /api/chat`: respuesta de texto mediante streaming desde Gemini.
- `POST /api/mercadopago/webhook`: un aviso sin firma válida debe rechazarse; no debe marcar una compra como pagada.
- Conciliador local `starbucks-web-reconcile.service` activo. Verifica los pagos de pedidos web pendientes; no presenta cargos nuevos.
- Una compra solo descuenta stock y genera sus documentos después de la confirmación y validación del pago en el servidor. Un pedido creado y luego cancelado sin pagar libera su reserva.

El 24/10/2026 se comprobó desde Vercel un pedido técnico de S/2, consulta de estado y cancelación: el stock disponible volvió a 40, sin cargos enviados. El chatbot público respondió y el catálogo devolvió 51 productos con producción habilitada. La prueba técnica no es una nueva prueba de transferencia bancaria.

El intervalo autorizado de esta instalación para la prueba Yape continúa siendo **S/2 a S/20**. Mantener la laptop y los servicios encendidos para que la página pública pueda consultar stock, responder con Gemini y procesar/conciliar compras.

## Publicación gratuita y archivos

Vercel bloqueó un despliegue por permisos del autor del commit. Se publicó un paquete de archivos con la cuenta propietaria del proyecto, conservando la fuente y sin cambiar autores ni reescribir Git. El paquete contiene solo `src`, `public` y los archivos de configuración necesarios para la web. `.vercelignore` excluye base de datos, respaldos, claves, runtime y módulos PHP de las futuras cargas a Vercel. El código completo y los SQL académicos sí se conservan en el repositorio y en el paquete del USB.

No subir `.env.local`, archivos de autenticación ni respaldos operativos a un repositorio o a un paquete público. `.vercel/project.json` y `runtime/active-connections.json` son configuración local ignorada por Git.
