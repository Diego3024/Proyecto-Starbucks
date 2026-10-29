# Reportes Starbucks para Dolibarr

Estado vigente: seis dashboards con 18 descriptivos conectados a la cohorte académica Perú, más Pareto y ABC operativos. Las tarjetas de dos predicciones y una simulación permanecen pendientes. El contador histórico de 21 corresponde a 18 + 3 propuestas, no a 21 reportes implementados.

Instalación para el equipo: [guía de Windows con VM Linux](../../docs/equipo/GUIA_WINDOWS_VM.md). Datos y límites: [README de cohorte](../../scripts/reportes-peru/README.md). Rediseño pendiente: [acuerdo](../../docs/equipo/REDISENO_REPORTES.md).

En Ubuntu copiar mediante `sudo bash scripts/dev/copiar-reportes.sh /var/www/dolibarr/htdocs` desde la raíz del repositorio y activar StarbucksDashboards con su permiso. Para instalación externa crear ZIP con `python3 scripts/dev/package-reportes.py`. El SQL se importa por separado, una sola vez en la base local compatible. No descargar un ZIP antiguo ni copiar credenciales.

El rediseño de tres áreas inspirado en Base44 todavía no está implementado aquí. Los gráficos actuales se consultan en la base local; no son los datos DEMO-BASE44.
