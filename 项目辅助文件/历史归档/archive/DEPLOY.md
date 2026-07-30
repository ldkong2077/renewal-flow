# 拆迁管理云端版 - 部署指南

## 📋 系统要求

- **Node.js**: 18+
- **PostgreSQL**: 15+
- **Redis**: 7+
- **Nginx**: 最新版

---

## 🚀 快速部署

### 1. 服务器环境准备

```bash
# Ubuntu / Debian
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs postgresql postgresql-contrib redis-server nginx

# 启动服务
sudo systemctl start postgresql redis-server nginx
sudo systemctl enable postgresql redis-server nginx
```

### 2. 数据库配置

```bash
sudo -u postgres psql << 'EOF'
CREATE USER demolition WITH PASSWORD '你的强密码';
CREATE DATABASE demolition_cloud OWNER demolition;
ALTER USER demolition CREATEDB;
\q
EOF
```

### 3. 上传代码

```bash
# 上传到服务器
scp -r /本地路径/20拆迁管理云端版 root@你的服务器:/var/www/demolition
```

### 4. 配置后端

```bash
cd /var/www/demolition/server

# 创建环境配置
cat > .env << 'EOF'
DATABASE_URL=postgresql://demolition:你的密码@localhost:5432/demolition_cloud
REDIS_URL=redis://:你的Redis密码@localhost:6379
JWT_SECRET=$(openssl rand -base64 32)
JWT_EXPIRES_IN=7d
PORT=3000
NODE_ENV=production
ENCRYPTION_KEY=$(openssl rand -base64 32)
FRONTEND_URL=https://你的域名
LOG_LEVEL=info
EOF

# 安装依赖
npm install --production

# 初始化数据库
npm run db:push
npm run db:seed

# 安装PM2并启动
sudo npm install -g pm2
pm2 start src/index.js --name demolition-api
pm2 startup
pm2 save
```

### 5. 构建前端

```bash
cd /var/www/demolition/web

npm install

cat > .env.production << EOF
VITE_API_BASE_URL=https://你的域名/api
EOF

npm run build
```

### 6. 配置Nginx

```bash
sudo nano /etc/nginx/sites-available/demolition
```

```nginx
server {
    listen 80;
    server_name 你的域名 www.你的域名;

    root /var/www/demolition/web/dist;
    index index.html;

    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /api {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }

    location /uploads {
        proxy_pass http://127.0.0.1:3000;
    }

    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
}
```

```bash
sudo ln -s /etc/nginx/sites-available/demolition /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

### 7. 配置HTTPS（Cloudflare）

在Cloudflare控制台：
1. DNS设置：添加A记录指向服务器IP（橙色云）
2. SSL/TLS：设置为"完全"或"灵活"
3. 启用"始终使用HTTPS"

---

## 🔐 部署后配置

### 修改密码
首次登录后立即修改管理员密码：`admin@demo.com` / `admin123`

### 配置防火墙
```bash
sudo ufw allow 22/tcp    # SSH
sudo ufw allow 80/tcp    # HTTP
sudo ufw allow 443/tcp   # HTTPS
sudo ufw enable
```

---

## 🔧 常用命令

```bash
# 查看服务状态
pm2 status

# 查看日志
pm2 logs demolition-api

# 重启服务
pm2 restart demolition-api

# 数据库备份
pg_dump -U demolition demolition_cloud > backup_$(date +%Y%m%d).sql
```

---

## 📞 访问地址

- **网站**: `https://你的域名`
- **默认账号**: `admin@demo.com` / `admin123`

---

## 📁 项目结构

```
demolition/
├── server/           # 后端服务
│   ├── src/
│   │   ├── routes/   # API路由
│   │   ├── middleware/  # 中间件
│   │   ├── utils/    # 工具函数
│   │   └── db/       # 数据库客户端
│   └── prisma/       # 数据库模型
│
├── web/              # 前端应用
│   ├── dist/         # 编译后的静态文件（部署用）
│   └── src/
│       ├── views/    # 页面组件
│       ├── stores/   # 状态管理
│       └── services/ # API调用
│
└── DEPLOY.md         # 本文件
```

---

## ⚠️ 安全提醒

1. ✅ 修改所有默认密码
2. ✅ 使用HTTPS
3. ✅ 配置防火墙
4. ✅ 定期备份数据库
5. ✅ 保持系统和依赖更新
