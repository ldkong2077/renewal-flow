#!/bin/bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="${BACKUP_DIR}/demolition_cloud_${TIMESTAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"

echo "[$(date '+%Y-%m-%d %H:%M:%S')] 开始数据库备份..."

if [ -n "${DATABASE_URL:-}" ]; then
  pg_dump "${DATABASE_URL}" | gzip > "${BACKUP_FILE}"
else
  pg_dump \
    -h "${PGHOST:-localhost}" \
    -p "${PGPORT:-5432}" \
    -U "${PGUSER:-demolition}" \
    -d "${PGDATABASE:-demolition_cloud}" \
    --no-password \
    | gzip > "${BACKUP_FILE}"
fi

if [ $? -eq 0 ] && [ -s "${BACKUP_FILE}" ]; then
  BACKUP_SIZE=$(du -h "${BACKUP_FILE}" | cut -f1)
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] 备份成功: ${BACKUP_FILE} (${BACKUP_SIZE})"

  echo "[$(date '+%Y-%m-%d %H:%M:%S')] 清理 ${RETENTION_DAYS} 天前的旧备份..."
  find "${BACKUP_DIR}" -name "demolition_cloud_*.sql.gz" -mtime +${RETENTION_DAYS} -delete

  BACKUP_COUNT=$(find "${BACKUP_DIR}" -name "demolition_cloud_*.sql.gz" | wc -l)
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] 当前保留 ${BACKUP_COUNT} 个备份文件"
else
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] 备份失败!"
  exit 1
fi