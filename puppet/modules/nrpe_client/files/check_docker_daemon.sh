#!/usr/bin/env bash
# ==============================================================================
# Nagios NRPE Docker Daemon Status Plugin (Read-Only)
# Campus Lost and Found Portal — INT333 Phase 6
# ==============================================================================
# Invoked via narrowly scoped zero-argument sudoers rule by nagios user.
# Exit codes: 0=OK, 2=CRITICAL
# ==============================================================================

set -euo pipefail

if ! /usr/bin/systemctl is-active --quiet docker; then
  STATE="$(/usr/bin/systemctl is-active docker 2>/dev/null || echo 'inactive')"
  echo "DOCKER CRITICAL - systemd service docker is ${STATE}"
  exit 2
fi

if ! VERSION="$(/usr/bin/docker info --format '{{.ServerVersion}}' 2>/dev/null)" || [ -z "$VERSION" ]; then
  echo "DOCKER CRITICAL - docker.service is active but Docker Engine API did not respond"
  exit 2
fi

RUNNING="$(/usr/bin/docker info --format '{{.ContainersRunning}}' 2>/dev/null || echo '0')"
echo "DOCKER OK - Docker Engine ${VERSION} active (${RUNNING} running containers) | containers_running=${RUNNING};;;0"
exit 0
