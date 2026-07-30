# 本地部署指南

本指南适用于本地开发、演示和小规模自托管部署场景，已针对低内存环境进行优化。

## 环境要求

| 依赖 | 最低版本 | 推荐版本 | 说明 |
|------|----------|----------|------|
| Node.js | 18.0+ | 20.x LTS | 使用 nvm 管理版本 |
| PostgreSQL | 14+ | 15.x | 数据库 |
| Redis | 6+ | 7.x | 可选，用于 Token 黑名单 |

### 内存需求

| 组件 | 最低内存 | 推荐内存 |
|------|----------|----------|
| Node.js 后端 | 256MB | 512MB |
| PostgreSQL | 256MB | 512MB |
| Redis | 64MB | 128MB |
| 前端开发服务器 | 128MB | 256MB |
| **合计** | **704MB** | **1.4GB** |

## macOS 安装步骤

### 1. 安装基础依赖

```bash
# 安装 Homebrew（如未安装）
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# 安装 Node.js（推荐使用 nvm）
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash
nvm install 20
nvm use 20

# 安装 PostgreSQL
brew install postgresql@15
brew services start postgresql@15

# 安装 Redis（可选）
brew install redis
brew services start redis
```

### 2. 配置数据库

```bash
# 创建数据库用户和数据库
createuser -s demolition
createdb -O demolition demolition_cloud

# 验证连接
psql -U demolition -d demolition_cloud -c "SELECT version();"
```

### 3. 配置后端

```bash
cd server

# 安装依赖
npm install

# 复制环境配置
cp .env.example .env

# 编辑 .env，填入实际配置
# 必须修改：DATABASE_URL, JWT_SECRET
# 可选修改：REDIS_URL（如未安装 Redis，系统仍可运行，但 Token 黑名单功能不可用）
```

编辑 `server/.env`：

```env
DATABASE_URL="postgresql://demolition@localhost:5432/demolition_cloud"
REDIS_URL="redis://localhost:6379"
JWT_SECRET="your-random-secret-at-least-32-characters-long"
JWT_EXPIRES_IN="7d"
ENCRYPTION_KEY="your-64-char-hex-string-for-aes-256-encryption"
PORT=3000
FRONTEND_URL="http://localhost:5173"
NODE_ENV="development"
```

> **注意：`ENCRYPTION_KEY` 是必须的！** 它用于加密身份证号、银行账号等敏感数据。使用以下命令生成：`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

### 4. 初始化数据库

```bash
cd server

# 生成 Prisma Client
npx prisma generate

# 创建数据库表结构
npx prisma db push

# 导入示例数据
npm run db:seed
```

`db:seed` 会重建演示租户和演示项目，可重复执行，适合演示前恢复到干净状态。

### 5. 启动后端

```bash
cd server
npm run dev
```

后端服务将在 http://localhost:3000 启动。

### 6. 配置前端

```bash
cd web

# 安装依赖
npm install

# 复制环境配置（如需自定义 API 地址）
# 创建 .env.local 文件：
echo 'VITE_API_BASE_URL=http://localhost:3000' > .env.local
```

### 7. 启动前端

```bash
cd web
npm run dev
```

前端开发服务器将在 http://localhost:5173 启动。

### 8. 访问系统

打开浏览器访问 http://localhost:5173

默认管理员账号：
- 邮箱：`admin@demo.com`
- 密码：`Demo1234`

**首次登录后请立即修改密码！**

如需对外演示，请参考 [DEMO_GUIDE.md](DEMO_GUIDE.md) 的推荐演示路线，并避免上传真实身份证、银行卡、协议原件等敏感资料。

## 低内存优化

如果本地内存有限（≤4GB），可采取以下优化措施：

### PostgreSQL 优化

编辑 `postgresql.conf`（通常在 `/opt/homebrew/var/postgresql@15/` 或 `/usr/local/var/postgres/`）：

```ini
shared_buffers = 128MB
effective_cache_size = 256MB
work_mem = 4MB
maintenance_work_mem = 64MB
```

### Node.js 内存限制

```bash
# 限制 Node.js 最大堆内存为 256MB
export NODE_OPTIONS="--max-old-space-size=256"
npm run dev
```

### Redis 优化

编辑 `redis.conf`：

```ini
maxmemory 64mb
maxmemory-policy allkeys-lru
```

### 不使用 Redis 运行

如果内存非常紧张，可以不启动 Redis。系统会自动降级：
- Token 黑名单功能不可用（用户登出后 Token 在过期前仍有效）
- 其他功能正常使用

在 `.env` 中注释掉或删除 `REDIS_URL` 即可。

## 生产部署

### 使用 PM2 管理后端进程

```bash
# 安装 PM2
npm install -g pm2

# 构建前端
cd web && npm run build

# 启动后端
cd server
pm2 start src/index.js --name renewal-flow

# 设置开机自启
pm2 startup
pm2 save
```

### Nginx 反向代理配置

```nginx
server {
    listen 80;
    server_name your-domain.com;

    # 前端静态文件
    location / {
        root /path/to/web/dist;
        try_files $uri $uri/ /index.html;
    }

    # API 代理
    location /api/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # 上传文件代理
    location /uploads/ {
        proxy_pass http://127.0.0.1:3000;
    }
}
```

### 数据库备份

```bash
# 手动备份
pg_dump -U demolition demolition_cloud > backup_$(date +%Y%m%d).sql

# 定时备份（crontab）
# 每天凌晨2点备份
0 2 * * * pg_dump -U demolition demolition_cloud | gzip > /path/to/backups/demolition_$(date +\%Y\%m\%d).sql.gz
```

## 常见问题

### Q: npm install 失败？
确保 Node.js 版本 ≥ 18，尝试清除缓存：`npm cache clean --force`

### Q: 数据库连接失败？
检查 PostgreSQL 是否运行：`brew services list | grep postgresql`
检查 .env 中的 DATABASE_URL 是否正确

### Q: 前端无法连接后端？
确认后端已启动且 CORS 配置正确，检查 .env 中的 FRONTEND_URL

### Q: Redis 连接失败？
Redis 是可选的，系统可以在没有 Redis 的情况下运行。如需使用，确保 Redis 已启动：`brew services list | grep redis`
