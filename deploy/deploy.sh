#!/usr/bin/env bash
# Deploy the whole web app: backend (with migrations), then frontend.
#
#   ./deploy/deploy.sh
set -euo pipefail
DIR="$(dirname "${BASH_SOURCE[0]}")"

"${DIR}/deploy-backend.sh"
"${DIR}/deploy-frontend.sh"
