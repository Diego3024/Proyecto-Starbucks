# Verificación de carrito y existencias — 24/10/2026

- El botón de cada producto del Barista utiliza la misma acción del catálogo: exige sesión y verifica conexión, existencias y límite por producto.
- La tarjeta muestra la cantidad actual del carrito. El asistente indica que se pulse el botón; sus mensajes no ejecutan compras.
- `npm run typecheck` y `npm run build`: correctos. Publicación gratuita en https://starbucks-green-glow-prototipo.vercel.app/.
- Prueba del botón en navegador local: cantidad de 2 a 3; retirada la unidad añadida, conservando las dos unidades previas.
- En Vercel se verificó la respuesta de Gemini con tarjeta y botón. Sin sesión, exige iniciar sesión antes de agregar.

## Compra simulada y sincronización

En la caja académica de Dolibarr se creó una compra de una unidad de `PRUEBA-YAPE-1SOL` (precio vigente S/ 2). Se usó exclusivamente **Simular aprobación local sin Mercado Pago**.

- Pedido: `SO2610-0010` (ID 2668), venta de módulo 23, entorno `test`.
- Factura interna: `IN2610-0009`, PDF generado.
- Referencia: `SIM-MP-1-23`, sin dinero real.
- Stock físico en ALM-PIL-LIM: **40 → 39**.
- Movimiento nativo de inventario 9477: **−1**, ligado al pedido.
- El catálogo servido por Vercel devolvió **39** unidades.

Además, desde la API de la web publicada se creó un pedido pendiente de una unidad: la disponibilidad pasó **39 → 38** por la reserva. Al cancelarlo volvió a **39**. No se aprobó un pago de producción ni se creó factura para ese pedido pendiente.

`python3 tests/bridge_integration.py`: 12 comprobaciones correctas (multilínea, precios calculados por ERP, reservas, idempotencia, rechazo de autorización inválida y liberación al cancelar). El carrito de prueba se ajustó a una unidad de cada producto para respetar el límite configurado de S/ 20; total S/ 18.40.

Esta prueba confirma el descuento mediante el flujo académico compartido y su propagación al catálogo público. No constituye una nueva prueba de cobro real completo desde la web. La web sigue cobrando mediante Mercado Pago de producción; no se habilitó una aprobación simulada pública.
