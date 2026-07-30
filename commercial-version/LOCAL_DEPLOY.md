# 拆迁云专业版 · 私有化部署指南

面向**单客户私有化生产部署**。执行本指南前，请确认服务器已具备：

- Linux 服务器（Ubuntu 22.04+ / CentOS Stream 9 / Debian 12 均可）
- 至少 4 核 8G 内存，40G 可用磁盘
- Docker 24+ 和 Docker Compose Plugin
- 一个已完成 DNS 解析、指向本服务器公网 IP 的域名（如 `demolition.your-client.com`）
- 服务器 80/443 端口对公网开放（Caddy 申请证书使用）

## 一、生产部署（Docker Compose，推荐）

### 1. 准备配置

```bash
cd commercial-version
cp .env.deploy.example .env.deploy
```

编辑 `.env.deploy`，**必须替换**以下项：

| 变量 | 说明 | 生成命令 |
|------|------|---------|
| `POSTGRES_PASSWORD` | PostgreSQL 密码 | `openssl rand -base64 24` |
| `JWT_SECRET` | JWT 签名密钥 | `openssl rand -base64 48` |
| `ENCRYPTION_KEY` | AES-256-GCM 加密密钥（64位十六进制） | `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `REGISTER_INVITE_CODE` | 注册邀请码 | 自定义强字符串 |
| `DOMAIN` | 客户域名 | 如 `demolition.your-client.com` |
| `FRONTEND_URL` | 完整前端地址 | `https://<DOMAIN>` |
| `CADDY_EMAIL` | Let's Encrypt 通知邮箱 | 客户运维邮箱 |
| `ADMIN_*` | 首个管理员账号信息 | 客户方对接人信息 |

保留 `ALLOW_PUBLIC_REGISTER=false`，禁止公开注册。

### 2. 启动全栈

```bash
docker compose --env-file .env.deploy -f docker-compose.pro.yml up -d --build
```

**启动顺序（依赖健康探针自动编排）**：

1. `postgres` → healthy 后继续
2. `redis` → healthy 后继续
3. `migrator` → 一次性运行 `prisma migrate deploy`，成功退出后继续
4. `server` → healthy 后继续
5. `web` → healthy 后继续
6. `caddy` → 申请证书并启动 HTTPS 反代

观察日志：

```bash
docker compose --env-file .env.deploy -f docker-compose.pro.yml logs -f
```

看到 `migrator` 输出 `N migrations applied` 并退出即数据库初始化完成。

### 3. 创建正式管理员

```bash
docker compose --env-file .env.deploy -f docker-compose.pro.yml exec server npm run admin:create
```

脚本会读取 `.env.deploy` 中的 `ADMIN_*` 变量创建租户与管理员。`ADMIN_MUST_CHANGE_PASSWORD=true` 时管理员首次登录会被强制改密。

⚠️  **不要在正式环境执行 `npm run db:seed`**，那会创建演示租户和 `admin@demo.com` 演示账号。

### 4. 验证 HTTPS

```bash
curl -I https://your-domain/
# 应返回 HTTP/2 200 + Strict-Transport-Security 头
curl -I http://your-domain/
# 应自动 301/308 跳转到 https
```

首次证书申请通常在 30 秒内完成。若失败，查看 `docker compose ... logs caddy`，常见原因：

- DNS 未完全生效
- 服务器 80 端口未对公网开放（Let's Encrypt 会向 80 端口发起 HTTP-01 挑战）

### 5. HTTPS 证书场景

#### 5.1 公网域名 + Let's Encrypt（默认推荐）

`docker-compose.pro.yml` 默认行为：Caddy 启动后向 Let's Encrypt 申请证书，自动续签。

**前置条件**：

- DNS A/AAAA 记录已生效，指向本服务器公网 IP（用 `dig your-domain` 验证）
- 服务器防火墙开放：
  - TCP 80（HTTP-01 挑战 + HTTP→HTTPS 跳转）
  - TCP 443（HTTPS）
  - UDP 443（HTTP/3，Caddy 默认启用；不放行则浏览器自动回退到 HTTP/2，不会报错）

**证书续签**：Caddy 在证书到期前 30 天自动续签，无需 cron。监控续签是否成功：

```bash
docker compose --env-file .env.deploy -f docker-compose.pro.yml logs caddy | grep -i "certificate\|obtained\|renew"
```

正常情况下日志中应看到 `certificate obtained successfully`。若出现 `error` 字样，常见原因：

- DNS 临时不可达
- 80 端口被防火墙临时拦截
- Let's Encrypt 速率限制（每周最多 5 张同域名证书）

#### 5.2 内网/无公网（自签证书）

无法访问 Let's Encrypt 的纯内网部署，使用 Caddy 内置 CA：

1. 编辑 `Caddyfile`：
   - 将 `{$DOMAIN}` 改为 `:443`（监听所有 IP 的 443 端口）
   - 在站点块内（`{$DOMAIN} {` 之后的任意位置）追加一行 `tls internal`
2. 客户端浏览器需信任 Caddy 内置 CA 根证书：

   ```bash
   docker compose --env-file .env.deploy -f docker-compose.pro.yml \
     exec caddy cat /data/caddy/pki/authorities/local/root.crt > caddy-root.crt
   ```

   将 `caddy-root.crt` 导入到客户端操作系统的"受信任的根证书颁发机构"。
   - Windows：`certmgr.msc` → 受信任的根证书颁发机构 → 证书 → 导入
   - macOS：钥匙串访问 → 系统 → 导入 → 始终信任
   - 企业域控：通过 GPO 批量下发到所有域成员

3. 重启 Caddy：`docker compose --env-file .env.deploy -f docker-compose.pro.yml restart caddy`

#### 5.3 自带商业证书

客户已购商业 SSL 证书（如沃通、DigiCert）：

1. 将 `fullchain.pem` 和 `privkey.pem` 拷贝到服务器，例如 `/opt/demolition-cloud/certs/`
2. 在 `docker-compose.pro.yml` 的 `caddy` 服务下追加卷挂载：
   ```yaml
   volumes:
     - ./Caddyfile:/etc/caddy/Caddyfile
     - caddy_data:/data
     - caddy_config:/config
     - /opt/demolition-cloud/certs:/data/caddy/certificates:ro   # 新增
   ```
3. 编辑 `Caddyfile`，在站点块内追加：
   ```
   tls /data/caddy/certificates/fullchain.pem /data/caddy/certificates/privkey.pem
   ```
4. `docker compose ... up -d caddy` 重建并重启

#### 5.4 已有前置反向代理（双层架构）

若客户已有 Nginx/硬件负载均衡器作为最外层，Caddy 在内层仅做 HTTPS 反代到后端：

1. 前置代理监听公网 443，终止 TLS 后通过 HTTP 转发到本机 Caddy
2. Caddy 不再申请证书，改为监听 HTTP：
   ```
   :80 {
     reverse_proxy server:3000
     reverse_proxy web:80
   }
   ```
3. 前置代理需透传 `X-Forwarded-Proto: https`，否则后端会误以为是 HTTP 请求

#### 5.5 HTTP/3 说明

Caddy 默认启用 HTTP/3（基于 QUIC/UDP）。优势：

- 首次连接握手更快（0-RTT）
- 弱网下体验更好

**注意**：某些企业防火墙仅放行 TCP，会自动回退到 HTTP/2，不影响功能。若希望强制关闭 HTTP/3（如客户端兼容性问题），取消 `Caddyfile` 全局配置中 `servers { protocols h1 h2 }` 的注释。

## 二、迁移（Prisma Migrations）

### 首次部署

`migrator` 服务自动执行 `prisma migrate deploy`，将 `server/prisma/migrations/` 下所有版本化 SQL 应用到数据库。

### 升级到新版本

```bash
git pull
docker compose --env-file .env.deploy -f docker-compose.pro.yml build server migrator
docker compose --env-file .env.deploy -f docker-compose.pro.yml up -d
# migrator 会自动重跑并应用新增 migration
```

### 已有试点数据库（曾经用 `prisma db push`）

若目标数据库表结构已经手工推送过（例如老试点客户），首次切换到 migrate 需要**打基线**：

```bash
docker compose --env-file .env.deploy -f docker-compose.pro.yml run --rm migrator \
  npx prisma migrate resolve --applied 20260101000000_init
```

之后升级即可正常 `migrate deploy`。

## 三、备份与恢复

**必读**：[scripts/README.md](scripts/README.md)

### 快速开始

```bash
# 立即备份
./scripts/backup.sh

# 加入 cron 每日 03:00
crontab -e
# 追加：
# 0 3 * * * cd /opt/demolition-cloud && ./scripts/backup.sh >> /var/log/demolition-backup.log 2>&1

# 恢复演练（交付前必做一次）
./scripts/restore.sh backups/db_20260101_030000.sql.gz backups/uploads_20260101_030000.tar.gz
```

保留策略：默认保留 30 天（可通过 `RETENTION_DAYS` 覆盖）。

**异地备份**：默认 `backup.sh` 只备份到本机 `backups/` 目录，客户应额外配置 S3/rsync 到备份服务器。

## 四、上线检查清单

- [ ] `docker compose ps` 所有服务 `Up (healthy)`
- [ ] `curl -sf https://<DOMAIN>/health` 返回 200 + `{"status":"ok","checks":{"db":true,"redis":true}}`
- [ ] 已用 `admin:create` 创建正式管理员，未导入 `db:seed` 演示数据
- [ ] 首次备份已生成，`ls backups/` 有 `db_*.sql.gz` 和 `uploads_*.tar.gz`
- [ ] 已完成一次恢复演练，数据一致
- [ ] `ALLOW_PUBLIC_REGISTER=false` 且 `REGISTER_INVITE_CODE` 已设置为强字符串
- [ ] cron 每日备份任务已配置
- [ ] 异地备份方案已配置（S3/rsync/手动周备）
- [ ] 客户已配置至少 3 项补偿项 + 5 条补偿标准（补偿标准页）
- [ ] 至少配置 1 名 `finance` 角色项目成员用于资金审批
- [ ] 服务器防火墙已限制端口：仅 80/443 对公网，22 限制来源 IP

## 五、日常运维

### 常用命令

```bash
COMPOSE="docker compose --env-file .env.deploy -f docker-compose.pro.yml"

$COMPOSE ps                                 # 服务状态
$COMPOSE logs -f server                     # 后端实时日志
$COMPOSE logs --tail=200 caddy              # Caddy 最近日志
$COMPOSE restart server                     # 重启后端
$COMPOSE exec server npm run admin:create   # 添加管理员（读 .env.deploy）
$COMPOSE exec postgres psql -U demolition -d demolition_cloud  # 直连数据库

./scripts/backup.sh                         # 手工备份
./scripts/restore.sh backups/db_*.sql.gz    # 恢复
```

### 更新升级

```bash
# 1. 拉取新版本代码
git pull

# 2. 备份数据库（安全起见）
./scripts/backup.sh

# 3. 重建镜像并重启（migrator 会自动跑新迁移）
$COMPOSE build server migrator web
$COMPOSE up -d

# 4. 验证
$COMPOSE ps
curl -sf https://<DOMAIN>/health
```

### 故障排查

| 现象 | 排查思路 |
|-----|---------|
| 前端 502 | `$COMPOSE logs server` 看是否启动完成；确认 `/health` 返回 200 |
| migrator 反复退出 | 首次上线检查是否需要 `prisma migrate resolve --applied`（见二、迁移） |
| 证书申请失败 | `$COMPOSE logs caddy` 看错误；确认 DNS 与 80 端口 |
| 附件上传 413 | 单文件默认 50MB；如需更大请编辑 `server/src/routes/attachment.js` 的 `limits` |
| Redis 未运行导致登出黑名单失效 | 检查 `redis` 容器；`/health` 会返回 `redis:false` |

## 六、试点/交付验收要点

- [ ] 协议可从草稿进入审批，审批通过后可签署
- [ ] **已签署协议核心字段不可修改**（PUT 返回 400）
- [ ] **金额字段精度**：0.1 + 0.2 = 0.30 而非 0.30000...004
- [ ] finance 角色能创建/复核/确认放款；manager 能撤销和冲正；其他角色被拒
- [ ] **已放款记录冲正**生成独立流水，Payment 主记录状态保留
- [ ] **放款凭证附件**可上传/下载/删除
- [ ] **补偿标准**页可 CRUD 补偿项和项目单价
- [ ] Agreement 弹窗"按标准生成明细"一键生成 line items 并汇总总额
- [ ] Settings "公司信息"保存后刷新页面数据仍在（不是假成功）
- [ ] 操作日志可追踪：登录、协议签署、协议删除、放款各操作、附件上传/删除、租户信息修改

## 七、社区版对比

社区版（AGPL-3.0）**不包含**：放款、审批工作流、补偿标准、附件加密敏感字段、审计日志导出、放款冲正。参见 [FEATURE_COMPARISON.md](FEATURE_COMPARISON.md)。
