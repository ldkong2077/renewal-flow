#!/usr/bin/env bash
# 拆迁云专业版 · 数据库 + 附件卷 备份脚本
# 使用：./scripts/backup.sh
# 建议 cron：0 3 * * * cd /opt/demolition-cloud && ./scripts/backup.sh >> /var/log/demolition-backup.log 2>&1

set -euo pipefail

# 定位到项目根目录
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$PROJECT_ROOT"

# 加载环境变量
if [[ ! -f .env.deploy ]]; then
  echo "❌ 未找到 .env.deploy，请在项目根目录执行" >&2
  exit 1
fi
set -a
# shellcheck disable=SC1091
source .env.deploy
set +a

DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
COMPOSE_CMD="docker compose --env-file .env.deploy -f docker-compose.pro.yml"

mkdir -p "$BACKUP_DIR"

echo "🕒 [$(date '+%F %T')] 开始备份..."

# 1. PostgreSQL
DB_FILE="$BACKUP_DIR/db_${DATE}.sql.gz"
echo "📦 备份数据库 → $DB_FILE"
$COMPOSE_CMD exec -T postgres \
  pg_dump -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" --no-owner --clean --if-exists \
  | gzip -9 > "$DB_FILE"

# 2. 上传附件卷
UPLOADS_FILE="$BACKUP_DIR/uploads_${DATE}.tar.gz"
echo "📎 备份附件卷 → $UPLOADS_FILE"
# 通过临时 alpine 容器打包 named volume
VOLUME_NAME=$(docker volume ls -q | grep 'uploads_data$' | head -n1 || true)
if [[ -z "$VOLUME_NAME" ]]; then
  echo "⚠️  未找到 uploads_data 卷，跳过附件备份"
else
  docker run --rm \
    -v "${VOLUME_NAME}:/data:ro" \
    -v "$(pwd)/${BACKUP_DIR}:/backup" \
    alpine \
    tar czf "/backup/uploads_${DATE}.tar.gz" -C /data .
fi

# 3. 校验备份文件大小（>1KB 视为成功）
if [[ ! -s "$DB_FILE" ]] || [[ $(stat -f%z "$DB_FILE" 2>/dev/null || stat -c%s "$DB_FILE") -lt 1024 ]]; then
  echo "❌ 数据库备份文件异常（<1KB）" >&2
  exit 2
fi

# 4. 清理过期备份
echo "🧹 清理 ${RETENTION_DAYS} 天前的备份..."
find "$BACKUP_DIR" -name "db_*.sql.gz" -mtime +"${RETENTION_DAYS}" -delete
find "$BACKUP_DIR" -name "uploads_*.tar.gz" -mtime +"${RETENTION_DAYS}" -delete

# 5. 汇总
echo "✅ 备份完成："
ls -lh "$BACKUP_DIR" | grep "${DATE}"

# 6. 建议：将 $BACKUP_DIR 目录同步到异地（S3/OSS/rsync 到备份服务器）
# 示例（未启用）：
#   aws s3 sync "$BACKUP_DIR" s3://your-bucket/demolition-backups/ --exclude "*" --include "*_${DATE}*"
