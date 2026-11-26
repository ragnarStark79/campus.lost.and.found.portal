#!/usr/bin/env bash
# ==============================================================================
# Nagios NRPE Memory Utilization Plugin (Read-Only /proc/meminfo)
# Campus Lost and Found Portal — INT333 Phase 6
# ==============================================================================
# Usage: check_memory.sh -w <WARN_USED_PCT> -c <CRIT_USED_PCT>
# Exit codes: 0=OK, 1=WARNING, 2=CRITICAL, 3=UNKNOWN
# ==============================================================================

set -euo pipefail

WARN_PCT=80
CRIT_PCT=90

while getopts ":w:c:" opt; do
  case "$opt" in
    w) WARN_PCT="$OPTARG" ;;
    c) CRIT_PCT="$OPTARG" ;;
    *)
      echo "MEMORY UNKNOWN - Invalid option. Usage: $0 -w <warn_pct> -c <crit_pct>"
      exit 3
      ;;
  esac
done

if ! [[ "$WARN_PCT" =~ ^[0-9]+$ ]] || ! [[ "$CRIT_PCT" =~ ^[0-9]+$ ]]; then
  echo "MEMORY UNKNOWN - Thresholds must be integers (got w=$WARN_PCT, c=$CRIT_PCT)"
  exit 3
fi

if [ "$WARN_PCT" -ge "$CRIT_PCT" ] || [ "$CRIT_PCT" -gt 100 ] || [ "$WARN_PCT" -lt 1 ]; then
  echo "MEMORY UNKNOWN - Invalid threshold range (expected 1 <= warn < crit <= 100)"
  exit 3
fi

if [ ! -r /proc/meminfo ]; then
  echo "MEMORY UNKNOWN - Cannot read /proc/meminfo"
  exit 3
fi

MEM_TOTAL_KB=$(awk '/^MemTotal:/ {print $2}' /proc/meminfo)
MEM_AVAIL_KB=$(awk '/^MemAvailable:/ {print $2}' /proc/meminfo)

if [ -z "${MEM_TOTAL_KB:-}" ] || [ -z "${MEM_AVAIL_KB:-}" ] || [ "$MEM_TOTAL_KB" -le 0 ]; then
  echo "MEMORY UNKNOWN - Failed to parse MemTotal/MemAvailable from /proc/meminfo"
  exit 3
fi

MEM_USED_KB=$((MEM_TOTAL_KB - MEM_AVAIL_KB))
USED_PCT=$(( (MEM_USED_KB * 100) / MEM_TOTAL_KB ))
USED_MB=$((MEM_USED_KB / 1024))
TOTAL_MB=$((MEM_TOTAL_KB / 1024))
AVAIL_MB=$((MEM_AVAIL_KB / 1024))

PERFDATA="mem_used_pct=${USED_PCT}%;${WARN_PCT};${CRIT_PCT};0;100 mem_used_mb=${USED_MB}MB;;;0;${TOTAL_MB}"

if [ "$USED_PCT" -ge "$CRIT_PCT" ]; then
  echo "MEMORY CRITICAL - ${USED_PCT}% used (${USED_MB}MB/${TOTAL_MB}MB, ${AVAIL_MB}MB available) | ${PERFDATA}"
  exit 2
elif [ "$USED_PCT" -ge "$WARN_PCT" ]; then
  echo "MEMORY WARNING - ${USED_PCT}% used (${USED_MB}MB/${TOTAL_MB}MB, ${AVAIL_MB}MB available) | ${PERFDATA}"
  exit 1
else
  echo "MEMORY OK - ${USED_PCT}% used (${USED_MB}MB/${TOTAL_MB}MB, ${AVAIL_MB}MB available) | ${PERFDATA}"
  exit 0
fi
