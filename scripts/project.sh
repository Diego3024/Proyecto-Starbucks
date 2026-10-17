#!/usr/bin/env bash
set -euo pipefail
case "${1:-status}" in
 start) systemctl --user start starbucks-storefront.service starbucks-web-reconcile.service ;;
 stop) systemctl --user stop starbucks-storefront-tunnel.service starbucks-web-reconcile.service starbucks-storefront.service ;;
 tunnel) systemctl --user start starbucks-storefront-tunnel.service ;;
 status) systemctl --user --no-pager status starbucks-storefront.service starbucks-web-reconcile.service starbucks-storefront-tunnel.service ;;
 *) echo 'Uso: scripts/project.sh start|stop|tunnel|status'; exit 2 ;;
esac
