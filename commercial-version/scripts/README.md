# 运维脚本使用指南

本目录下的脚本用于生产环境的数据备份与恢复。**交付前必须完成一次恢复演练**，验证备份可用。

## backup.sh — 定时备份

### 首次执行

```bash
cd /path/to/commercial-version
./scripts/backup.sh
ls backups/     # 应看到 db_*.sql.gz + uploads_*.tar.gz
```

### 定时任务（推荐每日 03:00）

```bash
crontab -e
```

追加：

```cron
0 3 * * * cd /opt/demolition-cloud && ./scripts/backup.sh >> /var/log/demolition-backup.log 2>&1
```

### 环境变量

- `BACKUP_DIR`：备份目录，默认 `./backups`
- `RETENTION_DAYS`：保留天数，默认 30 天

### 异地存储建议

`backup.sh` 生成的文件仅在本机存储。生产环境应额外配置一份异地备份，防止服务器整机故障。推荐方案：

- **S3 / 阿里云 OSS**：在脚本末尾追加 `aws s3 sync` 或 `ossutil cp`
- **Rsync 到备份服务器**：`rsync -avz backups/ backup-user@backup-server:/backups/demolition/`
- **手动异地拷贝**：至少每周一次手工将 backups 目录复制到另一物理位置

## restore.sh — 恢复演练

### 交付前必须执行一次

```bash
# 1. 先备份当前状态（以防演练翻车）
./scripts/backup.sh
LATEST_DB=$(ls -t backups/db_*.sql.gz | head -1)
LATEST_UPLOADS=$(ls -t backups/uploads_*.tar.gz | head -1)

# 2. 在演练库或测试环境执行恢复
./scripts/restore.sh "$LATEST_DB" "$LATEST_UPLOADS"

# 3. 登录 https://<DOMAIN> 验证：
#    - 用户能正常登录
#    - 项目/物业/协议数据完整
#    - 附件可下载
```

### 恢复流程说明

`restore.sh` 会：

1. 交互式确认（输入 `YES` 才继续）
2. 停止 `server` 和 `web` 容器（避免脏写）
3. 用 `gunzip | psql` 恢复数据库（会 DROP 现有表）
4. 用 alpine 容器恢复附件卷（清空后解包）
5. 自动执行 `prisma migrate deploy`（防止备份是旧 schema）
6. 重启 `server` 和 `web`

### 恢复失败排查

- **`psql` 报权限错误**：检查 `.env.deploy` 里的 `POSTGRES_USER` 是否与备份时一致
- **附件卷未找到**：`docker volume ls | grep uploads_data`，确认卷名和 Docker Compose 项目前缀
- **迁移器 exit code 1**：查看 `docker compose ... logs migrator`，通常是 schema 与备份数据不兼容

## 交付验收清单

- [ ] 备份脚本已能正常执行，`backups/` 有当天文件
- [ ] cron 已配置，`crontab -l` 可看到 backup 任务
- [ ] 已完成一次完整的备份 → 恢复演练，业务数据一致
- [ ] 已配置异地备份方案（S3/rsync/手动）
- [ ] 客户已知备份保留策略（默认 30 天）
