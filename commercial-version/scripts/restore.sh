#!/usr/bin/env bash
# 拆迁云专业版 · 数据库 + 附件卷 恢复脚本
# 使用：./scripts/restore.sh backups/db_20260101_030000.sql.gz [backups/uploads_20260101_030000.tar.gz]
#
# ⚠️  警告：此脚本会覆盖当前数据库和附件卷。使用前请务必确认已备份当前数据。

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$PROJECT_ROOT"

if [[ $# -lt 1 ]]; then
  echo "用法：$0 <db_YYYYMMDD_HHMMSS.sql.gz> [uploads_YYYYMMDD_HHMMSS.tar.gz]" >&2
  echo "示例：$0 backups/db_20260101_030000.sql.gz backups/uploads_20260101_030000.tar.gz" >&2
  exit 1
fi

DB_FILE="$1"
UPLOADS_FILE="${2:-}"

if [[ ! -f "$DB_FILE" ]]; then
  echo "❌ 数据库备份文件不存在：$DB_FILE" >&2
  exit 1
fi

if [[ ! -f .env.deploy ]]; then
  echo "❌ 未找到 .env.deploy，请在项目根目录执行" >&2
  exit 1
fi
set -a
# shellcheck disable=SC1091
source .env.deploy
set +a

COMPOSE_CMD="docker compose --env-file .env.deploy -f docker-compose.pro.yml"

echo "⚠️  即将执行恢复操作："
echo "    数据库文件：$DB_FILE"
[[ -n "$UPLOADS_FILE" ]] && echo "    附件文件：$UPLOADS_FILE"
echo "    ⚠️  这将【覆盖】当前数据库和附件卷！"
read -r -p "确认继续？(输入 YES 继续，其他任意键退出): " CONFIRM
if [[ "$CONFIRM" != "YES" ]]; then
  echo "已取消。"
  exit 0
fi

# 停应用（防止在恢复过程中读写不一致）
echo "🛑 停止 server / web，让 postgres 独占..."
$COMPOSE_CMD stop server web

# 恢复数据库
echo "🔄 恢复数据库..."
gunzip -c "$DB_FILE" | $COMPOSE_CMD exec -T postgres \
  psql -U "${POSTGRES_USER}" -d "${POSTGRES_DB}"

# 恢复附件卷
if [[ -n "$UPLOADS_FILE" ]] && [[ -f "$UPLOADS_FILE" ]]; then
  echo "📎 恢复附件卷..."
  VOLUME_NAME=$(docker volume ls -q | grep 'uploads_data$' | head -n1 || true)
  if [[ -z "$VOLUME_NAME" ]]; then
    echo "⚠️  未找到 uploads_data 卷，跳过"
  else
    docker run --rm \
      -v "${VOLUME_NAME}:/data" \
      -v "$(pwd):/backup:ro" \
      alpine sh -c "cd /data && rm -rf ./* && tar xzf /backup/${UPLOADS_FILE}"
  fi
fi

# 应用 Prisma 迁移（防止备份时是旧 schema，新版本升级后需要 migrate 一次）
echo "🧱 执行 Prisma migrate deploy（幂等）..."
$COMPOSE_CMD run --rm migrator

# 启动应用
echo "🚀 启动 server / web ..."
$COMPOSE_CMD start server web

echo "✅ 恢复完成，请验证业务数据"
