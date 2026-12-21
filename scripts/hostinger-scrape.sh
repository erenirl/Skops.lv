#!/usr/bin/env bash
# Hostinger Business cron wrapper for Skops.lv daily price ingestion.
# Copy to: /home/<user>/domains/skops.lv/shared/run-scrape.sh
# Make executable: chmod +x /home/<user>/domains/skops.lv/shared/run-scrape.sh
# Override base dir if needed: SKOPS_BASE_DIR=/home/<user>/domains/skops.lv
set -euo pipefail

SKOPS_BASE_DIR="${SKOPS_BASE_DIR:-/home/<user>/domains/skops.lv}"
ENV_FILE="${SKOPS_BASE_DIR}/hbuilds/config/.env"
APP_DIR="${SKOPS_BASE_DIR}/hbuilds/current/nodejs"
LOG_FILE="${SKOPS_BASE_DIR}/shared/scrape.log"
LOCK_FILE="${SKOPS_BASE_DIR}/shared/scrape.lock"

mkdir -p "${SKOPS_BASE_DIR}/shared"

# Load Hostinger hPanel Node.js environment variables
if [[ -f "${ENV_FILE}" ]]; then
	set -a
	# shellcheck disable=SC1090
	source "${ENV_FILE}"
	set +a
fi

# Prefer CloudLinux alt-nodejs20, falling back to alt-nodejs22
if [[ -d "/opt/alt/alt-nodejs20/root/bin" ]]; then
	export PATH="/opt/alt/alt-nodejs20/root/bin:${PATH}"
elif [[ -d "/opt/alt/alt-nodejs22/root/bin" ]]; then
	export PATH="/opt/alt/alt-nodejs22/root/bin:${PATH}"
fi

# Optional non-overlapping lock guard when flock is available
if command -v flock >/dev/null 2>&1; then
	exec 9>"${LOCK_FILE}"
	if ! flock -n 9; then
		echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] Skipped: previous scrape still running." >> "${LOG_FILE}"
		exit 0
	fi
fi

cd "${APP_DIR}"
echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] Starting scheduled Skops.lv scrape..." >> "${LOG_FILE}"
npm run scrape >> "${LOG_FILE}" 2>&1
echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] Scrape finished." >> "${LOG_FILE}"
