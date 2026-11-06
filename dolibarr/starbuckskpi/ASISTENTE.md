# Asesor de dirección con evidencia

Panel compartido por los reportes, con preguntas escritas, dictado y voz en
vivo. «Dictar» escribe la pregunta para revisarla y enviarla; «Voz en vivo»
abre una conversación bidireccional con Gemini 3.8 Live, con audio nativo e
interrupciones. El usuario puede terminarla con el mismo botón. El dictado usa el servicio
del navegador y puede enviar audio a su proveedor. Requiere HTTPS confiable,
permiso de micrófono y una acción del usuario. La conversación, evidencia,
borrador y estado del panel se conservan en sessionStorage al cambiar de reporte
en la misma pestaña y origen. La clave de almacenamiento usa un identificador
opaco ligado a la sesión, usuario, entidad y permisos. Caduca tras dos horas de
inactividad; «Nueva conversación» permite borrarla. No se reutiliza entre
usuarios o sesiones. Las consultas pendientes se interrumpen al navegar y se
conserva la pregunta para reenviarla, sin repetir consumo automáticamente.

El endpoint requiere usuario interno, sesión Dolibarr, token CSRF y permiso
del módulo. Cada fuente comprueba sus propios permisos: facturas, stock y
productos, pedidos, compras de proveedores y Tickets, o administrador. La
selección de área es contexto visual, no un permiso ni un límite de consulta.
Se consultan resúmenes de las tres áreas desde cualquier reporte. Fuentes sin
permiso o no instaladas se identifican como indisponibles, nunca como cero.
No se envían nombres de clientes, contactos, asuntos ni textos privados de
incidencias. No altera registros.

En vivo, el audio pasa directamente del navegador a Gemini por una conexión
WebSocket. El servidor entrega sólo una credencial temporal de un uso, limitada
al modelo de voz y con
un minuto para iniciar; la clave API nunca llega al navegador. Las sesiones
terminan al cerrar el panel, navegar, pulsar terminar o cumplir diez minutos.
La transcripción disponible se muestra en el chat; puede contener errores.
Si el modelo necesita información, llama una herramienta que consulta el
endpoint existente de Dolibarr con sesión, CSRF y permisos por fuente. Los
resultados incluyen evidencia y fuentes; no se ejecuta SQL del modelo. La voz
puede tardar mientras se consulta, y las peticiones fallidas se informan sin
inventar datos. El estado de conversación de texto se mantiene en la pestaña;
al cambiar de reporte debe iniciarse una nueva sesión de voz.

Gemini propone producto y fechas en JSON para las consultas generales; PHP
resuelve los períodos relativos antes de validar esa propuesta. «Últimos N
meses» significa N meses calendario completos anteriores al mes actual;
«últimos N meses hasta hoy» incluye el mes actual y los N-1 anteriores.
Se informa el rango exacto, aunque los datos terminen antes. Los rankings
generales con período relativo se resuelven sin una primera petición al modelo.
Su respuesta de ranking se compone directamente de las filas calculadas por
Dolibarr, con fechas, orden, unidades/importes y aviso de cobertura: no depende
de Gemini. Los consejos de seguimiento sí usan el modelo. Antes de generarlos,
PHP convierte los importes a soles con dos decimales y conserva los valores en
céntimos originales para el respaldo. No se atribuyen lotes vencidos globales
a una referencia sin relación documentada ni se promueve su comercialización.
PHP valida fechas reales, máximo 366 días y ausencia de fechas futuras.
Ejecuta consultas SELECT fijas de la
entidad activa para calcular cifras netas/con IGV, unidades, comprobantes,
comparativo, costo histórico cuando exista, recurrencia sin identidades,
evolución mensual y rankings. Usa centavos para el dinero. «Menos vendidos»
ordena por unidades ascendentes, salvo que se pida importe. Parte del catálogo
vendible e incluye productos con cero ventas; excluye la referencia técnica
PRUEBA-YAPE-1SOL. El orden se calcula en SQL y se muestra junto a la respuesta.
Las referencias exactas tienen prioridad; las coincidencias ambiguas requieren
que el usuario elija un producto. No ejecuta SQL ni código del modelo.

El asesor distingue análisis de cifras, consejos de gestión y conversación
empresarial general. No exige que cada pregunta corresponda a un reporte ni
impone los encabezados HECHOS/INTERPRETACIÓN/PROPUESTA. Los consejos parten de
la decisión del usuario y pueden incluir campañas, organización del equipo,
pruebas pequeñas y criterios de revisión. El conocimiento general se permite
para proponer opciones; las afirmaciones sobre el negocio requieren evidencia.
Al repetir una pregunta de consejo, el servidor lo detecta sin depender del
modelo y solicita profundizar una opción con un ejemplo y pasos, conservando
las mismas fuentes y fechas.

Los seguimientos conservan un contexto estructurado de fechas, producto o grupo
de referencias, además del historial textual, incluso al navegar entre áreas.
Por ejemplo, después del ranking de agosto a octubre, «¿qué consejo me darías
para vender más el próximo mes?» conserva esos tres meses y productos como
base. El próximo mes es el horizonte de acción respecto a la fecha actual,
no un reemplazo del período histórico. Una fecha explícita cambia la base y
«Nueva conversación» borra el contexto. Sin contexto ni fechas, un consejo usa
los últimos tres meses completos. Las conversaciones ya guardadas recuperan
el contexto de su evidencia anterior. El servidor valida los parámetros y
vuelve a consultar las cifras: nunca confía en importes enviados por el cliente.

Las preguntas conceptuales o generales pueden responderse sin consultar datos
comerciales. No ejecuta las acciones que recomienda. La respuesta puede
equivocarse: el panel conserva las
cifras originales del servidor en «Ver cifras consultadas en Dolibarr» y ofrece
el enlace al reporte. Se distingue ausencia de registros de falta de demanda,
se informa el último registro disponible y las recomendaciones no son hechos
ni resultados garantizados. Los datos del equipo son académicos y sintéticos.

Configuración privada fuera de htdocs y Git: `SB_ASSISTANT_CONFIG` o, por defecto,
`/opt/project/runtime/assistant-config.json`, con campos `key` y `model`.
El campo opcional `plannerModel` permite usar otro modelo para clasificar la
pregunta en JSON; si falta, usa `model`. Ambos usan la misma clave privada.
Leer únicamente por el usuario web y administradores (por ejemplo root:www-data
0640). Nunca poner la clave en JavaScript, parámetros URL o volcados públicos.
El modelo predeterminado es `gemini-3.1-flash-lite`; confirmar disponibilidad
y cuota en el proyecto Google. Maneja errores de conexión, cuota y respuesta
vacía sin presentar respuestas simuladas. Hay un intervalo mínimo de ocho
segundos entre consultas por sesión y contexto de diez mensajes como máximo.

Cada petición a Gemini dispone de hasta 35 segundos, con un máximo de dos
intentos y una espera breve con variación entre ellos. Sólo se reintentan
errores transitorios de red o HTTP 408/500/502/503/504; no errores de permisos,
clave, cuota ni verificación del certificado. Clasificación y respuesta
comparten un presupuesto de 90 segundos, inferior al límite del panel. Los
registros de diagnóstico contienen sólo modelo, código HTTP, código cURL e
intento. Una consulta fallida queda escrita para reenviarla, sin consumir cuota
automáticamente al volver a cargar la página. Se usa la temperatura por defecto
del proveedor. La disponibilidad y latencia dependen de la API.

Las preguntas y resúmenes enviados a la API están sujetos a las condiciones
del servicio gratuito. Usar sólo datos académicos no confidenciales; no enviar
información personal, secretos ni registros comerciales confidenciales.

Verificación automatizada: `php tests/reportes/assistant.test.php` comprueba
fechas inválidas/futuras, fuentes sin ventas nuevas pero con cobertura antigua,
filtros de entidad, consultas de sólo lectura, aclaración de productos y el
seguimiento de consejos con fechas y referencias heredadas. Las pruebas de
navegación ejecutan el código del panel para comprobar la conservación y el
borrado del contexto. La prueba en la VM usa consultas autenticadas y sus
seguimientos; no forma parte del CI, no requiere publicar credenciales ni usar cuota
durante las pruebas automáticas.

HTTPS de la VM: `https://192.168.41.133:8443/dolibarr/`. El proxy local tiene un
certificado emitido por una CA privada restringida a esa IP y al nombre ubuntu.
Cada equipo cliente debe confiar en esa CA. No sirve aceptar una advertencia
en cada visita como configuración definitiva del micrófono. Claves TLS privadas
permanecen en `/etc/starbucks-assistant/tls/` y nunca se publican en Git.

Configure `SB_ASSISTANT_SECURE_ORIGIN` como variable de entorno del servidor web
o constante Dolibarr de la entidad con un origen HTTPS, por ejemplo
`https://192.168.41.133:8443` (sin ruta, usuario ni contraseña). Cuando el
navegador está en HTTP, el botón «Abrir HTTPS» lleva al mismo reporte y período.
La conversación se conserva entre reportes de un mismo origen; HTTP y HTTPS
tienen almacenamientos separados. No se habilita el micrófono sobre HTTP ni
se omite la verificación de certificados. La clave API no se incluye en este
enlace ni en los parámetros del navegador.
