#!/usr/bin/env bash
set -euo pipefail
php -r '$v=json_decode(file_get_contents("infra/ubuntu/versions.json"),true); if (PHP_VERSION !== $v["php"]) throw new RuntimeException("PHP distinto al de la VM");'
apache2 -v | grep 'Apache/2.4.69'
find dolibarr/starbuckskpi -name '*.php' -print0 | xargs -0 -n1 php -l
