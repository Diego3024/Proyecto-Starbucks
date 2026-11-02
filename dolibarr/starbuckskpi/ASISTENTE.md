# Asistente de ventas con evidencia · primera versión

Panel compartido por los reportes, con preguntas escritas, dictado por turnos
en navegadores compatibles y lectura de respuesta. No es una llamada de voz
continua: Gemini Live queda para una fase posterior. El dictado usa el servicio
del navegador y puede enviar audio a su proveedor. Requiere HTTPS confiable,
permiso de micrófono y una acción del usuario. Conserva sólo los últimos turnos
en memoria de la página; al navegar se pierde la conversación.

El endpoint requiere sesión Dolibarr, token CSRF, permiso del módulo y lectura
de facturas (o administrador). La selección de área es contexto visual, no un
permiso. Esta versión consulta únicamente facturación de ventas y productos;
no afirma conocer stock, compras, caja o Tickets. No altera registros.

Gemini propone un producto y fechas en JSON. PHP valida fechas reales, máximo
366 días y ausencia de fechas futuras. Ejecuta consultas SELECT fijas de la
entidad activa para calcular cifras netas/con IGV, unidades, comprobantes,
comparativo, evolución mensual y destacados. Usa centavos para el dinero.
Las referencias exactas tienen prioridad; las coincidencias ambiguas requieren
que el usuario elija un producto. No ejecuta SQL ni código del modelo.

Una segunda petición explica la evidencia y propone acciones con plazo,
indicador y revisión. La respuesta puede equivocarse: el panel conserva las
cifras originales del servidor en «Ver cifras consultadas en Dolibarr» y ofrece
el enlace al reporte. Se distingue ausencia de registros de falta de demanda,
se informa el último registro disponible y las recomendaciones no son hechos
ni resultados garantizados. Los datos del equipo son académicos y sintéticos.

Configuración privada fuera de htdocs y Git: `SB_ASSISTANT_CONFIG` o, por defecto,
`/opt/project/runtime/assistant-config.json`, con campos `key` y `model`.
Leer únicamente por el usuario web y administradores (por ejemplo root:www-data
0640). Nunca poner la clave en JavaScript, parámetros URL o volcados públicos.
El modelo predeterminado es `gemini-3.1-flash-lite`; confirmar disponibilidad
y cuota en el proyecto Google. Maneja errores de conexión, cuota y respuesta
vacía sin presentar respuestas simuladas. Hay un intervalo mínimo de ocho
segundos entre consultas por sesión y contexto de cuatro mensajes como máximo.

Las preguntas y resúmenes enviados a la API están sujetos a las condiciones
del servicio gratuito. Usar sólo datos académicos no confidenciales; no enviar
información personal, secretos ni registros comerciales confidenciales.

Verificación automatizada: `php tests/reportes/assistant.test.php` comprueba
fechas inválidas/futuras, fuentes sin ventas nuevas pero con cobertura antigua,
filtros de entidad, consultas de sólo lectura y aclaración de productos.
La prueba en la VM usa una pregunta autenticada sobre producto y comparación
mensual; no forma parte del CI, no requiere publicar credenciales ni usar cuota
durante las pruebas automáticas.

HTTPS de la VM: `https://192.168.41.133:8443/dolibarr/`. El proxy local tiene un
certificado emitido por una CA privada restringida a esa IP y al nombre ubuntu.
Cada equipo cliente debe confiar en esa CA. No sirve aceptar una advertencia
en cada visita como configuración definitiva del micrófono. Claves TLS privadas
permanecen en `/etc/starbucks-assistant/tls/` y nunca se publican en Git.
