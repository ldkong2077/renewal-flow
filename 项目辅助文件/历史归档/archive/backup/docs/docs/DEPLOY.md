# 拆迁管理云端版 - 部署指南

## 📋 系统概述

云端化的拆迁管理系统，支持多租户、多项目管理，适合房地产开发企业、村股份公司等团队协同使用。

### 核心功能

- ✅ **多租户架构** - 按公司/组织隔离数据
- ✅ **多项目管理** - 支持同时管理多个城市更新项目
- ✅ **团队协作** - 多成员协同，权限分级
- ✅ **操作审计** - 完整的操作日志记录
- ✅ **消息通知** - 站内消息通知
- ✅ **协议管理** - 拆迁协议全流程管理
- ✅ **放款管理** - 补偿款发放流程控制
- ✅ **数据导入导出** - Excel 批量导入

---

## 🏗️ 技术架构

```
┌─────────────────────────────────────────────────────┐
│                    用户访问层                       │
│            Web 浏览器 / 移动端 H5                   │
└─────────────────────────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────┐
│                   Nginx 反向代理                     │
│              (HTTPS + 静态资源缓存)                  │
└─────────────────────────────────────────────────────┘
                          │
            ┌─────────────┴─────────────┐
            ▼                           ▼
┌─────────────────────┐       ┌─────────────────────┐
│   前端 Web 服务     │       │   后端 API 服务     │
│   (Vue 3 + Vite)   │       │  (Node.js + Express)│
│   Port: 80/443     │       │     Port: 3000      │
└─────────────────────┘       └─────────────────────┘
                                      │
                          ┌───────────┴───────────┐
                          ▼                       ▼
              ┌─────────────────┐     ┌─────────────────┐
              │   PostgreSQL   │     │     Redis      │
              │   Port: 5432   │     │   Port: 6379    │
              └─────────────────┘     └─────────────────┘
```

---

## 🚀 部署方式

### 方式一：Docker 部署（推荐）

#### 前置要求

- Docker 20.10+
- Docker Compose 2.0+
- 4GB+ 内存
- 50GB+ 磁盘空间

#### 部署步骤

```bash
# 1. 进入 docker 目录
cd docker

# 2. 复制并编辑环境配置
cp .env.example .env
# 编辑 .env 文件，修改密码和密钥

# 3. 启动所有服务
docker-compose up -d

# 4. 初始化数据库
docker-compose exec backend npm run db:push
docker-compose exec backend npm run db:seed

# 5. 查看服务状态
docker-compose ps
```

#### 访问系统

- 打开浏览器访问：http://localhost
- 默认管理员账号：`admin@demo.com` / `admin123`

---

### 方式二：手动部署

#### 前置要求

- Node.js 18+
- PostgreSQL 15+
- Redis 7+

#### 后端部署

```bash
# 1. 进入后端目录
cd server

# 2. 安装依赖
npm install

# 3. 复制并编辑环境配置
cp .env.example .env
# 编辑 .env 文件

# 4. 初始化数据库
npm run db:push
npm run db:seed

# 5. 启动服务
npm run dev
```

#### 前端部署

```bash
# 1. 进入前端目录
cd web

# 2. 安装依赖
npm install

# 3. 构建
npm run build

# 4. 使用 Nginx 或其他 Web 服务器托管 dist 目录
```

---

## ⚙️ 配置说明

### 环境变量

| 变量名 | 说明 | 示例 |
|--------|------|------|
| `POSTGRES_USER` | 数据库用户名 | `demolition` |
| `POSTGRES_PASSWORD` | 数据库密码 | `your_password` |
| `POSTGRES_DB` | 数据库名称 | `demolition_cloud` |
| `REDIS_PASSWORD` | Redis 密码 | `your_redis_password` |
| `JWT_SECRET` | JWT 密钥（至少32位） | `your_super_secret_key` |
| `PORT` | 后端服务端口 | `3000` |
| `FRONTEND_URL` | 前端访问地址 | `http://your-domain.com` |

### 目录结构

```
.
├── server/           # 后端服务
│   ├── src/
│   │   ├── routes/   # API 路由
│   │   ├── services/ # 业务逻辑
│   │   ├── middleware/ # 中间件
│   │   └── db/       # 数据库客户端
│   └── prisma/
│       └── schema.prisma  # 数据库模型
│
├── web/              # 前端应用
│   └── src/
│       ├── views/    # 页面组件
│       ├── stores/   # 状态管理
│       └── services/ # API 调用
│
└── docker/           # Docker 配置
    ├── Dockerfile.server
    ├── Dockerfile.web
    └── docker-compose.yml
```

---

## 🔐 安全配置

### 生产环境必做

1. **修改 JWT 密钥**
   ```bash
   # 生成随机密钥
   openssl rand -base64 32
   ```

2. **配置 HTTPS**
   ```nginx
   server {
       listen 443 ssl;
       ssl_certificate /path/to/cert.pem;
       ssl_certificate_key /path/to/key.pem;

       # 其他配置...
   }
   ```

3. **修改默认密码**
   - 首次登录后立即修改管理员密码
   - 建议启用强密码策略

4. **数据库安全**
   - 使用复杂密码
   - 限制数据库访问 IP
   - 启用 SSL 连接

---

## 📊 备份与恢复

### 自动备份脚本

```bash
#!/bin/bash
# backup.sh

DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR=/backup/demolition

# 创建备份目录
mkdir -p $BACKUP_DIR

# 备份数据库
docker-compose exec -T postgres pg_dump -U demolition > $BACKUP_DIR/db_$DATE.sql

# 备份上传文件
docker cp demolition_backend:/app/uploads $BACKUP_DIR/uploads_$DATE

# 保留最近 30 天备份
find $BACKUP_DIR -name "*.sql" -mtime +30 -delete
find $BACKUP_DIR -name "uploads_*" -mtime +30 -delete
```

### 恢复数据

```bash
# 恢复数据库
cat backup_20240101.sql | docker-compose exec -T postgres psql -U demolition

# 恢复上传文件
docker cp uploads_20240101 demolition_backend:/app/
```

---

## 🐛 故障排查

### 常见问题

#### 1. 数据库连接失败

```bash
# 检查数据库状态
docker-compose ps postgres

# 查看数据库日志
docker-compose logs postgres
```

#### 2. 前端无法访问后端 API

```bash
# 检查后端服务状态
docker-compose ps backend

# 查看后端日志
docker-compose logs backend
```

#### 3. 502 Bad Gateway

```bash
# 重启所有服务
docker-compose restart

# 查看 Nginx 日志
docker-compose logs frontend
```

---

## 📞 技术支持

如有问题，请联系技术支持。

---

## 📄 许可证

专有软件