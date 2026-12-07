#!/usr/bin/env bash
# deploy.sh — short name for upgrades (does exactly what first_deploy.sh does)
#   bash script/deploy.sh            deploy a new version
#   bash script/deploy.sh --status   show status
#   bash script/deploy.sh --rollback roll back to the previous release
exec bash "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/first_deploy.sh" "$@"
