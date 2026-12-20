#!/bin/bash
# Runs on the API instance as root, sent by the deploy-api workflow through SSM.
# Pulls the bundle the workflow just uploaded, installs locked dependencies,
# restarts the service and refuses to report success until the API answers.
# api/.env lives only on the instance and is not in the bundle, so it survives.
# SSM may run this with sh (dash), which has no pipefail: re-run under bash.
[ -n "${BASH_VERSION:-}" ] || exec bash "$0" "$@"
set -euo pipefail

BUCKET="andaaz-se-demo-370042934648"
APP_DIR="/opt/andaaz"

sudo -u ubuntu /snap/bin/aws s3 cp "s3://$BUCKET/deploy/api-bundle.tar.gz" "$APP_DIR/api-bundle.tar.gz" --region ap-south-1 --only-show-errors
sudo -u ubuntu tar xzf "$APP_DIR/api-bundle.tar.gz" -C "$APP_DIR"
sudo -u ubuntu env HOME=/home/ubuntu PATH=/home/ubuntu/.local/bin:/usr/local/bin:/usr/bin:/bin \
  bash -c "cd $APP_DIR/api && uv sync --locked"

systemctl restart andaaz-api

for i in $(seq 1 20); do
  if curl -fsS -m 3 -o /dev/null http://127.0.0.1:8002/openapi.json; then
    echo "API healthy after restart (attempt $i)"
    exit 0
  fi
  sleep 2
done

echo "API did not come back after restart" >&2
journalctl -u andaaz-api -n 40 --no-pager >&2
exit 1
