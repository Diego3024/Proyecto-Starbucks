# Guía de Despliegue Local: Chatbot (Asesor IA), Simulador de Contingencias e Integración con la Página Web

Esta guía explica paso a paso cómo levantar en una laptop nueva:
1. **Dolibarr + Módulo `starbuckskpi`** (Portal de 4 áreas, **Simulador de Contingencias con 12 escenarios**, **Asesor de dirección IA** con gráfico comparativo integrado y exportación a PDF).
2. **Página Web (Tienda Starbucks) integrada con Dolibarr** (catálogo, stock por sede, locales de Lima y asistente Barista).

> **Nota sobre la pasarela de pago:** No es necesario configurar credenciales de Mercado Pago ni SMTP para levantar el proyecto ni para probar la integración ERP ↔ Tienda Web (la pasarela de pago ya fue probada y cuenta con evidencia).

---

## 1. Requisitos previos (Ubuntu / Pop!_OS / Debian o WSL2)

- **Apache 2**, **PHP 8.1+ (recomendado 8.3)** con extensiones `mysqli`, `curl`, `mbstring`, `gd`, `xml`, `zip`, `intl`
- **MariaDB / MySQL**
- **Dolibarr 24.0.1** instalado (por ejemplo en `/var/www/html/dolibarr` o `/opt/dolibarr-asistente/htdocs`)
- **Node.js 20+** y **npm** (para la página web)
- Una **API Key de Google Gemini** (gratuita desde [Google AI Studio](https://aistudio.google.com/apikey))

```bash
sudo apt update
sudo apt install -y apache2 mariadb-server php php-mysqli php-curl php-mbstring php-gd php-xml php-zip php-intl git
```

---

## 2. Clonar el repositorio

```bash
git clone git@github.com:Diego3024/Proyecto-Starbucks.git
cd Proyecto-Starbucks
```

---

## 3. Instalar el módulo de Reportes, Simulador de Contingencias y Chatbot IA en Dolibarr

Supongamos que tu carpeta `htdocs` de Dolibarr está en `$DOLIBARR_HTDOCS` (ej. `/usr/share/dolibarr/htdocs` o `/var/www/html/dolibarr/htdocs`):

```bash
export DOLIBARR_HTDOCS="/var/www/html/dolibarr/htdocs"

# 1. Copiar ambos módulos personalizados
sudo cp -r dolibarr/starbuckskpi "$DOLIBARR_HTDOCS/custom/starbuckskpi"
sudo cp -r dolibarr/demomercadopago "$DOLIBARR_HTDOCS/custom/demomercadopago"

# 2. Dar permisos al usuario de Apache
sudo chown -R www-data:www-data "$DOLIBARR_HTDOCS/custom/starbuckskpi" "$DOLIBARR_HTDOCS/custom/demomercadopago"
```

### 3.1. Activar los módulos en Dolibarr
1. Inicia sesión en Dolibarr (`http://localhost/dolibarr/`).
2. Ve a **Inicio → Configuración → Módulos/Aplicaciones**.
3. Activa:
   - **Starbucks Dashboards / Reportes Starbucks** (`starbuckskpi`)
   - **Demo Mercado Pago / Storefront Bridge** (`demomercadopago`, necesario para el puente `storefront.php` con la página web, aunque no configures pagos reales)

### 3.2. Cargar tablas de locales web y datos académicos (opcional si no importas el respaldo SQL completo)
Si tu base de datos Dolibarr es nueva, importa el respaldo `.sql` del equipo (que incluye las cargas de datos académicos, el menú SQL de reportes y la segmentación de sedes activas) o ejecuta los scripts incluidos:
```bash
# Crea la tabla de locales web por departamento y los registros iniciales del puente web
bash dolibarr/demomercadopago/instalar_locales.sh
# O manualmente:
mysql -u root -p dolibarr < dolibarr/demomercadopago/sql/locales_web.sql
# Datos académicos de ejemplo (si no se importa un dump completo):
mysql -u root -p dolibarr < dolibarr/seed-academic-sales.sql
```
> **Nota:** Al activar el módulo `starbuckskpi` desde **Inicio → Configuración → Módulos/Aplicaciones**, Dolibarr registra automáticamente el menú superior **Reportes Starbucks** y los permisos de lectura. Si ya estaba activo antes de copiar los archivos nuevos, desactívalo y vuelve a activarlo una vez para refrescar menús y derechos.

### 3.3. Configurar la API Key de Gemini para el Asesor IA (fuera de Git y htdocs)
El chatbot del portal de reportes (`custom/starbuckskpi/assistant.php`) lee su clave desde `/opt/project/runtime/assistant-config.json` (o la ruta definida en la variable de entorno `SB_ASSISTANT_CONFIG`):

```bash
sudo mkdir -p /opt/project/runtime
sudo tee /opt/project/runtime/assistant-config.json > /dev/null <<'EOF'
{
  "key": "AQUI_AGREGAS_TU_API_KEY_DE_GEMINI",
  "model": "gemini-3.1-flash-lite"
}
EOF
sudo chown root:www-data /opt/project/runtime/assistant-config.json
sudo chmod 640 /opt/project/runtime/assistant-config.json
```

> **Importante:** Nunca subas `assistant-config.json` ni tu clave real a GitHub.

### 3.4. Verificar el Chatbot y Simulador de Contingencias
1. Abre en tu navegador:
   `http://localhost/dolibarr/custom/starbuckskpi/reportes.php?area=anticipar&reporte=escenarios`
2. Selecciona cualquiera de los **12 escenarios** (por ejemplo, **Fenómeno El Niño — Severo (Huaycos)**).
3. Verifica que se actualicen los KPIs, el **gráfico comparativo (Chart.js)** y la tabla de acciones medibles por área.
4. Haz clic en **Consultar al Asesor IA (con gráfico y reporte PDF)**:
   - El chatbot responderá con acciones realistas de retail/cafetería (`0–72 h`, `1–4 semanas`, `1–3 meses`) usando `temperature: 0.25` y los playbooks de `lib/assistant-playbooks.php`.
   - Dentro de la respuesta aparecerán el **mini-dashboard comparativo**, el **gráfico Chart.js** y el botón **Descargar reporte ejecutivo PDF**.

---

## 4. Integrar Dolibarr con la Página Web (Tienda Starbucks)

La página web (React + Vite) se conecta con Dolibarr mediante el puente `storefront.php` (solo para catálogo, stock en tiempo real, sedes de Lima y carrito; **sin requerir pasarela de pago**).

### 4.1. Generar la clave del puente en Dolibarr (`storefront-setup.php`)
1. Inicia sesión como administrador en Dolibarr y abre:
   `http://localhost/dolibarr/custom/demomercadopago/storefront-setup.php`
2. Copia la clave generada (`DOLIBARR_BRIDGE_KEY`) — o configúrala en **Configuración → Otros** bajo la constante del módulo `demomercadopago`.

### 4.2. Configurar `.env.local` en la raíz del proyecto web
En la carpeta raíz de `Proyecto-Starbucks/`:

```bash
cp .env.example .env.local
```

Edita `.env.local` con tus valores locales:

```env
# Puente hacia tu Dolibarr local (catálogo, stock y sedes Lima)
DOLIBARR_BRIDGE_URL=http://127.0.0.1/dolibarr/custom/demomercadopago/storefront.php
DOLIBARR_BRIDGE_KEY=AQUI_PEGAS_LA_CLAVE_DEL_PUENTE_DOLIBARR

# Chatbot Barista de la tienda web (solo servidor; nunca usar prefijo VITE_)
GEMINI_API_KEY=AQUI_AGREGAS_TU_API_KEY_DE_GEMINI
GEMINI_MODEL=gemini-3.1-flash-lite
```

*(Si tu Dolibarr corre bajo otro alias como `/dolibarr-asistente/`, ajusta `DOLIBARR_BRIDGE_URL` a `http://127.0.0.1/dolibarr-asistente/custom/demomercadopago/storefront.php`.)*

### 4.3. Instalar dependencias y levantar la página web
```bash
npm install
npm run dev
```

Abre la URL local que muestre Vite (normalmente `http://localhost:5173` o `http://localhost:8080`).

Para modo producción local:
```bash
npm run build
npm run start
```

### 4.4. Qué queda integrado sin pasarela de pago
- **Catálogo y precios** sincronizados desde `llx_product` en Dolibarr.
- **Stock disponible y sedes de Lima** (7 locales) consultados en vivo mediante `storefront.php`.
- **Asistente Barista IA** en la web respondiendo con `GEMINI_API_KEY` sobre el catálogo disponible.
- **Portal de Reportes + Simulador de Contingencias + Asesor de dirección IA** en Dolibarr (`custom/starbuckskpi/reportes.php`).

---

## 5. Archivos principales actualizados en el Chatbot y Simulador

| Archivo | Función |
| :--- | :--- |
| `dolibarr/starbuckskpi/assistant.php` | Endpoint autenticado del Asesor IA; pasa el contexto de la pregunta al motor de playbooks. |
| `dolibarr/starbuckskpi/lib/assistant.php` | Cliente Gemini con `temperature: 0.25` (`0.1` en JSON) y `topP: 0.85` para respuestas deterministas. |
| `dolibarr/starbuckskpi/lib/assistant-playbooks.php` | Matriz de playbooks de contingencia en 5 dominios y guardrails anti-desvío (solo acciones realistas de retail). |
| `dolibarr/starbuckskpi/lib/assistant-advisor.php` | Integración de detección de contingencias (`sb_ai_is_contingency_question`) en el prompt del asesor. |
| `dolibarr/starbuckskpi/portal/anticipar/js/pages/escenarios.js` | Simulador de 12 escenarios (El Niño, sismo, paros, cortes, alza café, etc.), gráfico comparativo y puente `window.SB_ACTIVE_SCENARIO`. |
| `dolibarr/starbuckskpi/portal/assistant.js` | Renderizado del mini-dashboard + gráfico Chart.js dentro del chat y generación del reporte ejecutivo en PDF (`jsPDF` + `autoTable`). |
