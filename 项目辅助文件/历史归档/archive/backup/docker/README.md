# 拆迁管理云端版 - Docker 配置

## 版本说明

本配置用于生产环境部署，包含：
- PostgreSQL 15 数据库
- Redis 7 缓存
- 后端 API 服务
- 前端 Web 服务

## 快速启动

```bash
# 1. 进入 docker 目录
cd docker

# 2. 复制环境配置并修改
cp .env.example .env
# 编辑 .env 填写实际配置

# 3. 启动所有服务
docker-compose up -d

# 4. 初始化数据库
docker-compose exec server npm run db:push
docker-compose exec server npm run db:seed
```

## 服务访问

| 服务 | 地址 | 说明 |
|------|------|------|
| 前端 | http://localhost | Web 应用 |
| 后端 | http://localhost:3000 | API 服务 |
| 数据库 | localhost:5432 | PostgreSQL |
| Redis | localhost:6379 | Redis |

## 数据持久化

所有数据通过 Docker Volume 持久化：
- `postgres_data` - 数据库文件
- `redis_data` - Redis 数据
- `uploads` - 上传的文件

## 生产部署

### 1. 服务器要求

- CPU: 2 核以上
- 内存: 4GB 以上
- 硬盘: 50GB 以上
- Docker 20.10+
- Docker Compose 2.0+

### 2. 配置 SSL

生产环境建议使用 Nginx + Let's Encrypt：

```nginx
server {
    listen 443 ssl;
    server_name your-domain.com;

    ssl_certificate /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;

    location / {
        proxy_pass http://frontend:80;
    }

    location /api {
        proxy_pass http://backend:3000;
    }
}
```

### 3. 备份策略

建议每日备份数据库：

```bash
# 备份脚本
docker-compose exec -T postgres pg_dump -U demolition > backup_$(date +%Y%m%d).sql
```