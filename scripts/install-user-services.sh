#!/usr/bin/env bash
set -euo pipefail
project_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
node_bin=$(command -v node)
worker_auth=${1:?Indique la ruta del archivo privado worker-auth.json existente}
mkdir -p "$HOME/.config/systemd/user" "$project_dir/runtime"
cat > "$HOME/.config/systemd/user/starbucks-storefront.service" <<EOF
[Unit]
Description=Starbucks tienda web conectada a Dolibarr
[Service]
WorkingDirectory=$project_dir
ExecStart=$node_bin --env-file=$project_dir/.env.local $project_dir/.output/server/index.mjs
Environment=HOST=127.0.0.1
Environment=PORT=3000
Environment=NITRO_HOST=127.0.0.1
Environment=NITRO_PORT=3000
Restart=on-failure
RestartSec=3
EOF
cat > "$HOME/.config/systemd/user/starbucks-web-reconcile.service" <<EOF
[Unit]
Description=Conciliacion y comprobantes solo de la tienda Starbucks
[Service]
WorkingDirectory=$project_dir
ExecStart=/usr/bin/python3 $project_dir/scripts/reconcile.py --auth-file $worker_auth
Restart=on-failure
RestartSec=5
EOF
cat > "$HOME/.config/systemd/user/starbucks-storefront-tunnel.service" <<EOF
[Unit]
Description=Tunnel temporal de la tienda Starbucks
Requires=starbucks-storefront.service
After=starbucks-storefront.service
[Service]
WorkingDirectory=$project_dir
ExecStart=$(command -v cloudflared) tunnel --no-autoupdate --url http://127.0.0.1:3000 --logfile $project_dir/runtime/tunnel.log
Restart=on-failure
RestartSec=5
EOF
cat > "$HOME/.config/systemd/user/starbucks-dolibarr-bridge.service" <<EOF
[Unit]
Description=Puente restringido de Dolibarr para tienda Vercel
Requires=starbucks-storefront.service
After=starbucks-storefront.service
[Service]
WorkingDirectory=$project_dir
ExecStart=/usr/bin/python3 $project_dir/scripts/bridge-proxy.py
Restart=on-failure
RestartSec=3
EOF
cat > "$HOME/.config/systemd/user/starbucks-dolibarr-tunnel.service" <<EOF
[Unit]
Description=Tunnel restringido hacia puente Dolibarr
Requires=starbucks-dolibarr-bridge.service
After=starbucks-dolibarr-bridge.service
[Service]
WorkingDirectory=$project_dir
ExecStart=$(command -v cloudflared) tunnel --no-autoupdate --url http://127.0.0.1:8092 --logfile $project_dir/runtime/dolibarr-tunnel.log
Restart=on-failure
RestartSec=5
EOF
systemctl --user daemon-reload
printf '%s\n' 'Servicios preparados. Use scripts/project.sh start, tunnel o bridge (para Vercel).'
